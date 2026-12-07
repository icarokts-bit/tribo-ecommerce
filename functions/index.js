const { setGlobalOptions } = require("firebase-functions/v2");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const axios = require("axios");
const crypto = require("crypto");

admin.initializeApp();
const db = admin.firestore();
const { FieldValue } = admin.firestore;

setGlobalOptions({ maxInstances: 10 });

const BASE = "artifacts/tribo-burger-financeiro/users";
// Coleções legadas: o painel ainda lê de várias. Unificação fica para uma etapa futura.
const COLS_CLIENTES = ["clientes", "clients", "delivery_clients"];
const COLS_PEDIDOS = ["orders", "pedidos", "delivery_orders", "ecommerce_orders"];
const CAMPOS_SENSIVEIS = ["senha", "password", "senhaHash"];
const SESSAO_DIAS = 30;
const MAX_TENTATIVAS = 5;
const BLOQUEIO_MIN = 15;

// ==========================================
// UTILITÁRIOS
// ==========================================
const txt = (v, max = 200) => String(v ?? "").trim().slice(0, max);
const soDigitos = (v) => String(v ?? "").replace(/\D/g, "");
const sha256 = (v) => crypto.createHash("sha256").update(v).digest("hex");
const agoraIso = () => new Date().toISOString();

function exigirLoja(lojaId) {
    const id = txt(lojaId, 128);
    if (!id || id.includes("/")) throw new HttpsError("invalid-argument", "Loja inválida.");
    return id;
}

function hashSenha(senha) {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync(senha, salt, 64).toString("hex");
    return `scrypt$${salt}$${hash}`;
}

function conferirSenha(senha, armazenado) {
    const [alg, salt, hash] = String(armazenado).split("$");
    if (alg !== "scrypt" || !salt || !hash) return false;
    const calc = crypto.scryptSync(senha, salt, 64);
    const esperado = Buffer.from(hash, "hex");
    return esperado.length === calc.length && crypto.timingSafeEqual(calc, esperado);
}

function validarSenha(senha) {
    if (typeof senha !== "string" || senha.length < 6 || senha.length > 128) {
        throw new HttpsError("invalid-argument", "A senha precisa ter pelo menos 6 caracteres.");
    }
}

function limparCliente(doc) {
    const c = { ...doc };
    CAMPOS_SENSIVEIS.forEach((k) => delete c[k]);
    return c;
}

function montarEndereco(e) {
    return [
        e.rua ? `${e.rua}${e.numero ? `, ${e.numero}` : ""}` : "",
        e.complemento ? `(${e.complemento})` : "",
        e.bairro || "",
        e.cidade ? `${e.cidade}${e.uf ? ` - ${e.uf}` : ""}` : "",
        e.cep ? `CEP: ${e.cep}` : "",
    ].filter(Boolean).join(" • ");
}

function lerEndereco(d = {}) {
    const e = {
        cep: txt(d.cep, 12), rua: txt(d.rua), numero: txt(d.numero, 20),
        complemento: txt(d.complemento), bairro: txt(d.bairro, 100),
        cidade: txt(d.cidade, 100), uf: txt(d.uf, 2).toUpperCase(),
    };
    const end = montarEndereco(e);
    return { ...e, endereco: end, address: end, enderecoPrincipal: end };
}

async function salvarClienteEmTodas(lojaId, clientId, payload) {
    const batch = db.batch();
    COLS_CLIENTES.forEach((col) => batch.set(db.doc(`${BASE}/${lojaId}/${col}/${clientId}`), payload, { merge: true }));
    await batch.commit();
}

async function buscarClientePorLogin(lojaId, login) {
    const email = txt(login, 200).toLowerCase();
    const fone = soDigitos(login);
    for (const col of COLS_CLIENTES) {
        const ref = db.collection(`${BASE}/${lojaId}/${col}`);
        if (email.includes("@")) {
            const s = await ref.where("email", "==", email).limit(1).get();
            if (!s.empty) return { id: s.docs[0].id, ...s.docs[0].data() };
        }
        if (fone.length >= 10) {
            const s = await ref.where("foneNormalizado", "==", fone).limit(1).get();
            if (!s.empty) return { id: s.docs[0].id, ...s.docs[0].data() };
            // Clientes antigos não têm foneNormalizado: varredura no servidor (nunca no navegador).
            const todos = await ref.get();
            const achado = todos.docs.find((d) => {
                const x = d.data();
                return soDigitos(x.telefone || x.phone || x.whatsapp) === fone;
            });
            if (achado) return { id: achado.id, ...achado.data() };
        }
    }
    return null;
}

