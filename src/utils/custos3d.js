// Motor de cálculo do módulo Impressão 3D. Funções puras, testadas em custos3d.test.js.

// Aceita número, "12,5", "12.5", "1.234,56" e "4.000" (milhar)
export const num = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    let s = String(v ?? '').trim();
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
};

export const CONFIG_PADRAO = {
    tarifaKwh: 0.95,
    custoHoraMaoDeObra: 25,
    taxaFalhaPerc: 5,
    impostoPerc: 0,
    margemPerc: 40,
    final99: true, // preço sugerido sobe até terminar em ,99
    canais: [
        { id: 'loja', nome: 'Loja própria', taxaPerc: 5, taxaFixa: 0 },
        { id: 'marketplace', nome: 'Marketplace', taxaPerc: 18, taxaFixa: 3 },
    ],
};

export const PECA_VAZIA = {
    nome: '', foto: '', desenho: '', tamanho: '', categoria: '', impressoraId: '',
    horas: '', minutos: '', pecasPorMesa: 1,
    materiais: [{ insumoId: '', gramas: '' }], // total da mesa
    extras: [],                                // por peça
    preparoMin: '',                            // por mesa
    acabamentoMin: '',                         // por peça
    outrosCustos: '',                          // R$ por peça, fora do estoque
    frete: '',                                 // R$ por venda, pago pela loja
    margemPerc: '',                            // vazio = lucro desejado da configuração
    canalId: 'loja', precoVenda: '',
    atacado: [],                               // [{ qtd: 'a partir de', preco }] preço por peça
    componentes: [],                           // [{ pecaId, qtd }] outras peças salvas que formam esta
};

// Produto montado com peças já calculadas (ex.: chaveiro = 1 base + 3 letras)
export const componentesDaPeca = (peca) => (peca?.componentes || []).filter(c => c.pecaId && num(c.qtd) > 0);
const MAX_NIVEL = 4; // peça dentro de peça: evita laço sem fim

// Estoque guarda o preço do kg/litro para g/ml. Valores até R$ 1 são tratados como preço
// por grama, a mesma regra da tela Custos de Produtos.
export const custoPorUnidade = (insumo) => {
    const preco = num(insumo?.custoUnitario);
    if (insumo?.unidade === 'g' || insumo?.unidade === 'ml') return preco > 1 ? preco / 1000 : preco;
    return preco;
};

// Hora da máquina = desgaste (preço ÷ vida útil) + manutenção. Energia é calculada à parte.
export const custoHoraImpressora = (imp) => {
    const vida = num(imp?.vidaUtilHoras);
    return (vida > 0 ? num(imp?.precoCompra) / vida : 0) + num(imp?.manutencaoHora);
};

// Tempo de máquina de UMA peça, em horas
export const horasPorPeca = (peca) => (num(peca.horas) + num(peca.minutos) / 60) / Math.max(1, Math.floor(num(peca.pecasPorMesa)));

/** 1.5 vira "1h 30min". Vazio quando não há tempo. */
export function formatarTempo(horas) {
    if (!(horas > 0)) return '';
    const min = Math.max(1, Math.round(horas * 60));
    return [min >= 60 && `${Math.floor(min / 60)}h`, min % 60 > 0 && `${min % 60}min`].filter(Boolean).join(' ');
}

// Tempo, material e componentes de UMA unidade, somando as peças que a formam
function partesFisicas(peca, pecas, nivel = 0) {
    const porMesa = Math.max(1, Math.floor(num(peca.pecasPorMesa)));
    const materiais = (peca.materiais || []).map(m => ({ insumoId: m.insumoId, qtd: num(m.gramas) / porMesa }));
    const extras = (peca.extras || []).filter(x => x.insumoId).map(x => ({ insumoId: x.insumoId, qtd: num(x.qtd) }));
    let horas = horasPorPeca(peca);
    componentesDaPeca(peca).forEach(c => {
        const p = pecas.find(x => x.id === c.pecaId);
        if (!p || p.id === peca.id || nivel >= MAX_NIVEL) return;
        const q = num(c.qtd);
        const r = partesFisicas(p, pecas, nivel + 1);
        horas += r.horas * q;
        materiais.push(...r.materiais.map(m => ({ ...m, qtd: m.qtd * q })));
        extras.push(...r.extras.map(x => ({ ...x, qtd: x.qtd * q })));
    });
    return { horas, materiais, extras };
}

