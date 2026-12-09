import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { num, composicaoPeca } from '../../utils/custos3d';
import { dataBr, dataLocal, numeroOrcamento, validoAte } from '../../utils/orcamento';
import Folha from './FolhaOrcamento';
import { Campo, Numero, Bloco, Foto, inputCls, btnPrimario, btnSecundario } from './ui';

const precoTexto = (v) => num(v).toFixed(2).replace('.', ',');
const novoItem = (p) => ({ id: p.id, qtd: '1', preco: precoTexto(p.precoSalvo) });
// "salvo" mantém no orçamento a peça que foi excluída depois
const itemSalvo = (i) => ({ id: i.id, qtd: String(i.qtd), preco: precoTexto(i.preco), salvo: i });

const btnQtd = 'w-9 h-9 shrink-0 rounded-lg border border-slate-300 font-black text-slate-700 hover:bg-slate-50 disabled:text-slate-300 cursor-pointer disabled:cursor-default';

// Com "editar", regrava o mesmo número com data de hoje e nova validade
export default function Orcamento({ pecas, insumos, loja, pecaInicial, editar, onSalvar }) {
    const [itens, setItens] = useState(() => (editar ? editar.itens.map(itemSalvo) : pecas.filter(p => p.id === pecaInicial).map(novoItem)));
    const [busca, setBusca] = useState('');
    const [cliente, setCliente] = useState(editar?.cliente || '');
    const [dias, setDias] = useState(editar ? editar.dias : '7');
    const [detalhar, setDetalhar] = useState(editar ? editar.detalhar : true);
    const [medidas, setMedidas] = useState(editar?.medidas ?? true);
    const [observacoes, setObservacoes] = useState(editar?.observacoes || '');
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');

    const alternar = (p) => setItens(l => (l.some(x => x.id === p.id) ? l.filter(x => x.id !== p.id) : [...l, novoItem(p)]));
    const setItem = (id, dados) => setItens(l => l.map(x => (x.id === id ? { ...x, ...dados } : x)));
    const visiveis = pecas
        .filter(p => (p.nome || '').toLowerCase().includes(busca.toLowerCase()))
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const linhas = itens.flatMap(x => {
        const p = pecas.find(y => y.id === x.id);
        const qtd = Math.floor(num(x.qtd));
        const preco = Math.round(num(x.preco) * 100) / 100;
        if (!p && !x.salvo) return [];
        const composicao = p ? composicaoPeca(p, insumos) : x.salvo.composicao;
        return [{ id: x.id, nome: p?.nome || x.salvo.nome, foto: p?.foto, desenho: medidas ? p?.desenho || '' : '', tamanho: medidas ? (p ? p.tamanho : x.salvo.tamanho) || '' : '', qtd, preco, total: qtd * preco, composicao: detalhar ? composicao : [] }];
    });
    const pronto = linhas.length > 0 && linhas.every(l => l.total > 0);
    const dados = { cliente: cliente.trim(), observacoes, dias, detalhar, medidas, emissao: dataLocal(), validoAte: validoAte(num(dias)), total: linhas.reduce((s, l) => s + l.total, 0) };

    const salvar = async (imprimir) => {
        setSalvando(true);
        setErro('');
        try {
            // Foto e desenho ficam só na peça, para o histórico não pesar
            await onSalvar({ ...dados, itens: linhas.map(({ id, nome, tamanho, qtd, preco, total, composicao }) => ({ id, nome, tamanho, qtd, preco, total, composicao })) }, imprimir);
        } catch (err) {
            setErro(err.message);
            setSalvando(false);
        }
    };

    if (!pecas.length && !editar) {
        return (
            <Bloco titulo="Nenhuma peça salva">
                <p className="text-sm text-slate-600">Calcule e salve uma peça para colocar no orçamento.</p>
                <div className="flex"><Link to="/admin/impressao-3d/calculadora" className={btnPrimario}>Calcular peça</Link></div>
            </Bloco>
        );
    }

    return (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            <div className="space-y-5 min-w-0">
                <Bloco titulo="Escolha as peças">
                    {pecas.length > 8 && <input aria-label="Buscar peça" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar peça" className={inputCls} />}
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-96 overflow-y-auto p-0.5">
                        {visiveis.map(p => {
                            const ativo = itens.some(x => x.id === p.id);
                            return (
                                <button key={p.id} type="button" aria-pressed={ativo} onClick={() => alternar(p)}
                                    className={`relative text-left rounded-xl border-2 p-2 cursor-pointer ${ativo ? 'border-teal-700 bg-teal-50' : 'border-slate-200 hover:border-slate-400'}`}>
                                    <Foto src={p.foto} className="w-full aspect-square" />
                                    <span className="block mt-2 text-xs font-bold text-slate-900 line-clamp-2 break-words">{p.nome}</span>
                                    <span className="block text-xs text-slate-500 tabular-nums">{formatMoney(num(p.precoSalvo))}</span>
                                    {ativo && <span className="absolute top-3 right-3 w-6 h-6 rounded-full bg-teal-700 text-white flex items-center justify-center"><Icon name="check" size={14} /></span>}
                                </button>
                            );
                        })}
                    </div>
                    {!visiveis.length && <p className="text-sm text-slate-500">Nenhuma peça com esse nome.</p>}
                </Bloco>
                {linhas.length > 0 && (
                    <Bloco titulo="Quantidade e valor">
                        <div className="divide-y divide-slate-100">
                            {linhas.map(l => {
                                const x = itens.find(y => y.id === l.id);
                                return (
                                    <div key={l.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                                        <strong className="flex-1 min-w-32 text-sm break-words">{l.nome}</strong>
                                        <div className="flex items-center gap-1">
                                            <button type="button" aria-label={`Diminuir ${l.nome}`} disabled={l.qtd <= 1} onClick={() => setItem(l.id, { qtd: String(l.qtd - 1) })} className={btnQtd}>-</button>
                                            <div className="w-14"><Numero aria-label={`Quantidade de ${l.nome}`} inputMode="numeric" value={x.qtd} onChange={v => setItem(l.id, { qtd: v })} /></div>
                                            <button type="button" aria-label={`Aumentar ${l.nome}`} onClick={() => setItem(l.id, { qtd: String(l.qtd + 1) })} className={btnQtd}>+</button>
                                        </div>
                                        <div className="flex items-center gap-1 text-xs font-bold text-slate-500">R$ <div className="w-24"><Numero aria-label={`Valor de ${l.nome}`} value={x.preco} onChange={v => setItem(l.id, { preco: v })} /></div></div>
                                        <button type="button" aria-label={`Tirar ${l.nome} do orçamento`} onClick={() => alternar(l)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                                    </div>
                                );
                            })}
                        </div>
                    </Bloco>
                )}
                <Bloco titulo="Dados do orçamento">
                    <div className="grid grid-cols-3 gap-3">
                        <Campo label="Cliente" className="col-span-2"><input value={cliente} onChange={e => setCliente(e.target.value)} className={inputCls} /></Campo>
                        <Campo label="Validade (dias)"><Numero inputMode="numeric" value={dias} onChange={setDias} /></Campo>
                    </div>
                    <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                        <input type="checkbox" checked={detalhar} onChange={e => setDetalhar(e.target.checked)} className="w-4 h-4 accent-teal-700" />
                        Mostrar tempo, material e componentes, sem os valores
                    </label>
                    <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                        <input type="checkbox" checked={medidas} onChange={e => setMedidas(e.target.checked)} className="w-4 h-4 accent-teal-700" />
                        Mostrar o desenho com as medidas
                    </label>
                    {medidas && linhas.some(l => !l.desenho) && <p className="text-xs text-slate-600">Sem desenho: {linhas.filter(l => !l.desenho).map(l => l.nome).join(', ')}. Para incluir, edite a peça na Calculadora e suba o arquivo do fatiador de novo.</p>}
                    <Campo label="Observações" dica="Prazo, forma de pagamento, frete, cores.">
                        <textarea rows={3} value={observacoes} onChange={e => setObservacoes(e.target.value)} className={inputCls} />
                    </Campo>
                </Bloco>
            </div>

            <div className="space-y-4 min-w-0 xl:sticky xl:top-0">
                {editar && <p className="text-sm font-bold text-slate-700">Editando o orçamento {numeroOrcamento(editar.numero)}. Ao salvar, a data passa a ser hoje e ele volta para Em aberto.{editar.pedidoNumero && ` O pedido ${editar.pedidoNumero}, já lançado, não muda: ajuste o pedido em Gestão de Pedidos.`}</p>}
                <div className="flex flex-wrap gap-3">
                    <button type="button" disabled={!pronto || salvando} onClick={() => salvar(true)} className={`${btnPrimario} flex-1`}><Icon name="printer" size={16} />{salvando ? 'Salvando...' : 'Salvar e imprimir'}</button>
                    <button type="button" disabled={!pronto || salvando} onClick={() => salvar(false)} className={`${btnSecundario} disabled:opacity-50 disabled:cursor-not-allowed`}>Só salvar</button>
                </div>
                {erro && <p role="alert" className="text-xs font-bold text-red-700">{erro}</p>}
                {linhas.length > 0 && !pronto && <p className="text-xs font-bold text-amber-800">Preencha quantidade e valor de todas as peças.</p>}
                {!loja.logoUrl && <p className="text-xs text-slate-600">Sem logo no orçamento. <Link to="/admin/ajustes" className="font-black text-teal-700">Colocar o logo da loja</Link></p>}
                {linhas.length > 0
                    ? <section aria-label="Prévia do orçamento" className="bg-white shadow-lg p-5 md:p-10"><Folha loja={loja} numero={editar?.numero} linhas={linhas} {...dados} emissao={dataBr(dados.emissao)} validade={dataBr(dados.validoAte)} /></section>
                    : <p className="rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">Escolha uma peça para ver o orçamento.</p>}
            </div>
        </div>
    );
}