// Proteção contra força bruta: 5 erros bloqueiam o login por 15 minutos.
async function checarBloqueio(lojaId, login) {
    const ref = db.doc(`${BASE}/${lojaId}/client_login_attempts/${sha256(login.toLowerCase())}`);
    const snap = await ref.get();
    const d = snap.data() || {};
    if (d.bloqueadoAte && d.bloqueadoAte > Date.now()) {
        throw new HttpsError("resource-exhausted", "Muitas tentativas. Tente novamente em alguns minutos.");
    }
    return ref;
}

async function registrarFalha(ref) {
    await db.runTransaction(async (t) => {
        const d = (await t.get(ref)).data() || {};
        const n = (d.falhas || 0) + 1;
        t.set(ref, n >= MAX_TENTATIVAS
            ? { falhas: 0, bloqueadoAte: Date.now() + BLOQUEIO_MIN * 60000 }
            : { falhas: n, bloqueadoAte: 0 });
    });
}

async function criarSessao(lojaId, clientId) {
    const token = crypto.randomBytes(32).toString("hex");
    await db.doc(`${BASE}/${lojaId}/client_sessions/${sha256(token)}`).set({
        clientId, criadoEm: agoraIso(), expiraEm: Date.now() + SESSAO_DIAS * 86400000,
    });
    return token;
}

async function exigirSessao(lojaId, token) {
    if (typeof token !== "string" || token.length !== 64) throw new HttpsError("unauthenticated", "Sessão inválida. Entre novamente.");
    const snap = await db.doc(`${BASE}/${lojaId}/client_sessions/${sha256(token)}`).get();
    if (!snap.exists || snap.data().expiraEm < Date.now()) throw new HttpsError("unauthenticated", "Sessão expirada. Entre novamente.");
    const clientId = snap.data().clientId;
    const cli = await db.doc(`${BASE}/${lojaId}/${COLS_CLIENTES[0]}/${clientId}`).get();
    if (!cli.exists) throw new HttpsError("unauthenticated", "Cliente não encontrado.");
    return { id: clientId, ...cli.data() };
}

// Mesma regra de frete exibida na vitrine. O valor cobrado é sempre o calculado aqui.
function calcularFrete(pesoTotal, uf) {
    const mesmoEstado = String(uf || "SP").toUpperCase() === "SP";
    const adicional = Math.max(0, Math.ceil(pesoTotal - 1)) * 4.5;
    const r = (v) => Number((v + adicional).toFixed(2));
    return {
        PAC: r(mesmoEstado ? 16.9 : 26.9),
        SEDEX: r(mesmoEstado ? 24.9 : 42.9),
        Jadlog: r(mesmoEstado ? 21.5 : 34.9),
        Retirada: 0,
    };
}

function precoDoProduto(produto, variacoes) {
    let preco = produto.isPromo && Number(produto.promoPrice) > 0 ? Number(produto.promoPrice) : Number(produto.price || 0);
    const descricao = [];
    for (const grupo of produto.variations || []) {
        const escolhida = variacoes?.[grupo.name];
        if (!escolhida) continue;
        const opt = (grupo.options || [])
            .map((o) => (typeof o === "string" ? { name: o, price: null } : o))
            .find((o) => o.name === escolhida);
        if (!opt) throw new HttpsError("invalid-argument", `Opção "${escolhida}" indisponível em ${produto.name}.`);
        if (opt.price !== null && opt.price !== undefined && Number(opt.price) > 0) preco = Number(opt.price);
        descricao.push(`${grupo.name}: ${opt.name}`);
    }
    return { preco, descricao: descricao.join(" • ") };
}

