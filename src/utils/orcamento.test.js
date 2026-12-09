import test from 'node:test';
import assert from 'node:assert/strict';
import { dataBr, dataLocal, numeroOrcamento, pedidoDoOrcamento, situacao, validoAte } from './orcamento.js';

test('validade vira o mês e o ano', () => {
    const dia = new Date(2026, 11, 28, 23, 50);
    assert.deepEqual([dataLocal(dia), validoAte(7, dia), validoAte(0, dia), validoAte(1.9, dia)], ['2026-12-28', '2027-01-04', '', '2026-12-29']);
    assert.equal(dataBr('2027-01-04'), '04/01/2027');
    assert.equal(numeroOrcamento(12), '0012');
});

test('só vence depois do último dia e só se estiver em aberto', () => {
    const em = (ate, status = 'aberto') => situacao({ validoAte: ate, status }, '2026-12-31');
    assert.deepEqual(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-03', '2027-01-04', ''].map(d => em(d).texto),
        ['Venceu há 2 dias', 'Venceu ontem', 'Vence hoje', 'Vence amanhã', 'Vence em 3 dias', 'Em aberto', 'Em aberto']);
    assert.deepEqual([em('2026-12-30').chave, em('2026-12-31').chave, em('2020-01-01', 'aprovado').chave, em('2020-01-01', 'recusado').chave], ['vencido', 'aberto', 'aprovado', 'recusado']);
});

test('orçamento aprovado vira pedido na coluna de produção', () => {
    const orc = { id: 'o1', numero: 7, cliente: 'Ana', observacoes: ' Cor azul ', total: 59.8,
        itens: [{ id: 'p1', nome: 'Gengar', tamanho: '8 x 10 x 9 cm', qtd: 2, preco: 23.9, total: 47.8 }, { id: 'p2', nome: 'Gato', qtd: 1, preco: 12, total: 12 }] };
    const p = pedidoDoOrcamento(orc, 12, 'x', new Date(2026, 11, 9));
    assert.deepEqual([p.orderNumber, p.status, p.tipoRegistro, p.customerName, p.total, p.notes, p.resumoItens],
        ['0012', 'producao', 'pedido', 'Ana', 59.8, 'Orçamento 3D 0007. Cor azul', '2x Gengar, 1x Gato']);
    assert.deepEqual(p.items[0], { id: 'o1-0', pecaId: 'p1', name: 'Gengar', nome: 'Gengar', qtd: 2, quantity: 2, price: 23.9, preco: 23.9, tamanho: '8 x 10 x 9 cm' });
    assert.equal(pedidoDoOrcamento({ ...orc, cliente: '', observacoes: '' }, 3, 'y').notes, 'Orçamento 3D 0007');
});
