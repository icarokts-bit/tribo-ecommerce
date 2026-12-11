import { p, getTxMonth, isInvoicePayment } from './finance.js';

// Cartão = documento de `accounts` com type 'cartao' (closing = dia que fecha, due = dia que vence).
// Cada compra vai para a fatura do mês em que vence (clearanceDate).

export const ehCartao = (conta) => conta?.type === 'cartao';
const contaDe = (nome, accounts) => (accounts || []).find(a => a.name === nome);

// Lançamentos antigos guardam o cartão só pelo nome ("CARTÃO ...")
export const ehContaCartao = (nome, accounts) => {
    const conta = contaDe(nome, accounts);
    return conta ? ehCartao(conta) : /CART[ÃA]O/i.test(nome || '');
};

const centavos = (v) => Math.round(p(v) * 100) / 100;
const ultimoDia = (ano, mes) => new Date(ano, mes, 0).getDate();
const montar = (ano, mes, dia) => {
    const a = ano + Math.floor((mes - 1) / 12), m = ((mes - 1) % 12 + 12) % 12 + 1;
    return `${a}-${String(m).padStart(2, '0')}-${String(Math.min(dia, ultimoDia(a, m))).padStart(2, '0')}`;
};

export const mesBR = (mes) => mes.split('-').reverse().join('/');
export const mesSeguinte = (mes) => { const [a, m] = mes.split('-').map(Number); return montar(a, m + 1, 1).slice(0, 7); };

// Vencimento da fatura de um mês ('AAAA-MM'); sem o dia cadastrado, usa 10
export const vencimentoDaFatura = (cartao, mes) => {
    const [a, m] = mes.split('-').map(Number);
    return montar(a, m, Number(cartao?.due) || 10);
};

// Compra feita no dia do fechamento ou depois cai na fatura seguinte. '' = cartão sem os dias cadastrados.
export function vencimentoDaCompra(data, cartao) {
    const fecha = Number(cartao?.closing), vence = Number(cartao?.due);
    if (!ehCartao(cartao) || !fecha || !vence || !data) return '';
    const [a, m, d] = data.split('-').map(Number);
    let mes = m;
    if (d >= Math.min(fecha, ultimoDia(a, m))) mes++;
    if (vence <= fecha) mes++;
    return montar(a, mes, vence);
}

// Divide a compra em parcelas, uma por fatura. Os centavos que sobram ficam na primeira.
export function parcelarCompra(compra, vezes, cartao) {
    const n = Math.max(1, parseInt(vezes) || 1);
    const total = Math.round(p(compra.amount) * 100), cada = Math.floor(total / n);
    const [a, m, d] = compra.clearanceDate.split('-').map(Number);
    return Array.from({ length: n }, (_, i) => ({
        ...compra,
        description: n > 1 ? `${compra.description} (${i + 1}/${n})` : compra.description,
        amount: (i === 0 ? total - cada * (n - 1) : cada) / 100,
        clearanceDate: i === 0 ? compra.clearanceDate : montar(a, m + i, Number(cartao?.due) || d),
        installments: n,
    }));
}

const categoria = (t) => (t.category || '').trim().toLowerCase();
// Pagar ou rolar a fatura só move saldo: não é receita nem custo
export const ehMovimentoDeFatura = (t) => /^(baixa fatura|fatura rolada|saldo rolado|pagamento de fatura)/.test(categoria(t));
const ehRolagem = (t) => (t.description || '').includes('Rolagem');
// Entrada no cartão que abate a fatura. Estorno de compra não conta: ele diminui o total.
const ehBaixa = (t) => t.type === 'entrada' && isInvoicePayment(t) && categoria(t) !== 'fatura rolada';
const mesDaFatura = (t) => (ehBaixa(t) && t.billingMonth) || getTxMonth(t);

const somar = (lista) => {
    const r = { total: 0, pago: 0, rolado: 0 };
    lista.forEach(t => {
        if (!ehBaixa(t)) r.total += t.type === 'entrada' ? -p(t.amount) : p(t.amount);
        else if (ehRolagem(t)) r.rolado += p(t.amount);
        else r.pago += p(t.amount);
    });
    Object.keys(r).forEach(k => { r[k] = centavos(r[k]); });
    return { ...r, saldo: centavos(r.total - r.pago - r.rolado) };
};

export const TOLERANCIA = 0.05;

/** Fatura de um cartão no mês: compras, total, pago, rolado e saldo que falta. */
export function lerFatura(cartao, transactions, mes) {
    const doMes = (transactions || []).filter(t => t.account === cartao.name && t.type !== 'transferencia' && mesDaFatura(t) === mes);
    const soma = somar(doMes);
    return {
        ...soma,
        compras: doMes.filter(t => !ehBaixa(t)).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
        baixas: doMes.filter(ehBaixa),
        quitada: soma.total > 0 && soma.saldo <= TOLERANCIA,
        vencimento: vencimentoDaFatura(cartao, mes),
    };
}

/** Tudo o que ainda se deve no cartão, somando as parcelas das próximas faturas. */
export const dividaDoCartao = (cartao, transactions) =>
    somar((transactions || []).filter(t => t.account === cartao.name && t.type !== 'transferencia')).saldo;

/** Conjunto de 'nome do cartão|AAAA-MM' com a fatura quitada. */
export function faturasQuitadas(accounts, transactions) {
    const cartoes = new Set((accounts || []).filter(ehCartao).map(a => a.name));
    const grupos = {};
    (transactions || []).forEach(t => {
        if (!cartoes.has(t.account) || t.type === 'transferencia') return;
        const chave = `${t.account}|${mesDaFatura(t)}`;
        (grupos[chave] = grupos[chave] || []).push(t);
    });
    return new Set(Object.keys(grupos).filter(k => { const s = somar(grupos[k]); return s.total > 0 && s.saldo <= TOLERANCIA; }));
}

/**
 * Lançamentos do pagamento de uma fatura: sai da conta e abate no cartão.
 * Com `rolar`, o que faltar passa para a fatura do mês seguinte. `baixaId` permite desfazer tudo junto.
 */
export function pagamentoDaFatura({ cartao, mes, saldo, valor, conta, data, rolar, baixaId }) {
    const agora = new Date().toISOString();
    const base = { status: 'pago', date: data, billingMonth: mes, category: 'Baixa Fatura', baixaId, installments: 1, timestamp: agora, createdAt: agora };
    const noCartao = { ...base, account: cartao.name, type: 'entrada', clearanceDate: `${mes}-28` };
    const lista = [
        { ...base, account: conta, type: 'saida', clearanceDate: data, amount: valor, description: `Baixa Fatura ${cartao.name}` },
        { ...noCartao, amount: valor, description: `Pagamento de Fatura Mês ${mesBR(mes)}` },
    ];
    const resta = centavos(saldo - valor);
    // Pagou a mais: a diferença é juros ou multa, e entra como custo na própria fatura
    if (resta < 0) lista.push({ ...noCartao, type: 'saida', amount: -resta, category: 'Taxas Bancárias', clearanceDate: vencimentoDaFatura(cartao, mes), description: `Juros e encargos ${cartao.name}` });
    if (rolar && resta > 0) {
        const prox = mesSeguinte(mes);
        lista.push(
            { ...noCartao, amount: resta, description: 'Rolagem para o próximo mês' },
            { ...noCartao, type: 'saida', status: 'pendente', amount: resta, category: 'Fatura Rolada', billingMonth: prox,
                clearanceDate: vencimentoDaFatura(cartao, prox), description: `Saldo em aberto de ${mesBR(mes)}` },
        );
    }
    return lista;
}
