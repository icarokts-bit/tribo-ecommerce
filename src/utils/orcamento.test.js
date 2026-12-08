import test from 'node:test';
import assert from 'node:assert/strict';
import { dataBr, dataLocal, numeroOrcamento, situacao, validoAte } from './orcamento.js';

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
