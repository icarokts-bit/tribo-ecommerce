// Leitura única dos pedidos. Loja, quadro e orçamento 3D gravam alguns campos com nomes diferentes.

export const ETAPAS = [
    { id: 'novo', nome: 'Recebido', aceitos: ['novo', 'novos', 'pending', 'pendente', 'aguardando', 'recebido'] },
    { id: 'producao', nome: 'Em produção', aceitos: ['producao', 'impressora', 'fabrico', 'preparando', 'printing', 'em_producao'] },
    { id: 'embalagem', nome: 'Embalagem', aceitos: ['embalagem', 'separacao', 'pronto', 'packing', 'ready'] },
    { id: 'enviado', nome: 'Enviado', aceitos: ['enviado', 'retirada', 'shipped'] },
    { id: 'concluido', nome: 'Entregue', aceitos: ['concluido', 'finalizado', 'entregue', 'delivered', 'completed'] },
];

export const FORMAS_PAGAMENTO = ['PIX', 'Cartão de Crédito', 'Cartão de Débito', 'Boleto', 'Dinheiro'];

const ENTREGAS = { Retirada: 'Retirada na loja', PAC: 'Correios PAC', SEDEX: 'Correios SEDEX', Jadlog: 'Transportadora Jadlog', Motoboy: 'Entrega local / Motoboy' };

const primeiro = (...v) => String(v.find(x => String(x ?? '').trim()) ?? '').trim();
const numero = (...v) => Number(v.find(x => x !== undefined && x !== null && x !== '') ?? 0) || 0;

/** id de ETAPAS, 'cancelado' ou 'orcamento'. */
export function etapaDoPedido(ped) {
    const st = String(ped.status || ped.etapa || ped.orderStatus || 'novo').toLowerCase().trim();
    if (ped.tipoRegistro === 'orcamento' || ped.isQuote === true || st === 'orcamento') return 'orcamento';
    if (['cancelado', 'cancelled', 'canceled'].includes(st)) return 'cancelado';
    return ETAPAS.find(e => e.aceitos.includes(st))?.id || 'novo';
}

export function dadosDoPedido(ped) {
    const itens = Array.isArray(ped.items) ? ped.items : Array.isArray(ped.itens) ? ped.itens : [];
    const somaItens = itens.reduce((s, i) => s + numero(i.price, i.preco, i.unitPrice) * (numero(i.qtd, i.quantity, i.quantidade) || 1), 0);
    const frete = numero(ped.deliveryFee, ped.valorFrete, ped.taxaEntrega);
    const desconto = numero(ped.discount, ped.desconto);
    const total = numero(ped.total, ped.valorTotal, ped.totalAmount);
    const envio = primeiro(ped.shippingMethod, ped.modalidadeFrete);
    const etapa = etapaDoPedido(ped);
    // O endereço digitado em "Editar" só muda o texto completo; rua e número soltos podem estar velhos
    const endereco = primeiro(ped.address, ped.endereco, ped.deliveryAddress);
    const telefone = primeiro(ped.customerPhone, ped.clienteTelefone, ped.telefone, ped.whatsapp);
    const pagamento = primeiro(ped.paymentMethod, ped.formaPagamento, ped.pagamento);
    const retirada = envio === 'Retirada';
    return {
        numero: primeiro(ped.orderNumber, ped.numeroPedido, ped.codigo) || String(ped.id || '').slice(0, 6).toUpperCase(),
        etapa,
        origem: ped.orcamentoId ? 'Orçamento 3D' : ped.source === 'ecommerce' || ped.origem === 'E-commerce' ? 'Loja online' : 'Lançado no painel',
        criadoEm: ped.createdAt || ped.dataPedido || (ped.timestamp ? new Date(ped.timestamp).toISOString() : ''),
        cliente: primeiro(ped.customerName, ped.clienteNome, ped.nomeCliente, ped.nome) || 'Cliente',
        telefone, email: primeiro(ped.customerEmail, ped.email),
        cep: primeiro(ped.cep), endereco, retirada,
        envio: ENTREGAS[envio] || envio,
        correios: /^(pac|sedex)$/i.test(envio),
        rastreio: primeiro(ped.trackingCode, ped.codigoRastreio),
        pagamento, pago: ped.pago === true, pagoEm: ped.pagoEm || '',
        subtotal: numero(ped.subtotal) || somaItens || Math.max(0, total - frete + desconto),
        frete, desconto, total,
        observacoes: primeiro(ped.observacao, ped.notes, ped.observacoes),
        faltam: [!telefone && 'telefone', !envio && 'forma de envio', !retirada && !endereco && 'endereço', !pagamento && 'forma de pagamento'].filter(Boolean),
    };
}

const normal = (st) => ETAPAS.some(e => e.id === st);

/** Campos que mudam ao trocar de etapa, com a data de cada uma. */
export function mudarEtapa(ped, novo, agora = new Date().toISOString()) {
    return {
        ...ped,
        tipoRegistro: novo === 'orcamento' ? 'orcamento' : 'pedido', isQuote: novo === 'orcamento',
        status: novo, etapa: novo, orderStatus: novo === 'concluido' ? 'delivered' : novo,
        deliveredAt: novo === 'concluido' ? agora : (ped.deliveredAt || null),
        ...(normal(novo) ? { datasEtapas: { ...ped.datasEtapas, [novo]: agora } } : {}),
        updatedAt: agora,
    };
}
