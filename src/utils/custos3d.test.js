import { Buffer } from 'node:buffer';
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { num, calcularPeca, precoParaMargem, precoSugerido, canalComFrete, margemDaPeca, horasPorPeca, formatarTempo, composicaoPeca, resultadoVenda, gerarFicha, custoPorUnidade, PECA_VAZIA } from './custos3d.js';
import { interpretarGcode, lerArquivoFatiador, lerArquivosFatiador } from './lerFatiador.js';

const perto = (a, b, t = 0.001) => assert.ok(Math.abs(a - b) < t, `${a} != ${b}`);
const impressora = { precoCompra: 4000, vidaUtilHoras: 5000, manutencaoHora: 0.2, potenciaWatts: 200 }; // R$ 1,00/h
const insumos = [{ id: 'pla', nome: 'PLA', unidade: 'g', custoUnitario: 100 }, { id: 'cx', nome: 'Caixa', unidade: 'un', custoUnitario: 1.5 }];
const config = { tarifaKwh: 1, custoHoraMaoDeObra: 30, taxaFalhaPerc: 10, impostoPerc: 6, margemPerc: 40 };
const canal = { taxaPerc: 14, taxaFixa: 4 };
const peca = { ...PECA_VAZIA, nome: 'Vaso', horas: 10, pecasPorMesa: 2, materiais: [{ insumoId: 'pla', gramas: 200 }], extras: [{ insumoId: 'cx', qtd: 1 }], preparoMin: 10, acabamentoMin: 5 };

test('números em formato brasileiro', () => {
    assert.deepEqual(['12,5', '12.5', '1.234,56', '', 'x', null].map(num), [12.5, 12.5, 1234.56, 0, 0, 0]);
});

test('custo por peça divide a mesa', () => {
    const c = calcularPeca(peca, { impressora, insumos, config });
    perto(c.material, 10); perto(c.energia, 1); perto(c.maquina, 5); perto(c.falhas, 1.6);
    perto(c.maoDeObra, 5); perto(c.extras, 1.5); perto(c.total, 24.1);
    assert.deepEqual(c.pendencias, []);
});

test('dados faltando viram pendência, não custo zero silencioso', () => {
    assert.ok(calcularPeca(PECA_VAZIA, { insumos, config }).pendencias.length >= 3);
    const removido = { ...peca, materiais: [{ insumoId: 'apagado', gramas: 50 }] };
    assert.ok(calcularPeca(removido, { impressora, insumos, config }).pendencias.includes('Escolha o material no estoque'));
});

test('preço sugerido entrega a margem pedida', () => {
    const preco = precoParaMargem(24.1, canal, config);
    perto(preco, 70.25); perto(resultadoVenda(preco, 24.1, canal, config).margem, 40);
    assert.equal(precoParaMargem(24.1, canal, config, 80), null);
});

test('exemplo conferido com outra calculadora: custo 26,44, venda 47,99, lucro 14,42', () => {
    const cfg = { tarifaKwh: 1.43, custoHoraMaoDeObra: 86, taxaFalhaPerc: 10, impostoPerc: 0, margemPerc: 30, final99: true };
    const p = { ...PECA_VAZIA, horas: 3, materiais: [{ insumoId: 'f', gramas: 50 }], acabamentoMin: 10, outrosCustos: '2,85' };
    const c = calcularPeca(p, { impressora: { precoCompra: 4000, vidaUtilHoras: 5000, potenciaWatts: 120 }, insumos: [{ id: 'f', unidade: 'g', custoUnitario: 110 }], config: cfg });
    const etsy = { taxaPerc: 9.5, taxaFixa: 2.57 };
    perto(c.total, 26.44, 0.005);
    assert.equal(precoSugerido(c.total, etsy, cfg), 47.99);
    perto(resultadoVenda(47.99, c.total, etsy, cfg).lucro, 14.42, 0.005);
});

