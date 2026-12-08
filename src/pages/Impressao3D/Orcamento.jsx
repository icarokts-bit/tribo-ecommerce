import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { num, composicaoPeca } from '../../utils/custos3d';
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

// O que o cliente recebe: nunca mostrar custo, margem ou taxa aqui
function Folha({ loja, cliente, linhas, total, emissao, validade, observacoes }) {
    const contato = [loja.whatsapp || loja.telefone, loja.mostrarEndereco !== false && loja.endereco].filter(Boolean);
    return (
        <div className="text-sm text-slate-900 space-y-6">
            <div className="flex items-center gap-4 pb-4 border-b-2 border-slate-900">
                {loja.logoUrl && <img src={loja.logoUrl} alt="" className="w-16 h-16 object-contain shrink-0" />}
                <div className="flex-1 min-w-0">
                    <strong className="block text-lg font-black">{loja.nomeLoja}</strong>
                    {contato.map(c => <span key={c} className="block text-xs text-slate-600">{c}</span>)}
                </div>
                <div className="text-right shrink-0">
                    <strong className="block text-lg font-black">Orçamento</strong>
                    <span className="block text-xs text-slate-600">{emissao}</span>
                </div>
            </div>
            {cliente.trim() && <p>Cliente: <strong>{cliente}</strong></p>}
            <div className="divide-y divide-slate-200">
                {linhas.map(l => (
                    <div key={l.id} className="flex items-center gap-4 py-3 break-inside-avoid">
                        {l.foto && <img src={l.foto} alt="" className="w-24 h-24 object-contain shrink-0" />}
                        <div className="flex-1 min-w-0">
                            <strong className="block text-base break-words">{l.nome}</strong>
                            <span className="text-slate-600">{String(l.qtd).replace('.', ',')} x {formatMoney(l.preco)}</span>
                            {l.composicao.length > 0 && (
                                <div className="mt-1 text-xs text-slate-600 break-words">
                                    {l.qtd > 1 && <span className="block font-bold">Em cada peça:</span>}
                                    {l.composicao.map(([rotulo, texto]) => <span key={rotulo} className="block">{rotulo}: {texto}</span>)}
                                </div>
                            )}
                        </div>
                        <strong className="text-base tabular-nums shrink-0">{formatMoney(l.total)}</strong>
                    </div>
                ))}
            </div>
            <div className="break-inside-avoid space-y-4">
                <div className="flex items-baseline justify-between pt-4 border-t-2 border-slate-900">
                    <span className="text-base font-bold">Total</span>
                    <strong className="text-2xl font-black tabular-nums">{formatMoney(total)}</strong>
                </div>
                {observacoes.trim() && <p className="whitespace-pre-wrap break-words">{observacoes}</p>}
                {validade && <p className="text-xs text-slate-600">Válido até {validade}.</p>}
            </div>
        </div>
    );
}

export default function Orcamento({ pecas, insumos, loja, pecaInicial }) {
    const [itens, setItens] = useState(() => pecas.filter(p => p.id === pecaInicial).map(novoItem));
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

    const setItem = (id, dados) => setItens(l => l.map(x => (x.id === id ? { ...x, ...dados } : x)));
    const ordenadas = [...pecas].sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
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
                <Bloco titulo="Peças">
                    <select aria-label="Adicionar peça" value="" onChange={e => setItens(l => [...l, novoItem(pecas.find(p => p.id === e.target.value))])} className={inputCls}>
                        <option value="">Adicionar peça...</option>
                        {ordenadas.filter(p => !itens.some(x => x.id === p.id)).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                    </select>
                    {itens.map(x => {
                        const p = pecas.find(y => y.id === x.id);
                        return p && (
                            <div key={x.id} className="flex flex-wrap items-end gap-3 pt-3 border-t border-slate-100">
                                <div className="flex items-center gap-3 flex-1 min-w-40">
                                    <Foto src={p.foto} />
                                    <strong className="text-sm min-w-0 break-words">{p.nome}</strong>
                                </div>
                                <Campo label="Qtd" className="w-16"><Numero inputMode="numeric" value={x.qtd} onChange={v => setItem(x.id, { qtd: v })} /></Campo>
                                <Campo label="Valor (R$)" className="w-24"><Numero value={x.preco} onChange={v => setItem(x.id, { preco: v })} /></Campo>
                                <button type="button" aria-label={`Tirar ${p.nome} do orçamento`} onClick={() => setItens(l => l.filter(y => y.id !== x.id))} className="p-2.5 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                            </div>
                        );
                    })}
                </Bloco>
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

            <div className="space-y-4 min-w-0">
                {linhas.length > 0 && <section aria-label="Prévia do orçamento" className="bg-white rounded-2xl border border-slate-200 p-5 md:p-8">{folha}</section>}
                {linhas.length > 0 && !pronto && <p className="text-xs font-bold text-amber-800">Preencha quantidade e valor de todas as peças.</p>}
                {!loja.nomeLoja && <p className="text-xs text-slate-600">O nome e o logo da loja saem no orçamento. <Link to="/admin/ajustes" className="font-black text-teal-700">Preencher dados da loja</Link></p>}
                <button type="button" disabled={!pronto} onClick={() => window.print()} className={`${btnPrimario} w-full`}><Icon name="printer" size={16} />Imprimir ou salvar em PDF</button>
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