/** O que vai em UMA peça, para o orçamento do cliente. Só quantidades, nunca valores. */
export function composicaoPeca(peca, insumos, pecas = []) {
    const { horas, materiais, extras } = partesFisicas(peca, pecas);
    // O mesmo item em duas linhas (mesas, cores ou peças diferentes) aparece somado
    const somar = (linhas) => {
        const total = new Map();
        linhas.filter(x => x.qtd > 0).forEach(x => total.set(x.insumoId, (total.get(x.insumoId) || 0) + x.qtd));
        return [...total];
    };
    const montagem = componentesDaPeca(peca)
        .map(c => ({ q: num(c.qtd), nome: pecas.find(p => p.id === c.pecaId && p.id !== peca.id)?.nome }))
        .filter(c => c.nome)
        .map(c => (c.q === 1 ? c.nome : `${String(c.q).replace('.', ',')} x ${c.nome}`));
    const descrever = (id, qtd, padrao, unPadrao) => {
        const insumo = insumos.find(i => i.id === id);
        const un = insumo?.unidade || unPadrao;
        const n = qtd.toLocaleString('pt-BR', { maximumFractionDigits: qtd < 1 ? 2 : 1 });
        return `${insumo?.nome || padrao} (${n}${un.startsWith('un') ? '' : ` ${un}`})`;
    };
    return [
        { rotulo: 'Montagem', texto: montagem.join(', ') },
        { rotulo: 'Tempo de impressão', texto: formatarTempo(horas) },
        { rotulo: 'Material', texto: somar(materiais).map(([id, g]) => descrever(id, g, 'Filamento', 'g')).join(', ') },
        { rotulo: 'Componentes', texto: somar(extras).map(([id, q]) => descrever(id, q, 'Componente', 'un')).join(', ') },
    ].filter(x => x.texto);
}

/** Custo de UMA peça. Tempo, material e preparo são informados por mesa e divididos.
 *  Peças que formam esta (componentes) entram com o custo atual delas, parte por parte. */
export function calcularPeca(peca, { impressora, insumos = [], config = CONFIG_PADRAO, pecas = [], impressoras = [], nivel = 0 }) {
    const porMesa = Math.max(1, Math.floor(num(peca.pecasPorMesa)));
    const achar = (id) => insumos.find(i => i.id === id);
    const horas = horasPorPeca(peca);

    const usados = (peca.materiais || []).filter(m => m.insumoId || num(m.gramas) > 0);
    const material = usados.reduce((s, m) => s + custoPorUnidade(achar(m.insumoId)) * num(m.gramas), 0) / porMesa;
    const gramas = usados.reduce((s, m) => s + num(m.gramas), 0) / porMesa;
    const energia = (num(impressora?.potenciaWatts) / 1000) * horas * num(config.tarifaKwh);
    const maquina = horas * custoHoraImpressora(impressora);
    const falhas = (material + energia + maquina) * (num(config.taxaFalhaPerc) / 100);
    const minutosManuais = num(peca.preparoMin) / porMesa + num(peca.acabamentoMin);
    const maoDeObra = (minutosManuais / 60) * num(config.custoHoraMaoDeObra);
    const extrasUsados = (peca.extras || []).filter(x => x.insumoId);
    const extras = extrasUsados.reduce((s, x) => s + custoPorUnidade(achar(x.insumoId)) * num(x.qtd), 0) + num(peca.outrosCustos);

    // O que impede confiar no resultado
    const pendencias = [];
    const comps = componentesDaPeca(peca);
    // Produto só montado com outras peças não precisa de impressão própria
    if (!comps.length || horas > 0 || gramas > 0) {
        if (!impressora) pendencias.push('Escolha a impressora');
        if (horas <= 0) pendencias.push('Informe o tempo de impressão');
        if (gramas <= 0) pendencias.push('Informe o material usado');
    }
    if (usados.some(m => num(m.gramas) > 0 && !achar(m.insumoId))) pendencias.push('Escolha o material no estoque');
    if ([...usados, ...extrasUsados].some(x => achar(x.insumoId) && custoPorUnidade(achar(x.insumoId)) <= 0)) pendencias.push('Há item do estoque sem preço de custo');
    if (extrasUsados.some(x => !achar(x.insumoId))) pendencias.push('Um componente foi removido do estoque');

    const soma = { material, energia, maquina, falhas, maoDeObra, extras, horas, gramas, minutosManuais };
    comps.forEach(c => {
        const p = pecas.find(x => x.id === c.pecaId);
        if (!p) return pendencias.push('Uma peça da montagem foi excluída');
        if (p.id === peca.id || nivel >= MAX_NIVEL) return pendencias.push('Uma peça não pode fazer parte dela mesma');
        const r = calcularPeca(p, { impressora: impressoras.find(i => i.id === p.impressoraId), insumos, config, pecas, impressoras, nivel: nivel + 1 });
        if (r.pendencias.length) pendencias.push(`Complete a peça "${p.nome}" na Calculadora`);
        Object.keys(soma).forEach(k => { soma[k] += r[k] * num(c.qtd); });
    });

    return {
        ...soma,
        total: soma.material + soma.energia + soma.maquina + soma.falhas + soma.maoDeObra + soma.extras,
        pendencias: [...new Set(pendencias)],
    };
}