test('preço final ,99, frete e margem da peça', () => {
    const livre = { impostoPerc: 0, margemPerc: 0 };
    const com99 = { ...livre, final99: true };
    assert.deepEqual([0.5, 10, 10.99, 11].map(v => precoSugerido(v, {}, com99)), [0.99, 10.99, 10.99, 11.99]);
    assert.deepEqual([10, 10.001].map(v => precoSugerido(v, {}, livre)), [10, 10.01]);
    assert.equal(precoSugerido(10, {}, com99, 100), null);
    assert.equal(canalComFrete({ id: 'a', taxaFixa: '4' }, { frete: '12,50' }).taxaFixa, 16.5);
    assert.equal(canalComFrete({ taxaFixa: 4 }, {}).taxaFixa, 4);
    assert.deepEqual([{}, { margemPerc: '' }, { margemPerc: 0 }, { margemPerc: 25 }].map(p => margemDaPeca(p, config)), [40, 40, 0, 25]);
});

test('tempo de impressão por peça', () => {
    const t = (horas, minutos, pecasPorMesa) => formatarTempo(horasPorPeca({ horas, minutos, pecasPorMesa }));
    assert.deepEqual([t('3', '', 1), t(1, 30, 1), t('', '45', ''), t(10, 0, 4), t(1, 59.8, 1), t('', 1, 10), t('', '', 1)],
        ['3h', '1h 30min', '45min', '2h 30min', '2h', '1min', '']);
});

test('composição do orçamento traz quantidades por peça e nenhum valor', () => {
    const p = { ...peca, materiais: [{ insumoId: 'pla', gramas: '25,5' }, { insumoId: 'apagado', gramas: 1 }, { insumoId: 'pla', gramas: '' }], outrosCustos: '9,99' };
    assert.deepEqual(composicaoPeca(p, insumos).map(x => [x.rotulo, x.texto]), [['Tempo de impressão', '5h'], ['Material', 'PLA (12,8 g), Filamento (0,5 g)'], ['Componentes', 'Caixa (1)']]);
    assert.deepEqual(composicaoPeca(PECA_VAZIA, insumos), []);
});

test('ficha bate com a conta da tela Custos de Produtos', () => {
    const calc = calcularPeca(peca, { impressora, insumos, config });
    const f = gerarFicha('x', peca, calc, { impressora, insumos, config, canal, preco: 70.25 });
    const mat = f.ingredientes.reduce((s, i) => s + i.custoTotal, 0);
    const h = f.tempoTotalMaquinaMinutos / 60, en = f.potenciaWatts / 1000 * h * f.tarifaKwh, mq = h * f.custoHoraMaquina;
    const total = mat + en + mq + f.tempoManualMinutos / 60 * f.custoHoraMaoDeObra + f.embalagemCusto + (mat + en + mq) * f.taxaFalhaPerc / 100;
    perto(total, calc.total);
    perto((total * f.markupEscolhido + f.taxaMarketplaceFixa) / (1 - f.taxaMarketplacePerc / 100), 70.25);
    perto(custoPorUnidade({ unidade: 'g', custoUnitario: 0.12 }), 0.12);
});

test('gcode de cada fatiador', () => {
    const prusa = interpretarGcode('G1 X1\n; filament used [mm] = 5000\n; filament used [g] = 12.50, 3.50\n; total filament used [g] = 16.00\n; estimated printing time (normal mode) = 1d 2h 3m 4s\n; estimated printing time (silent mode) = 2d 1h\n');
    assert.equal(prusa.segundos, 93784); assert.deepEqual(prusa.filamentos, [12.5, 3.5]);
    const bambu = interpretarGcode('; HEADER_BLOCK_START\n; model printing time: 1h 0m 0s; total estimated time: 1h 7m 30s\n; total filament weight [g] : 20.5,4.5\n');
    assert.equal(bambu.segundos, 4050); assert.deepEqual(bambu.filamentos, [20.5, 4.5]);
    const cura = interpretarGcode(';FLAVOR:Marlin\n;TIME:6666\n;Filament used: 10m\n');
    assert.equal(cura.segundos, 6666); assert.equal(cura.estimado, true); perto(cura.filamentos[0], 29.83, 0.01);
});

