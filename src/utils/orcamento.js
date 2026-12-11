// Datas do orçamento ficam como 'AAAA-MM-DD' no horário local: vencer é comparar textos.
export const dataLocal = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');

export const dataBr = (iso) => (iso || '').split('-').reverse().join('/');

/** Data de validade. Vazio quando o orçamento não tem prazo. */
export const validoAte = (dias, hoje = new Date()) => {
    const n = Math.min(3650, Math.floor(dias));
    return n >= 1 ? dataLocal(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n)) : '';
};

export const numeroOrcamento = (n) => String(n).padStart(4, '0');

/** Só vence o que ainda está em aberto: aprovado e recusado já foram resolvidos. */
export function situacao(orc, hoje = dataLocal()) {
    if (orc.status === 'aprovado') return { chave: 'aprovado', texto: 'Aprovado' };
    if (orc.status === 'recusado') return { chave: 'recusado', texto: 'Recusado' };
    if (!orc.validoAte) return { chave: 'aberto', texto: 'Em aberto' };
    const faltam = Math.round((Date.parse(orc.validoAte) - Date.parse(hoje)) / 86400000);
    if (faltam < 0) return { chave: 'vencido', texto: faltam === -1 ? 'Venceu ontem' : `Venceu há ${-faltam} dias` };
    if (faltam > 3) return { chave: 'aberto', texto: 'Em aberto' };
    return { chave: 'aberto', perto: true, texto: ['Vence hoje', 'Vence amanhã'][faltam] || `Vence em ${faltam} dias` };
}

/**
 * Pedido da Gestão de Pedidos a partir de um orçamento aprovado, já na coluna de produção.
 * Os campos repetidos com outros nomes são os que o quadro de pedidos lê.
 */
export function pedidoDoOrcamento(orc, numeroPedido, id, agora = new Date()) {
    const quando = agora.toISOString();
    const codigo = String(numeroPedido).padStart(4, '0');
    const cliente = orc.cliente || 'Cliente';
    const obs = [`Orçamento 3D ${numeroOrcamento(orc.numero)}`, (orc.observacoes || '').trim()].filter(Boolean).join('. ');
    const items = orc.itens.map((i, n) => ({
        id: `${orc.id}-${n}`, pecaId: i.id, name: i.nome, nome: i.nome, qtd: i.qtd, quantity: i.qtd, price: i.preco, preco: i.preco,
        ...(i.tamanho ? { tamanho: i.tamanho } : {}),
    }));
    return {
        id, tipoRegistro: 'pedido', isQuote: false, origem: 'orcamento3d', orcamentoId: orc.id,
        orderNumber: codigo, numeroPedido: codigo, codigo,
        customerName: cliente, clienteNome: cliente, nomeCliente: cliente, nome: cliente,
        items, itens: items, products: items, resumoItens: items.map(i => `${i.qtd}x ${i.name}`).join(', '),
        subtotal: orc.total, total: orc.total, valorTotal: orc.total, totalAmount: orc.total,
        deliveryFee: 0, discount: 0, notes: obs, observacao: obs, observacoes: obs,
        status: 'producao', etapa: 'producao', orderStatus: 'producao', datasEtapas: { producao: quando },
        createdAt: quando, updatedAt: quando, timestamp: agora.getTime(),
    };
}
