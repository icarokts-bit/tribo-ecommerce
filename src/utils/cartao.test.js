import test from 'node:test';
import assert from 'node:assert/strict';
import { vencimentoDaCompra, parcelarCompra, lerFatura, pagamentoDaFatura, dividaDoCartao, faturasQuitadas, ehContaCartao } from './cartao.js';
import { p } from './finance.js';

const nu = { name: 'Nubank', type: 'cartao', closing: 3, due: 10 };
const c6 = { name: 'C6', type: 'cartao', closing: 25, due: 5 };
const compra = (extra) => ({ account: 'Nubank', type: 'saida', amount: 100, date: '2026-12-01', clearanceDate: '2026-12-10', description: 'Filamento', category: 'Insumos', ...extra });

test('compra cai na fatura certa conforme o fechamento', () => {
    assert.equal(vencimentoDaCompra('2026-12-02', nu), '2026-12-10');
    assert.equal(vencimentoDaCompra('2026-12-03', nu), '2027-01-10');
    assert.equal(vencimentoDaCompra('2026-12-24', c6), '2027-01-05');
    assert.equal(vencimentoDaCompra('2026-12-25', c6), '2027-02-05');
    assert.equal(vencimentoDaCompra('2026-02-28', { type: 'cartao', closing: 31, due: 8 }), '2026-04-08');
    assert.equal(vencimentoDaCompra('2026-12-02', { type: 'corrente', closing: 3, due: 10 }), '');
    assert.equal(vencimentoDaCompra('2026-12-02', { type: 'cartao' }), '');
});

test('parcelas somam o total e vencem uma por mês', () => {
    const r = parcelarCompra(compra({ amount: 100 }), 3, nu);
    assert.deepEqual(r.map(t => t.amount), [33.34, 33.33, 33.33]);
    assert.deepEqual(r.map(t => t.clearanceDate), ['2026-12-10', '2027-01-10', '2027-02-10']);
    assert.equal(r[1].description, 'Filamento (2/3)');
    // Vencimento dia 31 não pula fevereiro
    assert.deepEqual(parcelarCompra(compra({ clearanceDate: '2027-01-31' }), 3, { due: 31 }).map(t => t.clearanceDate), ['2027-01-31', '2027-02-28', '2027-03-31']);
    assert.equal(parcelarCompra(compra(), 1, nu)[0].description, 'Filamento');
});

test('fatura soma compras, abate estorno e separa os meses', () => {
    const txs = [compra(), compra({ amount: '50,50' }), compra({ type: 'entrada', amount: 20, description: 'Estorno' }), compra({ clearanceDate: '2027-01-10' }), compra({ account: 'C6' }),
        compra({ amount: 10, description: 'Fatura de energia' })];
    const f = lerFatura(nu, txs, '2026-12');
    assert.equal(f.total, 140.5);
    assert.equal(f.saldo, 140.5);
    assert.equal(f.compras.length, 4);
    assert.equal(f.quitada, false);
    assert.equal(f.vencimento, '2026-12-10');
    assert.equal(dividaDoCartao(nu, txs), 240.5);
});

test('pagamento integral quita só a fatura paga', () => {
    const txs = [compra(), compra({ clearanceDate: '2027-01-10' })];
    const pg = pagamentoDaFatura({ cartao: nu, mes: '2026-12', saldo: 100, valor: 100, conta: 'Itaú', data: '2026-12-09', rolar: true, baixaId: 'b' });
    assert.equal(pg.length, 2);
    const todos = [...txs, ...pg];
    assert.equal(lerFatura(nu, todos, '2026-12').quitada, true);
    assert.equal(lerFatura(nu, todos, '2027-01').saldo, 100);
    assert.deepEqual([...faturasQuitadas([nu], todos)], ['Nubank|2026-12']);
    assert.equal(dividaDoCartao(nu, todos), 100);
});

test('pagamento parcial rola o resto ou deixa em aberto', () => {
    const base = { cartao: nu, mes: '2026-12', saldo: 100, valor: 30.1, conta: 'Itaú', data: '2026-12-09', baixaId: 'b' };
    const rolou = [compra(), ...pagamentoDaFatura({ ...base, rolar: true })];
    const dez = lerFatura(nu, rolou, '2026-12'), jan = lerFatura(nu, rolou, '2027-01');
    assert.deepEqual([dez.pago, dez.rolado, dez.saldo, dez.quitada], [30.1, 69.9, 0, true]);
    assert.deepEqual([jan.total, jan.saldo], [69.9, 69.9]);
    assert.equal(dividaDoCartao(nu, rolou), 69.9);
    assert.equal(lerFatura(nu, [compra(), ...pagamentoDaFatura({ ...base, rolar: false })], '2026-12').saldo, 69.9);
});

test('pagamento acima do saldo vira juros e quita', () => {
    const pg = pagamentoDaFatura({ cartao: nu, mes: '2026-12', saldo: 100, valor: 108.5, conta: 'Itaú', data: '2026-12-15', rolar: true, baixaId: 'b' });
    assert.equal(pg.length, 3);
    assert.deepEqual([pg[2].amount, pg[2].category], [8.5, 'Taxas Bancárias']);
    const f = lerFatura(nu, [compra(), ...pg], '2026-12');
    assert.deepEqual([f.total, f.pago, f.saldo, f.quitada], [108.5, 108.5, 0, true]);
});

test('reconhece cartão pelo cadastro e, nos antigos, pelo nome', () => {
    assert.equal(ehContaCartao('Nubank', [nu]), true);
    assert.equal(ehContaCartao('CARTÃO VISA', []), true);
    assert.equal(ehContaCartao('Itaú', [nu, { name: 'Itaú', type: 'corrente' }]), false);
});

test('valor digitado com ponto de milhar', () => {
    assert.equal(p('1.234,56'), 1234.56);
    assert.equal(p('1234.56'), 1234.56);
    assert.equal(p('-15,5'), -15.5);
});