// Zip mínimo com um arquivo comprimido, como o .gcode.3mf
function zip(nome, conteudo) {
    const n = Buffer.from(nome), d = deflateRawSync(Buffer.from(conteudo));
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28);
    const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(30 + n.length + d.length, 16);
    return Buffer.concat([l, n, d, c, n, e]);
}

test('.gcode.3mf soma as mesas; projeto sem fatiar é recusado', async () => {
    const mesa = (s, g) => `<plate><metadata key="prediction" value="${s}"/><metadata key="weight" value="${g}"/><filament id="1" type="PLA" used_m="1" used_g="${g}"/></plate>`;
    const r = await lerArquivoFatiador(new File([zip('Metadata/slice_info.config', `<config>${mesa(3600, 30)}${mesa(1800, 12.5)}</config>`)], 'Vaso_Grande.gcode.3mf'));
    assert.deepEqual([r.horas, r.minutos, r.filamentos, r.mesas, r.nome], [1, 30, [42.5], 2, 'Vaso Grande']);
    await assert.rejects(lerArquivoFatiador(new File([zip('3D/3dmodel.model', '<x/>')], 'a.3mf')), /sem o fatiamento/);
    await assert.rejects(lerArquivoFatiador(new File(['x'], 'a.ctb')), /não suportado/);
});

test('várias mesas em arquivos separados: soma o tempo e junta filamentos iguais', async () => {
    const g = (ids, pesos, min) => new File([`; filament: ${ids}\n; filament used [g] = ${pesos}\n; estimated printing time (normal mode) = ${min}m 0s\n; filament_colour = #C0A080;#503010;#ffffff\n; filament_type = PLA;PLA;PETG\n`], 'mesa.gcode');
    const r = await lerArquivosFatiador([g('1', '200.00', 50), g('2', '0.00, 30.00, 0.00', 40), g('3,1', '10.00, 5.00', 30)]);
    assert.deepEqual([r.horas, r.minutos, r.mesas, r.semTempo], [2, 0, 3, false]);
    assert.deepEqual(r.materiais, [{ cor: '#C0A080', tipo: 'PLA', gramas: 210 }, { cor: '#503010', tipo: 'PLA', gramas: 30 }, { cor: '#FFFFFF', tipo: 'PETG', gramas: 5 }]);
    await assert.rejects(lerArquivosFatiador([g('1', '1', 1), new File(['x'], 'b.gcode')]), /^Error: b.gcode: Não achei/);
});

test('num entende milhar e decimal brasileiros', () => {
    assert.deepEqual(['4.000', '1.234,56', '12.5', '0.950', '0,30', ''].map(num), [4000, 1234.56, 12.5, 0.95, 0.3, 0]);
});

test('preço de atacado pela quantidade', async () => {
    const { precoNaQuantidade, faixasDaPeca, faixasSugeridas, tabelaAtacado } = await import('./custos3d.js');
    const p = { precoSalvo: 3.99, atacado: [{ qtd: '30', preco: '3,39' }, { qtd: '5', preco: '3,79' }, { qtd: '', preco: '1' }, { qtd: '10', preco: '3,59' }] };
    assert.deepEqual([1, 4, 5, 9, 10, 29, 30, 500].map(q => precoNaQuantidade(p, q)), [3.99, 3.99, 3.79, 3.79, 3.59, 3.59, 3.39, 3.39]);
    assert.equal(faixasDaPeca(p).length, 3);
    assert.equal(precoNaQuantidade({ precoSalvo: 10 }, 50), 10);
    assert.deepEqual(faixasSugeridas(3.99), [{ qtd: '5', preco: '3,79' }, { qtd: '10', preco: '3,59' }, { qtd: '30', preco: '3,39' }]);
    assert.deepEqual(faixasSugeridas(10).map(f => f.preco), ['9,50', '9,00', '8,50']);
    assert.deepEqual(tabelaAtacado(3.99, faixasDaPeca(p)).map(f => [f.rotulo, f.preco]), [['1 a 4 peças', 3.99], ['5 a 9 peças', 3.79], ['10 a 29 peças', 3.59], ['30 ou mais', 3.39]]);
    assert.deepEqual(tabelaAtacado(5, faixasDaPeca({ atacado: [{ qtd: 2, preco: 4 }] })).map(f => f.rotulo), ['1 peça', '2 ou mais']);
    assert.deepEqual(tabelaAtacado(5, []), []);
});