// ==========================================
// CLIENTES DA VITRINE
// ==========================================
exports.cadastrarCliente = onCall(async (req) => {
    const d = req.data || {};
    const lojaId = exigirLoja(d.lojaId);
    const nome = txt(d.nome, 120);
    const telefone = txt(d.telefone, 30);
    const fone = soDigitos(telefone);
    const email = txt(d.email, 200).toLowerCase();
    validarSenha(d.senha);
    if (!nome || fone.length < 10) throw new HttpsError("invalid-argument", "Informe nome e WhatsApp com DDD.");

    if (await buscarClientePorLogin(lojaId, fone) || (email && await buscarClientePorLogin(lojaId, email))) {
        throw new HttpsError("already-exists", "Já existe um cadastro com este WhatsApp ou e-mail. Use 'Entrar'.");
    }

    const clientId = crypto.randomUUID();
    const agora = agoraIso();
    const cliente = {
        id: clientId, nome, name: nome,
        telefone, phone: telefone, whatsapp: telefone, contato: telefone, foneNormalizado: fone,
        email, ...lerEndereco(d),
        senhaHash: hashSenha(d.senha),
        totalGasto: 0, totalSpent: 0, receitaGerada: 0,
        pedidos: 0, orderCount: 0, totalPedidos: 0, fidelidade: 0, pontos: 0,
        origem: "E-commerce", createdAt: agora, updatedAt: agora, dataCadastro: agora,
    };
    await salvarClienteEmTodas(lojaId, clientId, cliente);
    return { cliente: limparCliente(cliente), token: await criarSessao(lojaId, clientId) };
});

exports.loginCliente = onCall(async (req) => {
    const d = req.data || {};
    const lojaId = exigirLoja(d.lojaId);
    const login = txt(d.login, 200);
    validarSenha(d.senha);
    if (!login) throw new HttpsError("invalid-argument", "Informe e-mail ou WhatsApp.");

    const tentativasRef = await checarBloqueio(lojaId, login);
    const cli = await buscarClientePorLogin(lojaId, login);
    if (!cli) { await registrarFalha(tentativasRef); throw new HttpsError("not-found", "Cliente não encontrado ou senha incorreta."); }

    const migracao = {};
    if (cli.senhaHash) {
        if (!conferirSenha(d.senha, cli.senhaHash)) { await registrarFalha(tentativasRef); throw new HttpsError("not-found", "Cliente não encontrado ou senha incorreta."); }
    } else {
        // Cliente antigo: senha em texto puro (ou sem senha). Confere e converte para hash.
        const antiga = cli.senha || cli.password || "";
        if (antiga && antiga !== d.senha) { await registrarFalha(tentativasRef); throw new HttpsError("not-found", "Cliente não encontrado ou senha incorreta."); }
        migracao.senhaHash = hashSenha(d.senha);
        migracao.senha = FieldValue.delete();
        migracao.password = FieldValue.delete();
    }
    const fone = soDigitos(cli.telefone || cli.phone || cli.whatsapp);
    if (fone && !cli.foneNormalizado) migracao.foneNormalizado = fone;
    if (Object.keys(migracao).length) await salvarClienteEmTodas(lojaId, cli.id, migracao);

    await tentativasRef.delete();
    return { cliente: limparCliente(cli), token: await criarSessao(lojaId, cli.id) };
});

exports.atualizarCliente = onCall(async (req) => {
    const d = req.data || {};
    const lojaId = exigirLoja(d.lojaId);
    const cli = await exigirSessao(lojaId, d.token);
    const nome = txt(d.nome, 120) || cli.nome;
    const telefone = txt(d.telefone, 30) || cli.telefone;
    const atualizado = {
        nome, name: nome, telefone, phone: telefone, whatsapp: telefone, foneNormalizado: soDigitos(telefone),
        email: txt(d.email, 200).toLowerCase(), ...lerEndereco(d), updatedAt: agoraIso(),
    };
    await salvarClienteEmTodas(lojaId, cli.id, atualizado);
    return { cliente: limparCliente({ ...cli, ...atualizado }) };
});

exports.sairCliente = onCall(async (req) => {
    const d = req.data || {};
    const lojaId = exigirLoja(d.lojaId);
    if (typeof d.token === "string" && d.token.length === 64) {
        await db.doc(`${BASE}/${lojaId}/client_sessions/${sha256(d.token)}`).delete();
    }
    return { ok: true };
});