export const margemDaPeca = (peca, config) => {
    const propria = peca?.margemPerc;
    return num(propria === '' || propria == null ? config.margemPerc : propria);
};

// O frete pago pela loja sai de cada venda, como a taxa fixa do canal
export const canalComFrete = (canal, peca) => ({ ...canal, taxaFixa: num(canal?.taxaFixa) + num(peca?.frete) });

/** Preço que deixa a margem desejada depois da taxa do canal e do imposto. null = impossível. */
export function precoParaMargem(custo, canal, config, margemPerc = config.margemPerc) {
    const sobra = 1 - (num(canal?.taxaPerc) + num(config.impostoPerc) + num(margemPerc)) / 100;
    return sobra > 0.001 ? (custo + num(canal?.taxaFixa)) / sobra : null;
}

/** Preço sugerido em centavos, sempre para cima: nunca entrega menos que a margem pedida. */
export function precoSugerido(custo, canal, config, margemPerc) {
    const preco = precoParaMargem(custo, canal, config, margemPerc);
    if (preco === null) return null;
    const centavos = Math.ceil(preco * 100 - 1e-6);
    return (config.final99 ? Math.ceil((centavos - 99) / 100) * 100 + 99 : centavos) / 100;
}

export function resultadoVenda(preco, custo, canal, config) {
    const p = num(preco);
    const taxas = p * (num(canal?.taxaPerc) / 100) + num(canal?.taxaFixa);
    const imposto = p * (num(config.impostoPerc) / 100);
    const lucro = p - custo - taxas - imposto;
    return { taxas, imposto, lucro, margem: p > 0 ? (lucro / p) * 100 : 0 };
}

// Preço por quantidade (atacado). Só valem as faixas completas, da menor quantidade para a maior.
export const faixasDaPeca = (peca) => (peca?.atacado || [])
    .map(f => ({ qtd: Math.floor(num(f.qtd)), preco: Math.round(num(f.preco) * 100) / 100 }))
    .filter(f => f.qtd >= 2 && f.preco > 0)
    .sort((a, b) => a.qtd - b.qtd);

/** Preço de UMA peça para quem leva qtd: a maior faixa alcançada, senão o preço normal. */
export function precoNaQuantidade(peca, qtd) {
    const faixa = faixasDaPeca(peca).filter(f => qtd >= f.qtd).pop();
    return faixa ? faixa.preco : num(peca?.precoSalvo);
}

