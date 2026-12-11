import React, { useState } from 'react';
import { db } from '../firebase';
import Icon from './Icon';

// Sugestões para uma loja que vende online (inclui as que o próprio sistema já usa)
const CATEGORIAS_SUGERIDAS = [
    'Vendas', 'Insumos', 'Embalagens', 'Frete e Envios', 'Taxas Bancárias', 'Taxas de Aplicativo',
    'Marketing', 'Aluguel', 'Energia', 'Internet e Telefone', 'Salários', 'Pagamento Freelancer',
    'Impostos', 'Manutenção', 'Equipamentos', 'Retirada dos Sócios',
];
// Usadas pelo sistema para mover saldo entre contas e cartão: não são receita nem custo
const INTERNAS = ['baixa fatura', 'fatura rolada', 'fatura de cartão', 'transferência', 'transferencia'];

const norm = (s) => (s || '').trim().toLowerCase();

export default function Categorias({ donoUid, categories = [], transactions = [] }) {
    const [nova, setNova] = useState('');
    const [editando, setEditando] = useState(null); // { id, nome }
    const [erro, setErro] = useState('');
    const [salvando, setSalvando] = useState(false);
    const base = `artifacts/tribo-burger-financeiro/users/${donoUid}`;
    const cadastradas = new Set(categories.map(c => norm(c.name)));
    const lista = [...categories].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const usos = (nome) => transactions.filter(t => t.category === nome).length;

    // Categorias que aparecem nos lançamentos mas não estão na lista
    const semCadastro = [...new Set(transactions.map(t => (t.category || '').trim()))]
        .filter(n => n && !cadastradas.has(norm(n)) && !INTERNAS.includes(norm(n))).sort();
    const sugeridas = CATEGORIAS_SUGERIDAS.filter(n => !cadastradas.has(norm(n)));

    const adicionar = async (nomes) => {
        const novos = [...new Set(nomes.map(n => n.trim()).filter(n => n && !cadastradas.has(norm(n))))];
        if (!novos.length) return;
        setSalvando(true); setErro('');
        try {
            const lote = db.batch();
            novos.forEach(name => lote.set(db.collection(`${base}/categories`).doc(), { name, createdAt: new Date().toISOString() }));
            await lote.commit();
        } catch (err) { setErro('Não foi possível salvar: ' + err.message); }
        setSalvando(false);
    };

    const criar = async (e) => {
        e.preventDefault();
        const name = nova.trim();
        if (!name) return;
        if (cadastradas.has(norm(name))) return setErro(`"${name}" já está cadastrada.`);
        await adicionar([name]);
        setNova('');
    };

    const renomear = async (e) => {
        e.preventDefault();
        const antiga = categories.find(c => c.id === editando.id);
        const name = editando.nome.trim();
        if (!name) return setErro('Informe o nome.');
        if (categories.some(c => c.id !== antiga.id && norm(c.name) === norm(name))) return setErro(`"${name}" já está cadastrada.`);
        setSalvando(true); setErro('');
        try {
            // Os lançamentos guardam o nome da categoria: eles acompanham. A categoria muda por último.
            const refs = antiga.name === name ? [] : transactions.filter(t => t.category === antiga.name);
            for (let i = 0; i < refs.length; i += 400) {
                const lote = db.batch();
                refs.slice(i, i + 400).forEach(t => lote.update(db.doc(`${base}/transactions/${t.id}`), { category: name }));
                await lote.commit();
            }
            await db.doc(`${base}/categories/${antiga.id}`).update({ name });
            setEditando(null);
        } catch (err) { setErro('Não foi possível salvar: ' + err.message); }
        setSalvando(false);
    };

    const excluir = async (c) => {
        const n = usos(c.name);
        const aviso = n ? `Excluir "${c.name}"? Os ${n} lançamento(s) com ela continuam com esse nome, mas ela sai da lista para os próximos.` : `Excluir "${c.name}"?`;
        if (!window.confirm(aviso)) return;
        try { await db.doc(`${base}/categories/${c.id}`).delete(); }
        catch (err) { alert('Erro ao excluir: ' + err.message); }
    };

    const campo = 'p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none focus:border-slate-400';
    const chip = 'px-3 py-1.5 rounded-full border text-xs font-bold disabled:opacity-50';

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div>
                <h3 className="font-black text-sm uppercase text-slate-800">Categorias de Lançamento</h3>
                <p className="text-xs text-slate-500 mt-0.5">Separam entradas e gastos no DRE e nos relatórios.</p>
            </div>

            <form onSubmit={criar} className="flex gap-2">
                <input type="text" maxLength={40} value={nova} onChange={e => { setNova(e.target.value); setErro(''); }} placeholder="Nova categoria, ex: Filamento" aria-label="Nova categoria" className={`${campo} flex-1 min-w-0`} />
                <button disabled={salvando || !nova.trim()} className="px-4 bg-slate-900 hover:bg-black disabled:opacity-50 text-white rounded-xl font-black text-[11px] uppercase flex items-center gap-2 shrink-0"><Icon name="plus" size={14} /> Adicionar</button>
            </form>
            {erro && <p role="alert" className="text-xs font-bold text-red-600">{erro}</p>}

            {semCadastro.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                    <p className="text-xs font-bold text-amber-900">Usadas nos lançamentos, mas fora da lista:</p>
                    <div className="flex flex-wrap gap-1.5">
                        {semCadastro.map(n => <span key={n} className="px-2.5 py-1 rounded-full bg-white border border-amber-200 text-xs font-bold text-slate-700">{n}</span>)}
                    </div>
                    <button type="button" disabled={salvando} onClick={() => adicionar(semCadastro)} className="text-xs font-black text-amber-900 underline">Cadastrar todas</button>
                </div>
            )}

            {lista.length === 0 ? <p className="text-xs font-bold text-slate-400 p-3 border border-dashed border-slate-200 rounded-xl">Nenhuma categoria cadastrada.</p> : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {lista.map(c => (
                        <li key={c.id} className="border border-slate-200 rounded-xl px-3 py-2">
                            {editando?.id === c.id ? (
                                <form onSubmit={renomear} className="flex gap-1.5 items-center">
                                    <input autoFocus type="text" maxLength={40} value={editando.nome} onChange={e => setEditando({ ...editando, nome: e.target.value })} aria-label={`Novo nome de ${c.name}`} className="flex-1 min-w-0 p-1.5 border border-slate-300 rounded-lg font-bold text-sm outline-none" />
                                    <button disabled={salvando} className="text-[11px] font-black text-emerald-700 uppercase">Salvar</button>
                                    <button type="button" onClick={() => setEditando(null)} aria-label="Cancelar" className="p-1 text-slate-400"><Icon name="x" size={14} /></button>
                                </form>
                            ) : (
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-bold text-sm text-slate-800 truncate">{c.name}</p>
                                        <p className="text-[11px] text-slate-500">{usos(c.name)} lançamento(s)</p>
                                    </div>
                                    <div className="flex shrink-0">
                                        <button type="button" onClick={() => { setErro(''); setEditando({ id: c.id, nome: c.name }); }} aria-label={`Renomear ${c.name}`} title="Renomear" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><Icon name="edit" size={14} /></button>
                                        <button type="button" onClick={() => excluir(c)} aria-label={`Excluir ${c.name}`} title="Excluir" className="p-2 rounded-lg text-red-500 hover:bg-red-50"><Icon name="trash-2" size={14} /></button>
                                    </div>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}

            {sugeridas.length > 0 && (
                <div className="space-y-2">
                    <p className="text-[11px] font-black uppercase text-slate-500">Sugestões (clique para adicionar)</p>
                    <div className="flex flex-wrap gap-1.5">
                        {sugeridas.map(n => <button key={n} type="button" disabled={salvando} onClick={() => adicionar([n])} className={`${chip} border-slate-200 text-slate-600 hover:bg-slate-50`}>+ {n}</button>)}
                        <button type="button" disabled={salvando} onClick={() => adicionar(sugeridas)} className={`${chip} border-slate-900 bg-slate-900 text-white`}>Adicionar todas</button>
                    </div>
                </div>
            )}
        </div>
    );
}
