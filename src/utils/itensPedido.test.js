import test from 'node:test';
import assert from 'node:assert/strict';
import { ilustrarItens } from './itensPedido.js';

const pecas = [
    { id: 'p1', nome: 'Gengar', foto: 'foto-gengar', desenho: 'desenho-gengar', tamanho: '8 x 10 x 9 cm' },
    { id: 'p2', nome: 'Gato Sentado', foto: '', desenho: 'desenho-gato', tamanho: '5 x 2 x 1 cm' },
];
const catalogo = [{ id: 'c1', name: 'Vaso Geométrico', imageUrl: 'img-vaso' }, { id: 'c2', name: 'Gengar', imageUrl: 'img-gengar-site' }];

test('pedido da loja usa a foto gravada ou a do catálogo', () => {
    const r = ilustrarItens({ items: [
        { id: 'c1', productId: 'c1', name: 'Vaso Geométrico (Azul)', qtd: 2, price: 10 },
        { id: 'x', name: 'Brinde', qtd: 1, price: 0, imageUrl: 'img-brinde' },
        { id: 'y', name: 'vaso geometrico (Grande)', qtd: 1, price: 5 },
    ] }, { catalogo, pecas });
    assert.deepEqual(r.map(i => [i.foto, i.desenho, i.total]), [['img-vaso', '', 20], ['img-brinde', '', 0], ['img-vaso', '', 5]]);
});

test('peça do módulo 3D traz desenho e medidas, pelo orçamento ou pelo nome', () => {
    const orcamento = { itens: [{ id: 'p2' }, { id: 'p1' }] };
    const r = ilustrarItens({ orcamentoId: 'o', items: [
        { id: 'o-0', name: 'Gato', qtd: 1, price: 12, tamanho: '5 x 2 x 1 cm' },
        { id: 'o-1', name: 'Gengar', qtd: 3, price: 23.9, tamanho: '7 x 7 x 7 cm' },
    ] }, { catalogo, pecas, orcamento });
    assert.deepEqual(r.map(i => [i.foto, i.desenho, i.tamanho]), [['', 'desenho-gato', '5 x 2 x 1 cm'], ['img-gengar-site', '', '7 x 7 x 7 cm']]);
    const novo = ilustrarItens({ itens: [{ pecaId: 'p1', nome: 'Outro nome', qtd: 1, preco: 1 }] }, { pecas });
    assert.deepEqual([novo[0].foto, novo[0].desenho, novo[0].tamanho], ['foto-gengar', 'desenho-gengar', '8 x 10 x 9 cm']);
    const semPrimeiro = ilustrarItens({ orcamentoId: 'o', items: [{ id: 'o-1', name: 'Renomeado', qtd: 1, price: 1 }, { id: 'novo', name: 'Frasco', qtd: 1, price: 1 }] }, { pecas, orcamento });
    assert.deepEqual(semPrimeiro.map(i => i.desenho), ['desenho-gengar', '']);
    const manual = ilustrarItens({ items: [{ name: 'gengar', qtd: 1, price: 1 }] }, { pecas });
    assert.equal(manual[0].desenho, 'desenho-gengar');
    assert.deepEqual(ilustrarItens({}), []);
});
