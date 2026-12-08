import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { num, composicaoPeca } from '../../utils/custos3d';
import Folha from './FolhaOrcamento';
import { Campo, Numero, Bloco, Foto, inputCls, btnPrimario } from './ui';

// Margem zero na página esconde o endereço do site que o navegador imprime no rodapé.
// O respiro de cada folha vem do thead e do tfoot, que se repetem a cada página.
const CSS_IMPRESSAO = `
.folha-impressao { display: none; }
@media print {
    @page { size: A4; margin: 0; }
    html { font-size: 15px; }
    body > :not(.folha-impressao) { display: none !important; }
    .folha-impressao { display: block; }
}`;

const novoItem = (p) => ({ id: p.id, qtd: '1', preco: num(p.precoSalvo).toFixed(2).replace('.', ',') });

const btnQtd = 'w-9 h-9 shrink-0 rounded-lg border border-slate-300 font-black text-slate-700 hover:bg-slate-50 disabled:text-slate-300 cursor-pointer disabled:cursor-default';

export default function Orcamento({ pecas, insumos, loja, pecaInicial }) {
    const [itens, setItens] = useState(() => pecas.filter(p => p.id === pecaInicial).map(novoItem));
    const [busca, setBusca] = useState('');
    const [cliente, setCliente] = useState('');
    const [dias, setDias] = useState('7');
    const [detalhar, setDetalhar] = useState(true);
    const [observacoes, setObservacoes] = useState('');

    // O título da página vira o nome do arquivo ao salvar em PDF
    useEffect(() => {
        const anterior = document.title;
        document.title = `Orçamento ${cliente.trim()}`.trim();
        return () => { document.title = anterior; };
    }, [cliente]);

    const alternar = (p) => setItens(l => (l.some(x => x.id === p.id) ? l.filter(x => x.id !== p.id) : [...l, novoItem(p)]));
    const setItem = (id, dados) => setItens(l => l.map(x => (x.id === id ? { ...x, ...dados } : x)));
    const visiveis = pecas
        .filter(p => (p.nome || '').toLowerCase().includes(busca.toLowerCase()))
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const linhas = itens.flatMap(x => {
        const p = pecas.find(y => y.id === x.id);
        const qtd = Math.floor(num(x.qtd));
        const preco = Math.round(num(x.preco) * 100) / 100;
        return p ? [{ ...x, nome: p.nome, foto: p.foto, qtd, preco, total: qtd * preco, composicao: detalhar ? composicaoPeca(p, insumos) : [] }] : [];
    });
    const pronto = linhas.length > 0 && linhas.every(l => l.total > 0);
    const hoje = new Date();
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + Math.floor(num(dias)));
    const folha = (
        <Folha loja={loja} cliente={cliente} linhas={linhas} observacoes={observacoes}
            total={linhas.reduce((s, l) => s + l.total, 0)}
            emissao={hoje.toLocaleDateString('pt-BR')}
            validade={num(dias) >= 1 && !Number.isNaN(fim.getTime()) ? fim.toLocaleDateString('pt-BR') : ''} />
    );

    if (!pecas.length) {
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
                    <Campo label="Observações" dica="Prazo, forma de pagamento, frete, cores.">
                        <textarea rows={3} value={observacoes} onChange={e => setObservacoes(e.target.value)} className={inputCls} />
                    </Campo>
                </Bloco>
            </div>

            <div className="space-y-4 min-w-0 xl:sticky xl:top-0">
                <button type="button" disabled={!pronto} onClick={() => window.print()} className={`${btnPrimario} w-full`}><Icon name="printer" size={16} />Imprimir ou salvar em PDF</button>
                {linhas.length > 0 && !pronto && <p className="text-xs font-bold text-amber-800">Preencha quantidade e valor de todas as peças.</p>}
                {!loja.logoUrl && <p className="text-xs text-slate-600">Sem logo no orçamento. <Link to="/admin/ajustes" className="font-black text-teal-700">Colocar o logo da loja</Link></p>}
                {linhas.length > 0
                    ? <section aria-label="Prévia do orçamento" className="bg-white shadow-lg p-5 md:p-10">{folha}</section>
                    : <p className="rounded-2xl border-2 border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">Escolha uma peça para ver o orçamento.</p>}
            </div>

            {createPortal(
                <div className="folha-impressao">
                    <style>{CSS_IMPRESSAO}</style>
                    <table className="w-full table-fixed">
                        <thead><tr><td className="h-[12mm]" /></tr></thead>
                        <tbody><tr><td className="px-[14mm]">{folha}</td></tr></tbody>
                        <tfoot><tr><td className="h-[12mm]" /></tr></tfoot>
                    </table>
                </div>, document.body)}
        </div>
    );
}