test('produto montado com outras peças soma o custo delas', () => {
    const imps = [{ id: 'i1', ...impressora }];
    const base = { ...PECA_VAZIA, id: 'base', nome: 'Click 3', impressoraId: 'i1', horas: 1, materiais: [{ insumoId: 'pla', gramas: 10 }], extras: [{ insumoId: 'cx', qtd: 1 }] };
    const letra = { ...PECA_VAZIA, id: 'letra', nome: 'Letra', impressoraId: 'i1', horas: 2, pecasPorMesa: 20, materiais: [{ insumoId: 'pla', gramas: 40 }] };
    const pecas = [base, letra];
    const op = { insumos, config, pecas, impressoras: imps };
    const cb = calcularPeca(base, { ...op, impressora: imps[0] });
    const cl = calcularPeca(letra, { ...op, impressora: imps[0] });
    const kit = { ...PECA_VAZIA, id: 'kit', nome: 'Chaveiro 3', componentes: [{ pecaId: 'base', qtd: '1' }, { pecaId: 'letra', qtd: '3' }, { pecaId: '', qtd: '2' }] };
    const ck = calcularPeca(kit, op);
    assert.deepEqual(ck.pendencias, []);
    perto(ck.total, cb.total + 3 * cl.total);
    perto(ck.material, cb.material + 3 * cl.material);
    perto(ck.horas, 1 + 3 * 0.1);
    perto(ck.gramas, 10 + 3 * 2);
    // acabamento do próprio kit entra junto
    perto(calcularPeca({ ...kit, acabamentoMin: 2 }, op).total, ck.total + 1);
    // custo da letra muda, o kit acompanha
    const caro = calcularPeca(kit, { ...op, insumos: insumos.map(i => (i.id === 'pla' ? { ...i, custoUnitario: 200 } : i)) });
    assert.ok(caro.total > ck.total);
    assert.deepEqual(composicaoPeca(kit, insumos, pecas), [
        { rotulo: 'Montagem', texto: 'Click 3, 3 x Letra' },
        { rotulo: 'Tempo de impressão', texto: '1h 18min' },
        { rotulo: 'Material', texto: 'PLA (16 g)' },
        { rotulo: 'Componentes', texto: 'Caixa (1)' },
    ]);
    assert.deepEqual(calcularPeca({ ...kit, componentes: [{ pecaId: 'sumiu', qtd: 1 }] }, op).pendencias, ['Uma peça da montagem foi excluída']);
    assert.deepEqual(calcularPeca({ ...kit, componentes: [{ pecaId: 'kit', qtd: 1 }] }, { ...op, pecas: [...pecas, kit] }).pendencias, ['Uma peça não pode fazer parte dela mesma']);
    // laço A -> B -> A termina
    const a = { ...PECA_VAZIA, id: 'a', nome: 'A', componentes: [{ pecaId: 'b', qtd: 1 }] }, b = { ...PECA_VAZIA, id: 'b', nome: 'B', componentes: [{ pecaId: 'a', qtd: 1 }] };
    assert.ok(calcularPeca(a, { ...op, pecas: [a, b] }).pendencias.length > 0);
    assert.ok(composicaoPeca(a, insumos, [a, b]).length > 0);
    // sem montagem, continua pedindo impressora
    assert.ok(calcularPeca({ ...PECA_VAZIA }, op).pendencias.includes('Escolha a impressora'));
});