exports.meusPedidos = onCall(async (req) => {
    const d = req.data || {};
    const lojaId = exigirLoja(d.lojaId);
    const cli = await exigirSessao(lojaId, d.token);
    const ids = [cli.id, cli.foneNormalizado || soDigitos(cli.telefone)].filter(Boolean);
    const snap = await db.collection(`${BASE}/${lojaId}/orders`).where("clientId", "in", ids).get();
    const pedidos = snap.docs.map((x) => ({ id: x.id, ...x.data() }))
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return { pedidos };
});

// ==========================================
// PEDIDO (preço e frete recalculados no servidor)
// ==========================================
exports.criarPedido = onCall(async (req) => {
    const d = req.data || {};
    const lojaId = exigirLoja(d.lojaId);
    const cliLogado = d.token ? await exigirSessao(lojaId, d.token) : null;

    const itensReq = Array.isArray(d.itens) ? d.itens.slice(0, 100) : [];
    if (!itensReq.length) throw new HttpsError("invalid-argument", "Carrinho vazio.");

    const e = lerEndereco(d);
    const nome = txt(d.nome, 120);
    const telefone = txt(d.telefone, 30);
    const email = txt(d.email, 200).toLowerCase();
    if (!nome || soDigitos(telefone).length < 10 || !e.cep || !e.rua || !e.numero) {
        throw new HttpsError("invalid-argument", "Preencha Nome, WhatsApp, CEP, Rua e Número.");
    }

    const catalogo = await db.doc(`${BASE}/${lojaId}/delivery/catalog_state`).get();
    const produtos = catalogo.exists ? catalogo.data().products || [] : [];

    let subtotal = 0;
    let pesoTotal = 0;
    const itens = itensReq.map((it) => {
        const produto = produtos.find((p) => String(p.id) === String(it.productId));
        if (!produto || produto.isActive === false) throw new HttpsError("failed-precondition", "Um produto do carrinho não está mais disponível.");
        const qtd = Math.floor(Number(it.qtd));
        if (!(qtd >= 1 && qtd <= 999)) throw new HttpsError("invalid-argument", "Quantidade inválida.");
        const { preco, descricao } = precoDoProduto(produto, it.variacoes);
        const nomeItem = descricao ? `${produto.name} (${descricao})` : produto.name;
        subtotal += preco * qtd;
        pesoTotal += Number(produto.weight || 0.2) * qtd;
        return {
            id: produto.id, productId: produto.id, name: nomeItem, nome: nomeItem, sku: produto.sku || "",
            price: preco, preco, unitPrice: preco, quantity: qtd, quantidade: qtd, qtd,
            total: Number((preco * qtd).toFixed(2)), imageUrl: produto.imageUrl || "",
        };
    });
    subtotal = Number(subtotal.toFixed(2));

    const fretes = calcularFrete(pesoTotal, e.uf);
    const modalidade = Object.prototype.hasOwnProperty.call(fretes, d.modalidadeFrete) ? d.modalidadeFrete : "PAC";
    const frete = fretes[modalidade];
    const total = Number((subtotal + frete).toFixed(2));

    const counterRef = db.doc(`${BASE}/${lojaId}/settings/order_counter`);
    const numero = await db.runTransaction(async (t) => {
        const atual = Number((await t.get(counterRef)).data()?.lastOrderNumber || 0) + 1;
        t.set(counterRef, { lastOrderNumber: atual, updatedAt: agoraIso() }, { merge: true });
        return atual;
    });
    const codigo = String(numero).padStart(4, "0");

    const agora = agoraIso();
    const orderId = crypto.randomUUID();
    const clientId = cliLogado?.id || soDigitos(telefone);
    const pagamento = txt(d.pagamento, 60);
    const obs = txt(d.observacao, 1000);
    const pedido = {
        id: orderId, tipoRegistro: "pedido", isQuote: false,
        orderNumber: codigo, numeroPedido: codigo, codigo, clientId,
        customerName: nome, clienteNome: nome, nomeCliente: nome, nome,
        customerPhone: telefone, clienteTelefone: telefone, telefone, phone: telefone, whatsapp: telefone,
        customerEmail: email, email,
        cep: e.cep, rua: e.rua, numero: e.numero, complemento: e.complemento, bairro: e.bairro, cidade: e.cidade, uf: e.uf,
        address: e.endereco, endereco: e.endereco, deliveryAddress: e.endereco,
        shippingMethod: modalidade, modalidadeFrete: modalidade,
        deliveryFee: frete, taxaEntrega: frete, valorFrete: frete,
        trackingCode: "", codigoRastreio: "",
        items: itens, itens, products: itens,
        resumoItens: itens.map((i) => `${i.qtd}x ${i.name}`).join(", "),
        subtotal, total, valorTotal: total, totalAmount: total,
        paymentMethod: pagamento, formaPagamento: pagamento, pagamento,
        notes: obs, observacao: obs,
        status: "novo", orderStatus: "pending", etapa: "novo",
        origem: "E-commerce", source: "ecommerce",
        createdAt: agora, updatedAt: agora, dataPedido: agora, timestamp: Date.now(),
    };

    const batch = db.batch();
    COLS_PEDIDOS.forEach((col) => batch.set(db.doc(`${BASE}/${lojaId}/${col}/${orderId}`), pedido));
    await batch.commit();

    // Estatísticas do cliente: só o servidor altera.
    const stats = {
        totalGasto: FieldValue.increment(total), totalSpent: FieldValue.increment(total), receitaGerada: FieldValue.increment(total),
        pedidos: FieldValue.increment(1), orderCount: FieldValue.increment(1),
        fidelidade: FieldValue.increment(1), pontos: FieldValue.increment(1),
        ultimoPedido: agora, updatedAt: agora,
    };
    const existe = (await db.doc(`${BASE}/${lojaId}/${COLS_CLIENTES[0]}/${clientId}`).get()).exists;
    const dadosCliente = cliLogado || !existe
        ? { id: clientId, nome, name: nome, telefone, phone: telefone, whatsapp: telefone, foneNormalizado: soDigitos(telefone), email, ...e }
        : {}; // convidado com cadastro já existente: não sobrescreve nome/endereço de outra pessoa
    if (!existe) Object.assign(dadosCliente, { origem: "E-commerce", createdAt: agora });
    await salvarClienteEmTodas(lojaId, clientId, { ...dadosCliente, ...stats });

    return { pedido };
});

