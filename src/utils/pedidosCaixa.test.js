import test from 'node:test';
import assert from 'node:assert/strict';
import { colunaSugerida, lancamentoNoCaixa, limitesDoDia, pedidosParaCaixa } from './pedidosCaixa.js';

const COLUNAS = [
    { id: 'dinheiro', name: 'Dinheiro' }, { id: 'pix', name: 'PIX Físico' }, { id: 'pixOnline', name: 'PIX Online' },
    { id: 'debito', name: 'Débito' }, { id: 'credito', name: 'Crédito' },
];
const hora = (h, dia = 9) => new Date(2026, 11, dia, h, 30).toISOString();

test('cada forma do site cai na coluna parecida, ou na escolhida antes', () => {
    assert.deepEqual(['PIX', 'Cartão de Crédito', 'Cartão de Débito', 'Dinheiro', 'Boleto', 'pix online'].map(f => colunaSugerida(f, COLUNAS)),
        ['pixOnline', 'credito', 'debito', 'dinheiro', '', 'pixOnline']);
    assert.equal(colunaSugerida('PIX', COLUNAS, { PIX: 'pix' }), 'pix');
    assert.equal(colunaSugerida('PIX', COLUNAS, { PIX: 'coluna_apagada' }), 'pixOnline');
    assert.equal(colunaSugerida('PIX', [{ id: 'p', name: 'Pix' }]), 'p');
});

test('só entram os pedidos do dia, sem orçamento, cancelado ou repetido', () => {
    const pedidos = [
        { id: 'a', orderNumber: '0002', customerName: 'Ana', paymentMethod: 'PIX', total: 10.1, createdAt: hora(23) },
        { id: 'b', orderNumber: '0001', customerName: 'Beto', formaPagamento: 'PIX', total: 5.2, createdAt: hora(8) },
        { id: 'c', paymentMethod: 'Boleto', total: 30, createdAt: hora(12) },
        { id: 'a', paymentMethod: 'PIX', total: 10.1, createdAt: hora(23) },
        { id: 'd', paymentMethod: 'PIX', total: 99, createdAt: hora(12), status: 'cancelado' },
        { id: 'e', paymentMethod: 'PIX', total: 99, createdAt: hora(12), tipoRegistro: 'orcamento' },
        { id: 'f', paymentMethod: 'PIX', total: 99, createdAt: hora(0, 10) },
        { id: 'g', paymentMethod: 'PIX', total: 7, createdAt: hora(9) },
        { id: 'h', total: 3, createdAt: hora(9) },
    ];
    const r = pedidosParaCaixa(pedidos, '2026-12-09', { g: { valor: 7 } });
    assert.equal(r.lancados, 1);
    assert.deepEqual(r.grupos.map(g => [g.forma, g.total, g.pedidos.map(p => p.numero || p.id)]),
        [['Boleto', 30, ['c']], ['PIX', 15.3, ['0001', '0002']], ['Não informado', 3, ['h']]]);
});

test('soma ao que já está no caixa e conta os pedidos', () => {
    const grupos = [{ forma: 'PIX', total: 15.3, pedidos: [{ id: 'a', valor: 10.1, numero: '0002' }, { id: 'b', valor: 5.2, numero: '0001' }] },
        { forma: 'Boleto', total: 30, pedidos: [{ id: 'c', valor: 30, numero: '0003' }] },
        { forma: 'Outro', total: 1, pedidos: [{ id: 'x', valor: 1 }] }];
    const r = lancamentoNoCaixa({ pixOnline: '4,70', qtdPedidos: '2' }, grupos, { PIX: 'pixOnline', Boleto: 'pixOnline' });
    assert.deepEqual([r.pixOnline, r.qtdPedidos, r.qtd, Object.keys(r.pedidosLancados)], ['50,00', '5', 3, ['a', 'b', 'c']]);
});

test('o dia vai da meia-noite à meia-noite no horário local', () => {
    const [ini, fim] = limitesDoDia('2026-12-31');
    assert.equal(new Date(ini).getDate(), 31);
    assert.equal(new Date(fim).getFullYear(), 2027);
    assert.equal(new Date(fim) - new Date(ini), 86400000);
});
