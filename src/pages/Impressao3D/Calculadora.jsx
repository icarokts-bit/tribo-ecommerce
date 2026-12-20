import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { num, calcularPeca, precoSugerido, canalComFrete, margemDaPeca, resultadoVenda, faixasSugeridas, PECA_VAZIA } from '../../utils/custos3d';
import { lerArquivosFatiador } from '../../utils/lerFatiador';
import { lerPecas, desenharPeca, tamanhoPeca } from '../../utils/desenhoPeca';
import { reduzirFoto } from '../../utils/foto';
import { Campo, Numero, Bloco, Foto, inputCls, btnPrimario, btnSecundario } from './ui';

const PARTES = [
    ['material', 'Material', '#0f766e'],
    ['maquina', 'Desgaste da máquina', '#2563eb'],
    ['energia', 'Energia', '#d97706'],
    ['maoDeObra', 'Mão de obra', '#7c3aed'],
    ['extras', 'Embalagem e componentes', '#64748b'],
    ['falhas', 'Perdas com falhas', '#dc2626'],
];

const gramasTexto = (g) => String(Number(g.toFixed(2))).replace('.', ',');

export default function Calculadora({ peca, pecas = [], impressoras, insumos, config, categorias = [], onSalvar }) {
    const [form, setForm] = useState(() => ({
        ...PECA_VAZIA,
        impressoraId: impressoras.length === 1 ? impressoras[0].id : '',
        canalId: config.canais[0]?.id || '',
        ...peca,
    }));
    const [aviso, setAviso] = useState(null);
    const [salvando, setSalvando] = useState(false);
    const [erroFoto, setErroFoto] = useState('');
    const [modelos, setModelos] = useState(null); // peças lidas do arquivo, para escolher e girar o desenho
    const [vista, setVista] = useState({ peca: 0, giro: 0 });
    const [desenhando, setDesenhando] = useState(false);
    const [avisoDesenho, setAvisoDesenho] = useState('');
    const leitura = useRef(0);
    const esperaGiro = useRef(0);

    const set = (campo) => (valor) => setForm(f => ({ ...f, [campo]: valor }));
    const setLinha = (lista, i, dados) => setForm(f => ({ ...f, [lista]: f[lista].map((x, n) => (n === i ? { ...x, ...dados } : x)) }));
    const addLinha = (lista, nova) => setForm(f => ({ ...f, [lista]: [...f[lista], nova] }));
    const delLinha = (lista, i) => setForm(f => ({ ...f, [lista]: f[lista].filter((_, n) => n !== i) }));

    const impressora = impressoras.find(i => i.id === form.impressoraId);
    const materiaisEstoque = insumos.filter(i => i.unidade === 'g' || i.unidade === 'ml');
    const outrosEstoque = insumos.filter(i => i.unidade !== 'g' && i.unidade !== 'ml');

    const calc = calcularPeca(form, { impressora, insumos, config, pecas, impressoras });
    const componentes = form.componentes || [];
    const outrasPecas = pecas.filter(p => p.id !== form.id).sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const custoDe = (p) => calcularPeca(p, { impressora: impressoras.find(i => i.id === p.impressoraId), insumos, config, pecas, impressoras });
    const pronto = calc.pendencias.length === 0;
    const canal = config.canais.find(c => c.id === form.canalId) || config.canais[0];
    const margem = margemDaPeca(form, config);
    const sugerir = (c) => precoSugerido(calc.total, canalComFrete(c, form), config, margem);
    const sugerido = sugerir(canal);
    const preco = num(form.precoVenda) || sugerido || 0;
    const venda = resultadoVenda(preco, calc.total, canalComFrete(canal, form), config);
    const atacado = form.atacado || [];
    const qtdsRepetidas = atacado.map(f => Math.floor(num(f.qtd))).filter((q, i, l) => q >= 2 && l.indexOf(q) !== i);

    const mostrarDesenho = (lista, nova) => {
        const p = lista[nova.peca];
        const desenho = desenharPeca(p, nova.giro);
        setVista(nova);
        setForm(f => ({ ...f, desenho, tamanho: tamanhoPeca(p, nova.giro) }));
    };

    // Redesenhar leva uma fração de segundo: espera a pessoa parar de arrastar
    const girar = (giro) => {
        const nova = { ...vista, giro };
        setVista(nova);
        setDesenhando(true);
        clearTimeout(esperaGiro.current);
        esperaGiro.current = setTimeout(() => { mostrarDesenho(modelos, nova); setDesenhando(false); }, 150);
    };

    const lerDesenho = async (files) => {
        clearTimeout(esperaGiro.current);
        const vez = ++leitura.current;
        setModelos(null);
        setAvisoDesenho('');
        setDesenhando(true);
        setForm(f => ({ ...f, desenho: '', tamanho: '' }));
        try {
            const lista = await lerPecas(files);
            if (vez !== leitura.current) return; // outro arquivo foi escolhido
            if (!lista.length) throw new Error('sem movimentos reconhecidos');
            mostrarDesenho(lista, { peca: 0, giro: 0 });
            setModelos(lista);
        } catch (err) {
            if (vez !== leitura.current) return;
            console.error(err);
            setAvisoDesenho('Não foi possível desenhar a peça com este arquivo. O cálculo do custo não muda.');
        } finally {
            if (vez === leitura.current) setDesenhando(false);
        }
    };

    const removerDesenho = () => { clearTimeout(esperaGiro.current); setDesenhando(false); setModelos(null); setAvisoDesenho(''); setForm(f => ({ ...f, desenho: '', tamanho: '' })); };

    const lerArquivo = async (e) => {
        const files = [...e.target.files];
        e.target.value = '';
        if (!files.length) return;
        try {
            const r = await lerArquivosFatiador(files);
            setForm(f => ({
                ...f,
                nome: f.nome || r.nome,
                // Só troca o que o arquivo trouxe
                ...(r.horas || r.minutos ? { horas: r.horas, minutos: r.minutos } : {}),
                ...(r.materiais.length ? {
                    // Mantém o material já escolhido para a mesma cor; sem cor no arquivo, vale a posição
                    materiais: r.materiais.map(({ cor, gramas }, i) => ({
                        insumoId: (f.materiais.find(m => cor && m.cor === cor) || (f.materiais[i]?.cor && cor ? null : f.materiais[i]))?.insumoId || '',
                        gramas: gramasTexto(gramas), cor,
                    })),
                } : {}),
            }));
            const partes = [files.length > 1 ? `${files.length} arquivos lidos.` : `${files[0].name} lido.`];
            if (r.mesas > 1) partes.push(`Tempo e material são a soma de ${r.mesas} mesas.`);
            if (r.estimado) partes.push('O Cura só informa metros: o peso foi estimado para PLA de 1,75 mm. Ajuste se usar outro material.');
            if (r.semTempo) partes.push(files.length > 1 ? 'Há arquivo sem o tempo: complete abaixo.' : 'O arquivo não traz o tempo: preencha abaixo.');
            if (r.semPeso) partes.push(files.length > 1 ? 'Há arquivo sem o peso: complete abaixo.' : 'O arquivo não traz o peso: preencha abaixo.');
            partes.push(r.mesas > 1 ? 'Se as mesas juntas formam 1 produto, deixe 1 em "Peças na mesa".' : 'Confira quantas peças saem nessa impressão.');
            setAviso({ texto: partes.join(' ') });
            lerDesenho(files);
        } catch (err) {
            setAviso({ erro: true, texto: err.message });
        }
    };

    const escolherFoto = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        setErroFoto('');
        try { set('foto')(await reduzirFoto(file)); } catch (err) { setErroFoto(err.message); }
    };

    const salvar = async (e) => {
        e.preventDefault();
        const destino = e.nativeEvent.submitter?.value || 'pecas';
        setSalvando(true);
        setAviso(null);
        try {
            await onSalvar(form, { calc, canal, preco, impressora, destino });
        } catch (err) {
            setAviso({ erro: true, texto: err.message });
            setSalvando(false);
        }
    };

    if (!impressoras.length || !materiaisEstoque.length) {
        return (
            <Bloco titulo="Faltam dados para calcular">
                <p className="text-sm text-slate-600">A calculadora usa a sua impressora e o preço dos seus filamentos.</p>
                <div className="flex flex-wrap gap-3">
                    {!impressoras.length && <Link to="/admin/impressao-3d/impressoras" className={btnPrimario}>Cadastrar impressora</Link>}
                    {!materiaisEstoque.length && <Link to="/admin/estoque" className={btnPrimario}>Cadastrar filamento no Estoque</Link>}
                </div>
            </Bloco>
        );
    }

    const linkAdicionar = 'text-xs font-black text-teal-700 cursor-pointer shrink-0';
    const avisoEl = aviso && (
        <p role="status" className={`text-xs font-bold p-3 rounded-xl ${aviso.erro ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-700'}`}>{aviso.texto}</p>
    );

    return (
        <form onSubmit={salvar} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 space-y-5 min-w-0">
                <Bloco titulo="Impressão">
                    <label className="flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-teal-300 bg-teal-50 hover:border-teal-600 focus-within:border-teal-700 cursor-pointer">
                        <Icon name="file-plus" size={22} className="text-teal-700 shrink-0" />
                        <span>
                            <span className="block text-sm font-black text-teal-900">Preencher com o arquivo do fatiador</span>
                            <span className="block text-xs text-teal-800">.gcode ou .gcode.3mf do Bambu Studio, OrcaSlicer, ElegooSlicer, PrusaSlicer ou Cura. Produto em várias placas: selecione todos os arquivos juntos.</span>
                        </span>
                        <input type="file" accept=".gcode,.gco,.g,.3mf" multiple onChange={lerArquivo} className="sr-only" />
                    </label>
                    {avisoEl}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Campo label="Nome da peça"><input required value={form.nome} onChange={e => set('nome')(e.target.value)} className={inputCls} /></Campo>
                        <Campo label="Categoria do site">
                            <select value={form.categoria} onChange={e => set('categoria')(e.target.value)} className={inputCls}>
                                <option value="">Sem categoria</option>
                                {categorias.map(c => <option key={c.id || c.name} value={c.name}>{c.name}</option>)}
                            </select>
                        </Campo>
                    </div>
                    <div className="flex items-center gap-4">
                        <Foto src={form.foto} className="w-20 h-20" />
                        <div className="space-y-1">
                            <label className="inline-block text-sm font-black text-teal-700 cursor-pointer rounded focus-within:outline-2 focus-within:outline-teal-700">
                                {form.foto ? 'Trocar foto' : 'Adicionar foto da peça'}
                                <input type="file" accept="image/*" onChange={escolherFoto} className="sr-only" />
                            </label>
                            {form.foto && <button type="button" onClick={() => set('foto')('')} className="ml-4 text-sm font-bold text-slate-500 hover:text-red-600 cursor-pointer">Remover</button>}
                            <p className="text-xs text-slate-500">Aparece na lista de peças e no orçamento.</p>
                            {erroFoto && <p role="alert" className="text-xs font-bold text-red-700">{erroFoto}</p>}
                        </div>
                    </div>
                    {(form.desenho || desenhando || avisoDesenho) && (
                        <div className="flex flex-wrap items-center gap-4">
                            {form.desenho && <img src={form.desenho} alt={`Desenho da peça com as medidas: ${form.tamanho}`} className="w-52 rounded-xl border border-slate-200" />}
                            <div className="flex-1 min-w-48 space-y-2">
                                {desenhando && !form.desenho && <p role="status" className="text-sm font-bold text-slate-600">Desenhando a peça...</p>}
                                {form.desenho && (
                                    <>
                                        <p className="text-sm font-black text-slate-900">{form.tamanho}</p>
                                        {modelos?.length > 1 && (
                                            <Campo label="Peça do desenho">
                                                <select value={vista.peca} onChange={e => { clearTimeout(esperaGiro.current); setDesenhando(false); mostrarDesenho(modelos, { peca: Number(e.target.value), giro: 0 }); }} className={inputCls}>
                                                    {modelos.map((m, i) => <option key={i} value={i}>{m.mesa ? `Tudo que está na mesa ${m.mesa}` : `Peça ${i + 1}`}: {tamanhoPeca(m)}</option>)}
                                                </select>
                                            </Campo>
                                        )}
                                        {modelos && (
                                            <Campo label="Girar a peça" dica="Arraste até ficar de frente. Largura e profundidade acompanham o giro.">
                                                <input type="range" min="0" max="355" step="5" value={vista.giro} onChange={e => girar(Number(e.target.value))} className="w-full accent-teal-700 cursor-pointer" />
                                            </Campo>
                                        )}
                                        <p className="text-xs text-slate-500">Aparece no orçamento para o cliente saber o tamanho.{!modelos && ' Para girar, suba o arquivo de novo.'}</p>
                                        <button type="button" onClick={removerDesenho} className="text-sm font-bold text-slate-500 hover:text-red-600 cursor-pointer">Remover desenho</button>
                                    </>
                                )}
                                {avisoDesenho && <p role="status" className="text-xs font-bold text-amber-800">{avisoDesenho}</p>}
                            </div>
                        </div>
                    )}
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
                        <Campo label="Impressora" className="col-span-3 sm:col-span-2">
                            <select value={form.impressoraId} onChange={e => set('impressoraId')(e.target.value)} className={inputCls}>
                                <option value="">Escolha...</option>
                                {impressoras.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                            </select>
                        </Campo>
                        <Campo label="Horas"><Numero value={form.horas} onChange={set('horas')} /></Campo>
                        <Campo label="Minutos"><Numero value={form.minutos} onChange={set('minutos')} /></Campo>
                        <Campo label="Peças na mesa"><Numero value={form.pecasPorMesa} onChange={set('pecasPorMesa')} /></Campo>
                    </div>
                    <p className="text-xs text-slate-500">{componentes.some(c => c.pecaId)
                        ? 'Produto montado: deixe tempo e material vazios se ele só junta as peças abaixo.'
                        : 'Informe tempo e material da impressão inteira. O custo é dividido pelas peças na mesa.'}</p>
                </Bloco>

                {outrasPecas.length > 0 && (
                    <Bloco titulo="Montagem com outras peças" acao={componentes.length > 0 && <button type="button" onClick={() => addLinha('componentes', { pecaId: '', qtd: '1' })} className={linkAdicionar}>+ Outra peça</button>}>
                        {!componentes.length ? (
                            <div className="flex flex-wrap items-center gap-3">
                                <p className="flex-1 min-w-48 text-xs text-slate-600">Para produto feito com peças já calculadas, como um chaveiro com 1 base e 3 letras. O custo delas entra aqui e acompanha qualquer mudança.</p>
                                <button type="button" onClick={() => addLinha('componentes', { pecaId: '', qtd: '1' })} className={btnSecundario}>Usar outras peças</button>
                            </div>
                        ) : componentes.map((c, i) => {
                            const p = pecas.find(x => x.id === c.pecaId);
                            const custo = p && custoDe(p);
                            return (
                                <div key={i} className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <select aria-label={`Peça ${i + 1} da montagem`} value={c.pecaId} onChange={e => setLinha('componentes', i, { pecaId: e.target.value })} className={`${inputCls} min-w-0`}>
                                            <option value="">Escolha a peça...</option>
                                            {c.pecaId && !p && <option value={c.pecaId}>Peça excluída</option>}
                                            {outrasPecas.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
                                        </select>
                                        <div className="w-20 shrink-0"><Numero aria-label={`Quantidade da peça ${i + 1}`} value={c.qtd} onChange={v => setLinha('componentes', i, { qtd: v })} /></div>
                                        <button type="button" aria-label={`Tirar a peça ${i + 1} da montagem`} onClick={() => delLinha('componentes', i)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                                    </div>
                                    {custo && (custo.pendencias.length
                                        ? <p className="text-xs font-bold text-amber-800">Essa peça está incompleta: {custo.pendencias.join('. ')}.</p>
                                        : <p className="text-xs text-slate-500 tabular-nums">{formatMoney(custo.total)} cada{num(c.qtd) > 1 && `, ${formatMoney(custo.total * num(c.qtd))} no total`}</p>)}
                                </div>
                            );
                        })}
                    </Bloco>
                )}

                <Bloco titulo="Material da impressão inteira" acao={<button type="button" onClick={() => addLinha('materiais', { insumoId: '', gramas: '' })} className={linkAdicionar}>+ Outra cor ou material</button>}>
                    {form.materiais.map((m, i) => (
                        <div key={i} className="flex items-center gap-2">
                            {m.cor && <span title="Cor no fatiador" className="w-5 h-5 shrink-0 rounded-full border border-slate-300" style={{ backgroundColor: m.cor }} />}
                            <select aria-label="Material" value={m.insumoId} onChange={e => setLinha('materiais', i, { insumoId: e.target.value })} className={`${inputCls} min-w-0`}>
                                <option value="">Escolha o material...</option>
                                {materiaisEstoque.map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}
                            </select>
                            <div className="w-24 shrink-0"><Numero aria-label="Quantidade usada" placeholder="0" value={m.gramas} onChange={v => setLinha('materiais', i, { gramas: v })} /></div>
                            <span className="text-xs font-bold text-slate-500 w-5">{insumos.find(x => x.id === m.insumoId)?.unidade || 'g'}</span>
                            {form.materiais.length > 1 && <button type="button" aria-label="Remover material" onClick={() => delLinha('materiais', i)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>}
                        </div>
                    ))}
                </Bloco>

                <Bloco titulo="Trabalho manual">
                    <div className="grid grid-cols-2 gap-3">
                        <Campo label="Preparo da mesa (min)" dica="Fatiar, trocar filamento, limpar. Dividido pelas peças."><Numero value={form.preparoMin} onChange={set('preparoMin')} /></Campo>
                        <Campo label="Acabamento por peça (min)" dica="Tirar suporte, lixar, pintar, montar."><Numero value={form.acabamentoMin} onChange={set('acabamentoMin')} /></Campo>
                    </div>
                </Bloco>

                <Bloco titulo="Embalagem e componentes por peça" acao={outrosEstoque.length > 0 && <button type="button" onClick={() => addLinha('extras', { insumoId: '', qtd: '1' })} className={linkAdicionar}>+ Adicionar</button>}>
                    {!form.extras.length && <p className="text-xs text-slate-500">{outrosEstoque.length ? 'Caixa, ímã, argola, tag NFC, parafuso.' : 'Para incluir caixas, ímãs ou argolas, cadastre-os no Estoque por unidade.'}</p>}
                    {form.extras.map((x, i) => (
                        <div key={i} className="flex items-center gap-2">
                            <select aria-label="Componente" value={x.insumoId} onChange={e => setLinha('extras', i, { insumoId: e.target.value })} className={`${inputCls} min-w-0`}>
                                <option value="">Escolha o item...</option>
                                {outrosEstoque.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
                            </select>
                            <div className="w-20 shrink-0"><Numero aria-label="Quantidade por peça" value={x.qtd} onChange={v => setLinha('extras', i, { qtd: v })} /></div>
                            <button type="button" aria-label="Remover componente" onClick={() => delLinha('extras', i)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                        </div>
                    ))}
                    <div className="grid grid-cols-2 gap-3">
                        <Campo label="Outros custos por peça (R$)" dica="O que não está no Estoque."><Numero value={form.outrosCustos} onChange={set('outrosCustos')} /></Campo>
                        <Campo label="Frete pago por você (R$)" dica="Por venda. Vazio se o cliente paga."><Numero value={form.frete} onChange={set('frete')} /></Campo>
                    </div>
                </Bloco>
            </div>

            <div className="xl:col-span-5 space-y-5 min-w-0">
                <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div>
                        <span className="text-xs font-bold text-slate-600">Custo por peça</span>
                        <strong className="block text-3xl font-black text-slate-900 tabular-nums">{pronto ? formatMoney(calc.total) : 'R$ --'}</strong>
                    </div>
                    {!pronto ? (
                        <ul className="text-xs font-bold text-amber-800 bg-amber-50 rounded-xl p-3 space-y-1">{calc.pendencias.map(x => <li key={x}>{x}</li>)}</ul>
                    ) : (
                        <>
                            <div className="flex h-3 rounded-full overflow-hidden gap-0.5" aria-hidden="true">
                                {PARTES.map(([k, , cor]) => calc[k] > 0 && <div key={k} style={{ flexGrow: calc[k], flexBasis: 0, backgroundColor: cor }} />)}
                            </div>
                            <dl className="space-y-1.5 text-sm">
                                {PARTES.map(([k, rotulo, cor]) => (
                                    <div key={k} className="flex items-center gap-2">
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cor }} />
                                        <dt className="flex-1 text-slate-600">{rotulo}</dt>
                                        <dd className="font-bold text-slate-900 tabular-nums">{formatMoney(calc[k])}</dd>
                                    </div>
                                ))}
                            </dl>
                        </>
                    )}
                </section>

                {pronto && (
                    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                        <label className="block">
                            <span className="flex items-baseline justify-between text-sm font-black text-slate-900">
                                Lucro que você quer <span className="text-lg tabular-nums">{String(margem).replace('.', ',')}%</span>
                            </span>
                            <input type="range" min="0" max={Math.max(80, margem)} value={margem} className="w-full mt-2 accent-teal-700 cursor-pointer"
                                onChange={e => setForm(f => ({ ...f, margemPerc: Number(e.target.value), precoVenda: '' }))} />
                        </label>
                        <div className="space-y-2">
                            {config.canais.map(c => {
                                const sug = sugerir(c);
                                const ativo = c.id === canal?.id;
                                return (
                                    <button key={c.id} type="button" aria-pressed={ativo} onClick={() => setForm(f => ({ ...f, canalId: c.id, precoVenda: '' }))}
                                        className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left cursor-pointer ${ativo ? 'border-teal-700 bg-teal-50' : 'border-slate-200 hover:border-slate-400'}`}>
                                        <span>
                                            <span className="block text-sm font-bold text-slate-900">{c.nome}</span>
                                            <span className="block text-xs text-slate-500">Taxa de {String(num(c.taxaPerc)).replace('.', ',')}%{num(c.taxaFixa) > 0 && ` + ${formatMoney(num(c.taxaFixa))}`}</span>
                                        </span>
                                        <strong className="text-lg font-black text-slate-900 tabular-nums">{sug ? formatMoney(sug) : 'Impossível'}</strong>
                                    </button>
                                );
                            })}
                        </div>
                        {!sugerido && <p className="text-xs font-bold text-amber-800">Lucro, taxa e imposto somam 100% ou mais do preço. Reduza o lucro.</p>}
                        <Campo label={`Preço que vou cobrar (${canal?.nome})`} dica="Deixe vazio para usar o preço sugerido.">
                            <Numero value={form.precoVenda} onChange={set('precoVenda')} placeholder={preco ? preco.toFixed(2).replace('.', ',') : ''} />
                        </Campo>
                        {preco > 0 && (
                            <div className={`flex items-baseline justify-between rounded-xl p-3 ${venda.lucro > 0 ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-800'}`}>
                                <span className="text-sm font-bold">{venda.lucro > 0 ? 'Lucro por peça' : 'Prejuízo por peça'}</span>
                                <span className="font-black tabular-nums">{formatMoney(Math.abs(venda.lucro))} ({venda.margem.toFixed(1).replace('.', ',')}%)</span>
                            </div>
                        )}
                    </section>
                )}

                {pronto && preco > 0 && (
                    <Bloco titulo="Preço no atacado" acao={atacado.length > 0 && <button type="button" onClick={() => addLinha('atacado', { qtd: '', preco: '' })} className={linkAdicionar}>+ Outra faixa</button>}>
                        {!atacado.length ? (
                            <>
                                <p className="text-xs text-slate-600">Preço menor para quem leva mais peças. No orçamento, o valor muda sozinho conforme a quantidade.</p>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" onClick={() => set('atacado')(faixasSugeridas(preco))} className={btnSecundario}>Sugerir 5, 10 e 30 peças</button>
                                    <button type="button" onClick={() => addLinha('atacado', { qtd: '', preco: '' })} className={btnSecundario}>Criar faixa</button>
                                </div>
                            </>
                        ) : (
                            <>
                                <div className="space-y-3">
                                    {atacado.map((f, i) => {
                                        const valor = num(f.preco);
                                        const r = resultadoVenda(valor, calc.total, canalComFrete(canal, form), config);
                                        const desconto = preco > 0 ? (1 - valor / preco) * 100 : 0;
                                        return (
                                            <div key={i} className="space-y-1">
                                                <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                                                    <span className="shrink-0">A partir de</span>
                                                    <div className="w-16 shrink-0"><Numero aria-label={`Faixa ${i + 1}: a partir de quantas peças`} inputMode="numeric" value={f.qtd} onChange={v => setLinha('atacado', i, { qtd: v })} /></div>
                                                    <span className="shrink-0">peças, R$</span>
                                                    <div className="flex-1 min-w-16"><Numero aria-label={`Faixa ${i + 1}: preço por peça`} value={f.preco} onChange={v => setLinha('atacado', i, { preco: v })} /></div>
                                                    <button type="button" aria-label={`Remover faixa ${i + 1}`} onClick={() => delLinha('atacado', i)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                                                </div>
                                                {valor > 0 && (
                                                    <p className={`text-xs font-bold tabular-nums ${r.lucro > 0 ? 'text-slate-500' : 'text-red-700'}`}>
                                                        {desconto >= 0.05 ? `${desconto.toFixed(1).replace('.', ',')}% a menos` : desconto <= -0.05 ? 'Mais caro que o preço normal' : 'Igual ao preço normal'}
                                                        {' · '}{r.lucro > 0 ? 'lucro' : 'prejuízo'} de {formatMoney(Math.abs(r.lucro))} por peça ({r.margem.toFixed(1).replace('.', ',')}%)
                                                    </p>
                                                )}
                                                {f.qtd !== '' && Math.floor(num(f.qtd)) < 2 && <p className="text-xs font-bold text-amber-800">A faixa começa em 2 peças ou mais.</p>}
                                            </div>
                                        );
                                    })}
                                </div>
                                {qtdsRepetidas.length > 0 && <p className="text-xs font-bold text-amber-800">Há duas faixas a partir de {qtdsRepetidas[0]} peças. Deixe só uma.</p>}
                                <p className="text-xs text-slate-500">Até a primeira faixa vale o preço normal ({formatMoney(preco)}).</p>
                            </>
                        )}
                    </Bloco>
                )}

                {aviso?.erro && avisoEl}
                <div className="flex gap-3">
                    <button type="submit" disabled={!pronto || !preco || salvando || desenhando} className={`${btnPrimario} flex-1`}>{salvando ? 'Salvando...' : 'Salvar peça'}</button>
                    <button type="submit" value="orcamento" disabled={!pronto || !preco || salvando || desenhando} className={`${btnSecundario} disabled:opacity-50 disabled:cursor-not-allowed`}>Salvar e fazer orçamento</button>
                </div>
            </div>
        </form>
    );
}
