// Pedidos da Gestão de Pedidos levados para o caixa diário (tela Vendas).
import { dataLocal } from './orcamento.js';

const ESTADOS_FORA = ['cancelado', 'cancelled', 'canceled'];

/** Início e fim do dia local em ISO, para buscar pelo createdAt (gravado em UTC). */
export function limitesDoDia(dia) {
    const [a, m, d] = dia.split('-').map(Number);
    return [new Date(a, m - 1, d).toISOString(), new Date(a, m - 1, d + 1).toISOString()];
}

const ehOrcamento = (o) => o.tipoRegistro === 'orcamento' || o.isQuote === true || String(o.status || '').toLowerCase() === 'orcamento';
const formaDoPedido = (o) => String(o.paymentMethod || o.formaPagamento || o.pagamento || '').trim() || 'Não informado';
const valorDoPedido = (o) => Number(o.total ?? o.valorTotal ?? o.totalAmount ?? 0) || 0;
const normalizar = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/**
 * Coluna do caixa para uma forma de pagamento do pedido: a escolhida antes pela loja,
 * a de mesmo nome ou, para os nomes do site (PIX, Cartão de Crédito...), a mais parecida.
 */
export function colunaSugerida(forma, colunas, mapaSalvo = {}) {
    if (colunas.some(c => c.id === mapaSalvo[forma])) return mapaSalvo[forma];
    const f = normalizar(forma);
    const nome = (c) => normalizar(c.name);
    const igual = colunas.find(c => nome(c) === f);
    if (igual) return igual.id;
    const tem = (...partes) => colunas.find(c => partes.every(x => nome(c).includes(x)));
    if (f.includes('pix')) return (tem('pix', 'online') || tem('pix'))?.id || '';
    if (f.includes('credito')) return tem('credito')?.id || '';
    if (f.includes('debito')) return tem('debito')?.id || '';
    if (f.includes('dinheiro')) return tem('dinheiro')?.id || '';
    return '';
}

/**
 * Pedidos do dia que ainda não foram para o caixa, agrupados por forma de pagamento.
 * Orçamentos, cancelados e os já lançados ficam de fora.
 */
export function pedidosParaCaixa(pedidos, dia, jaLancados = {}) {
    const vistos = new Set();
    const novos = [];
    let lancados = 0;
    for (const o of pedidos) {
        if (!o?.id || vistos.has(o.id)) continue;
        vistos.add(o.id);
        if (!o.createdAt || dataLocal(new Date(o.createdAt)) !== dia) continue;
        if (ehOrcamento(o) || ESTADOS_FORA.includes(String(o.status || '').toLowerCase())) continue;
        if (jaLancados[o.id]) { lancados++; continue; }
        novos.push(o);
    }
    const grupos = new Map();
    novos.sort((a, b) => String(a.orderNumber || '').localeCompare(String(b.orderNumber || '')));
    for (const o of novos) {
        const forma = formaDoPedido(o);
        if (!grupos.has(forma)) grupos.set(forma, { forma, total: 0, pedidos: [] });
        const g = grupos.get(forma);
        g.total += valorDoPedido(o);
        g.pedidos.push({ id: o.id, numero: o.orderNumber || o.codigo || '', cliente: o.customerName || o.clienteNome || o.nome || '', valor: valorDoPedido(o) });
    }
    const lista = [...grupos.values()].map(g => ({ ...g, total: Math.round(g.total * 100) / 100 })).sort((a, b) => b.total - a.total);
    return { grupos: lista, lancados };
}

/**
 * O que gravar no caixa do dia: soma nas colunas escolhidas, conta os pedidos
 * e anota cada pedido lançado para não entrar duas vezes.
 */
export function lancamentoNoCaixa(registro, grupos, escolha) {
    const num = (v) => parseFloat(String(v || 0).replace(',', '.')) || 0;
    const dinheiro = (v) => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
    const somas = {};
    const pedidosLancados = {};
    let qtd = 0;
    for (const g of grupos) {
        const col = escolha[g.forma];
        if (!col) continue;
        somas[col] = (somas[col] ?? num(registro[col])) + g.total;
        g.pedidos.forEach(p => { pedidosLancados[p.id] = { coluna: col, valor: p.valor, numero: p.numero }; qtd++; });
    }
    const dados = Object.fromEntries(Object.entries(somas).map(([k, v]) => [k, dinheiro(v)]));
    return { ...dados, qtdPedidos: String(num(registro.qtdPedidos) + qtd), pedidosLancados, qtd };
}
