import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosDoPedido, etapaDoPedido, mudarEtapa } from './pedido.js';

test('lê o pedido da loja', () => {
    const d = dadosDoPedido({ id: 'x', orderNumber: '0007', customerName: 'Ana', telefone: '11999990000', email: 'a@a', cep: '01000-000', address: 'Rua B, 2', rua: 'Rua Velha',
        shippingMethod: 'PAC', deliveryFee: 20, subtotal: 50, total: 70, paymentMethod: 'PIX', source: 'ecommerce', status: 'novo', items: [{ price: 25, qtd: 2 }] });
    assert.deepEqual([d.numero, d.envio, d.correios, d.subtotal, d.frete, d.total, d.endereco, d.origem, d.faltam, d.pago],
        ['0007', 'Correios PAC', true, 50, 20, 70, 'Rua B, 2', 'Loja online', [], false]);
});

test('pedido de orçamento 3D avisa o que falta para enviar', () => {
    const d = dadosDoPedido({ orcamentoId: 'o', nome: 'Beto', deliveryFee: 0, total: 29.9, status: 'producao', items: [{ price: 29.9, qtd: 1 }] });
    assert.deepEqual([d.origem, d.envio, d.pagamento, d.subtotal, d.faltam], ['Orçamento 3D', '', '', 29.9, ['telefone', 'forma de envio', 'endereço', 'forma de pagamento']]);
    assert.deepEqual(dadosDoPedido({ shippingMethod: 'Retirada', telefone: '1', pagamento: 'PIX' }).faltam, []);
});

test('etapas e datas', () => {
    assert.deepEqual([{ status: 'shipped' }, { orderStatus: 'pending' }, { status: 'cancelado' }, { status: 'novo', isQuote: true }, { status: 'estranho' }].map(etapaDoPedido),
        ['enviado', 'novo', 'cancelado', 'orcamento', 'novo']);
    const p = mudarEtapa({ id: 'x', datasEtapas: { producao: 'a' } }, 'concluido', 'b');
    assert.deepEqual([p.orderStatus, p.deliveredAt, p.datasEtapas], ['delivered', 'b', { producao: 'a', concluido: 'b' }]);
    assert.deepEqual([mudarEtapa(p, 'cancelado', 'c').datasEtapas, mudarEtapa(p, 'cancelado', 'c').status], [{ producao: 'a', concluido: 'b' }, 'cancelado']);
});