// ==========================================
// FUNCIONÁRIOS (login do painel)
// ==========================================
// Só o dono da loja (conta sem crachá) gerencia acessos da equipe.
async function exigirDono(req) {
    if (!req.auth) throw new HttpsError("unauthenticated", "Faça login novamente.");
    const cracha = await db.doc(`acessos_funcionarios/${req.auth.uid}`).get();
    if (cracha.exists) throw new HttpsError("permission-denied", "Apenas o dono da loja pode gerenciar acessos da equipe.");
    return req.auth.uid;
}

exports.criarFuncionario = onCall(async (req) => {
    const donoUid = await exigirDono(req);
    const d = req.data || {};
    const nome = txt(d.nome, 120);
    const email = txt(d.email, 200).toLowerCase();
    const cargo = txt(d.cargo, 60) || "funcionario";
    validarSenha(d.password);
    if (!nome || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpsError("invalid-argument", "Informe nome e um e-mail válido.");

    let usuario;
    try {
        usuario = await admin.auth().getUserByEmail(email);
    } catch (err) {
        if (err.code !== "auth/user-not-found") throw err;
    }

    if (usuario) {
        // E-mail já existe: só pode ser re-vinculado se já for funcionário desta mesma loja.
        const cracha = await db.doc(`acessos_funcionarios/${usuario.uid}`).get();
        if (!cracha.exists || cracha.data().donoUid !== donoUid) {
            throw new HttpsError("already-exists", "Este e-mail já está em uso por outro usuário.");
        }
        await admin.auth().updateUser(usuario.uid, { password: d.password, displayName: nome, disabled: false });
    } else {
        // Conta criada pelo dono: já nasce verificada para passar pelo bloqueio de e-mail do Login.
        usuario = await admin.auth().createUser({ email, password: d.password, displayName: nome, emailVerified: true });
    }

    await db.doc(`acessos_funcionarios/${usuario.uid}`).set({
        donoUid, cargo, nome, email, ativo: true, atualizadoEm: agoraIso(),
    }, { merge: true });

    return { uid: usuario.uid };
});

exports.desativarFuncionario = onCall(async (req) => {
    const donoUid = await exigirDono(req);
    const uid = txt(req.data?.uid, 128);
    if (!uid) return { ok: false };
    const ref = db.doc(`acessos_funcionarios/${uid}`);
    const cracha = await ref.get();
    if (!cracha.exists || cracha.data().donoUid !== donoUid) return { ok: false }; // não é login desta loja
    await ref.set({ ativo: false, atualizadoEm: agoraIso() }, { merge: true });
    await admin.auth().updateUser(uid, { disabled: true });
    await admin.auth().revokeRefreshTokens(uid);
    return { ok: true };
});

// ==========================================
// MÓDULOS VENDIDOS À PARTE (modulos_loja/{donoUid})
// ==========================================
const EMAILS_MASTER = ["burger.tribo@gmail.com", "icaro.kts@gmail.com"]; // manter igual a src/utils/acesso.js e firestore.rules
const MODULOS = ["custos3d"];

// Exige e-mail verificado: sem isso, bastaria criar uma conta com o e-mail de um master.
function exigirMaster(req) {
    if (!req.auth || !EMAILS_MASTER.includes(req.auth.token.email)) throw new HttpsError("permission-denied", "Acesso restrito.");
    if (!req.auth.token.email_verified) throw new HttpsError("permission-denied", "Confirme o e-mail desta conta master para liberar módulos.");
}

exports.definirModulo = onCall(async (req) => {
    exigirMaster(req);
    const d = req.data || {};
    const email = txt(d.email, 200).toLowerCase();
    if (!MODULOS.includes(d.modulo)) throw new HttpsError("invalid-argument", "Módulo desconhecido.");
    if (d.expiraEm !== null && !(Number.isFinite(d.expiraEm) && d.expiraEm > 0)) throw new HttpsError("invalid-argument", "Validade inválida.");

    let usuario;
    try {
        usuario = await admin.auth().getUserByEmail(email);
    } catch (err) {
        if (err.code === "auth/user-not-found" || err.code === "auth/invalid-email") throw new HttpsError("not-found", "Não existe conta com este e-mail.");
        throw err;
    }
    if ((await db.doc(`acessos_funcionarios/${usuario.uid}`).get()).exists) {
        throw new HttpsError("failed-precondition", "Este e-mail é de um funcionário. Use o e-mail do dono da loja.");
    }
    await db.doc(`modulos_loja/${usuario.uid}`).set({
        email, [d.modulo]: { ativo: d.ativo === true, expiraEm: d.expiraEm, atualizadoEm: agoraIso() },
    }, { merge: true });
    return { ok: true };
});

exports.listarModulos = onCall(async (req) => {
    exigirMaster(req);
    const snap = await db.collection("modulos_loja").get();
    return { lojas: snap.docs.map((x) => ({ ...x.data(), id: x.id })) };
});

// ==========================================
// DOMÍNIO PRÓPRIO (Vercel)
// ==========================================
exports.vincularDominio = onCall(async (req) => {
    if (!req.auth) throw new HttpsError("unauthenticated", "Precisa estar logado para vincular domínios.");
    const dominio = txt(req.data?.dominio, 253).toLowerCase();
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(dominio)) throw new HttpsError("invalid-argument", "Domínio inválido.");

    try {
        const response = await axios.post(
            `https://api.vercel.com/v10/projects/${process.env.VERCEL_PROJECT_ID}/domains`,
            { name: dominio },
            { headers: { Authorization: `Bearer ${process.env.VERCEL_TOKEN}`, "Content-Type": "application/json" } }
        );
        await db.doc(`${BASE}/${req.auth.uid}/settings/storeProfile`).set({
            dominioProprio: dominio, dominioStatus: "pendente_dns", updatedAt: agoraIso(),
        }, { merge: true });
        return { success: true, data: response.data };
    } catch (error) {
        console.error("Erro na Vercel API:", error.response?.data || error.message);
        throw new HttpsError("internal", error.response?.data?.error?.message || "Falha ao vincular o domínio na Vercel.");
    }
});
