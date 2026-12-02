/**
 * Diagnóstico SOMENTE LEITURA das coleções duplicadas de pedidos e clientes.
 * Não grava nada e imprime apenas contagens (nenhum dado pessoal).
 *
 * Uso (PowerShell), com uma chave de serviço NOVA guardada fora do projeto:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS="C:\caminho\seguro\chave.json"
 *   node scripts/diagnosticoColecoes.cjs > diagnostico.json
 */
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error("Defina GOOGLE_APPLICATION_CREDENTIALS com o caminho da chave de serviço.");
  process.exit(1);
}
initializeApp({ credential: applicationDefault() });
const db = getFirestore();

const BASE = "artifacts/tribo-burger-financeiro/users";
const PEDIDOS = ["orders", "pedidos", "delivery_orders", "ecommerce_orders"];
const CLIENTES = ["clientes", "clients", "delivery_clients", "delivery_customers"];

const conta = (mapa, chave) => { mapa[chave] = (mapa[chave] || 0) + 1; };
const soDigitos = (v) => String(v ?? "").replace(/\D/g, "");

async function analisarColecao(lojaRef, nome, tipo) {
  const snap = await lojaRef.collection(nome).get();
  const r = { total: snap.size, campos: {}, status: {}, origem: {}, ids: new Set(), fones: new Set() };
  snap.forEach((doc) => {
    const d = doc.data();
    r.ids.add(doc.id);
    Object.keys(d).forEach((k) => conta(r.campos, k));
    if (tipo === "pedido") {
      conta(r.status, String(d.status ?? d.etapa ?? d.orderStatus ?? "(vazio)"));
      conta(r.origem, String(d.source ?? d.origem ?? d.origin ?? (d.motoqueiro ? "(tem motoqueiro)" : "(sem origem)")));
    } else {
      const f = soDigitos(d.telefone || d.phone || d.whatsapp);
      if (f) r.fones.add(f);
      conta(r.origem, String(d.origem ?? d.source ?? "(sem origem)"));
      if (d.senha || d.password) conta(r.status, "senha em texto puro");
      if (d.senhaHash) conta(r.status, "senha com hash");
    }
  });
  return r;
}

function sobreposicao(resultados, chave) {
  const nomes = Object.keys(resultados);
  const out = {};
  for (let i = 0; i < nomes.length; i++) {
    for (let j = i + 1; j < nomes.length; j++) {
      const a = resultados[nomes[i]][chave], b = resultados[nomes[j]][chave];
      let n = 0;
      a.forEach((x) => { if (b.has(x)) n++; });
      if (n) out[`${nomes[i]} ∩ ${nomes[j]}`] = n;
    }
  }
  return out;
}

const resumir = (r) => ({
  total: r.total,
  // só os 25 campos mais comuns, para ver o "formato" de cada coleção
  campos: Object.fromEntries(Object.entries(r.campos).sort((a, b) => b[1] - a[1]).slice(0, 25)),
  status: r.status,
  origem: r.origem,
});

(async () => {
  const lojas = await db.collection(BASE).listDocuments();
  const relatorio = { geradoEm: new Date().toISOString(), lojas: [] };

  for (const [i, lojaRef] of lojas.entries()) {
    const pedidos = {}, clientes = {};
    for (const c of PEDIDOS) pedidos[c] = await analisarColecao(lojaRef, c, "pedido");
    for (const c of CLIENTES) clientes[c] = await analisarColecao(lojaRef, c, "cliente");
    const totalPedidos = Object.values(pedidos).reduce((s, r) => s + r.total, 0);
    const totalClientes = Object.values(clientes).reduce((s, r) => s + r.total, 0);
    if (!totalPedidos && !totalClientes) continue;

    relatorio.lojas.push({
      loja: `loja_${i + 1}`, // anonimizado
      pedidos: Object.fromEntries(Object.entries(pedidos).map(([k, r]) => [k, resumir(r)])),
      pedidosMesmoIdEm: sobreposicao(pedidos, "ids"),
      clientes: Object.fromEntries(Object.entries(clientes).map(([k, r]) => [k, resumir(r)])),
      clientesMesmoIdEm: sobreposicao(clientes, "ids"),
      clientesMesmoTelefoneEm: sobreposicao(clientes, "fones"),
    });
  }

  console.log(JSON.stringify(relatorio, null, 2));
})().catch((e) => { console.error("Erro:", e.message); process.exit(1); });
