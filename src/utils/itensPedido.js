// Itens de um pedido com a foto do produto e, para peças do módulo 3D, o desenho com as medidas.

const normalizar = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
// "Vaso (Azul, Grande)" também vale para "Vaso": a loja grava a variação junto do nome
const nomes = (t) => { const n = normalizar(t); const base = n.replace(/\s*\(.*\)$/, ''); return base && base !== n ? [n, base] : [n]; };
const porNome = (lista, campo, nome) => {
    for (const n of nomes(nome)) {
        const achou = n && lista.find(x => normalizar(x[campo]) === n);
        if (achou) return achou;
    }
    return null;
};

/**
 * pecas: peças do módulo Impressão 3D; catalogo: produtos do Catálogo;
 * orcamento: o orçamento 3D que gerou o pedido, quando houver.
 */
export function ilustrarItens(pedido, { catalogo = [], pecas = [], orcamento = null } = {}) {
    const itens = Array.isArray(pedido?.items) ? pedido.items : Array.isArray(pedido?.itens) ? pedido.itens : [];
    return itens.map((it, i) => {
        const nome = it.name || it.nome || 'Produto';
        // Itens antigos guardam só a posição no orçamento: "<id do orçamento>-<posição>"
        const posicao = orcamento && String(it.id || '').startsWith(`${pedido.orcamentoId}-`) ? String(it.id).slice(pedido.orcamentoId.length + 1) : '';
        const pecaId = it.pecaId || orcamento?.itens?.[posicao]?.id;
        const peca = (pecaId && pecas.find(p => p.id === pecaId)) || porNome(pecas, 'nome', nome);
        const idProduto = it.productId || it.id;
        const produto = (idProduto && catalogo.find(p => String(p.id) === String(idProduto))) || porNome(catalogo, 'name', nome);
        const tamanho = it.tamanho || peca?.tamanho || '';
        const qtd = Number(it.qtd || it.quantity || it.quantidade || 1);
        const preco = Number(it.price || it.preco || it.unitPrice || 0);
        return {
            chave: it.id || `item-${i}`,
            nome, qtd, preco, total: qtd * preco, tamanho,
            foto: it.imageUrl || produto?.imageUrl || peca?.foto || '',
            // Se a peça mudou de tamanho depois do pedido, o desenho novo não vale
            desenho: peca?.desenho && (!it.tamanho || peca.tamanho === it.tamanho) ? peca.desenho : '',
        };
    });
}