/** Sugestão: 5% a menos a partir de 5 peças, 10% a partir de 10 e 15% a partir de 30. */
export const faixasSugeridas = (preco) => [[5, 5], [10, 10], [30, 15]]
    .map(([qtd, desconto]) => ({ qtd: String(qtd), preco: (Math.floor(preco * (100 - desconto) + 1e-6) / 100).toFixed(2).replace('.', ',') }));

/** Tabela para o cliente: [{ rotulo: '5 a 9 peças', preco }]. Vazia quando não há atacado. */
export function tabelaAtacado(precoNormal, faixas) {
    const lista = [];
    faixas.forEach(f => {
        if (lista.length && lista[lista.length - 1].de === f.qtd) lista.pop(); // mesma quantidade: vale a última
        lista.push({ de: f.qtd, preco: f.preco });
    });
    if (!lista.length) return [];
    return [{ de: 1, preco: num(precoNormal) }, ...lista].map((f, i, l) => {
        const ate = i + 1 < l.length ? l[i + 1].de - 1 : null;
        const rotulo = ate === null ? `${f.de} ou mais` : ate === f.de ? `${f.de} ${f.de === 1 ? 'peça' : 'peças'}` : `${f.de} a ${ate} peças`;
        return { de: f.de, ate, rotulo, preco: f.preco };
    });
}

/** Ficha no formato da tela Custos de Produtos, para a peça aparecer em "Importar" no Catálogo. */
export function gerarFicha(id, peca, calc, { impressora, insumos, config, canal, preco }) {
    const porMesa = Math.max(1, Math.floor(num(peca.pecasPorMesa)));
    const minutos = calc.horas * 60;
    const taxaPerc = num(canal?.taxaPerc) + num(config.impostoPerc);
    const taxaFixa = num(canal?.taxaFixa);
    const venda = resultadoVenda(preco, calc.total, canal, config);
    return {
        id, origem: 'modulo3d', nome: peca.nome.trim(), categoria: peca.categoria || '',
        precoVenda: preco, precoSugerido: preco,
        // markup que reproduz este preço na tela de Custos
        markupEscolhido: calc.total > 0 ? (preco * (1 - taxaPerc / 100) - taxaFixa) / calc.total : 0,
        taxaMarketplacePerc: taxaPerc, taxaMarketplaceFixa: taxaFixa,
        peso: calc.gramas / 1000, comprimento: 0, largura: 0, altura: 0,
        tempoTotalMaquinaMinutos: minutos, tempoMaquinaHoras: Math.floor(minutos / 60), tempoMaquinaMinutos: Math.round(minutos % 60),
        potenciaWatts: num(impressora?.potenciaWatts), tarifaKwh: num(config.tarifaKwh), custoHoraMaquina: custoHoraImpressora(impressora),
        tempoManualMinutos: calc.minutosManuais, custoHoraMaoDeObra: num(config.custoHoraMaoDeObra),
        taxaFalhaPerc: num(config.taxaFalhaPerc), embalagemCusto: calc.extras,
        ingredientes: (peca.materiais || []).filter(m => m.insumoId && num(m.gramas) > 0).map((m, i) => {
            const insumo = insumos.find(x => x.id === m.insumoId);
            const qtd = num(m.gramas) / porMesa;
            return {
                id: `${id}-${i}`, nome: insumo?.nome || 'Material', unidade: insumo?.unidade || 'g', modoCalculo: insumo?.unidade || 'g',
                qtd, custoBaseInformado: num(insumo?.custoUnitario), custoTotal: custoPorUnidade(insumo) * qtd,
            };
        }),
        custoMateriais: calc.material, custoEnergia: calc.energia, custoMaquina: calc.maquina,
        custoMaoDeObra: calc.maoDeObra, custoFalha: calc.falhas, custoTotal: calc.total,
        custoVendaMarketplace: venda.taxas + venda.imposto, lucroBruto: venda.lucro, margemLucro: venda.margem,
        updatedAt: new Date().toISOString(),
    };
}
