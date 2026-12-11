import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../firebase';
import Icon from './Icon';
import { formatMoney } from '../utils/finance';
import { num } from '../utils/custos3d';
import { ehCartao } from '../utils/cartao';

const VAZIO = { id: null, type: 'corrente', name: '', saldoInicial: '', closing: '', due: '', limite: '' };
const campo = 'w-full p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-sm outline-none focus:border-slate-400';
const rotulo = 'text-[10px] font-black uppercase text-slate-500 block mb-1';
const paraCampo = (v) => (v || v === 0) ? String(v).replace('.', ',') : '';
const norm = (s) => (s || '').trim().toLowerCase();

// Aviso para as telas que dependem de uma conta cadastrada
export function SemConta({ texto = 'Nenhuma conta cadastrada.', link = 'Cadastrar conta ou cartão', className = '' }) {
    return (
        <p className={`text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 ${className}`}>
            {texto} <Link to="/admin/ajustes?aba=financeiro" className="font-black underline">{link}</Link>
        </p>
    );
}

export default function ContasCartoes({ donoUid, accounts = [], transactions = [] }) {
    const [form, setForm] = useState(null);
    const [erro, setErro] = useState('');
    const [salvando, setSalvando] = useState(false);
    const base = `artifacts/tribo-burger-financeiro/users/${donoUid}`;
    const mudar = (k) => (e) => setForm({ ...form, [k]: e.target.value });
    const cartao = form?.type === 'cartao';

    const usosDe = (nome) => transactions.filter(t => t.account === nome || t.destinationAccount === nome);

    const abrir = (dados) => { setErro(''); setForm({ ...VAZIO, ...dados }); };
    const editar = (a) => abrir({ id: a.id, type: a.type, name: a.name, saldoInicial: paraCampo(a.saldoInicial), closing: a.closing || '', due: a.due || '', limite: paraCampo(a.limite) });

    const salvar = async (e) => {
        e.preventDefault();
        const name = form.name.trim();
        if (!name) return setErro('Informe o nome.');
        if (accounts.some(a => a.id !== form.id && norm(a.name) === norm(name))) return setErro(`Já existe uma conta ou cartão com o nome "${name}".`);
        const closing = parseInt(form.closing), due = parseInt(form.due);
        if (cartao && ![closing, due].every(d => d >= 1 && d <= 31)) return setErro('Informe o dia do fechamento e o dia do vencimento, de 1 a 31.');

        const dados = cartao
            ? { name, type: 'cartao', closing, due, limite: num(form.limite) }
            : { name, type: 'corrente', saldoInicial: num(form.saldoInicial) };

        setSalvando(true); setErro('');
        try {
            const antigo = accounts.find(a => a.id === form.id);
            if (!antigo) await db.collection(`${base}/accounts`).add({ ...dados, createdAt: new Date().toISOString() });
            else {
                // Os lançamentos guardam o nome da conta: ao renomear, eles acompanham.
                // A conta muda por último, então se a conexão cair basta salvar de novo.
                const refs = antigo.name === name ? [] : usosDe(antigo.name);
                for (let i = 0; i < refs.length; i += 400) {
                    const lote = db.batch();
                    refs.slice(i, i + 400).forEach(t => lote.update(db.doc(`${base}/transactions/${t.id}`), {
                        ...(t.account === antigo.name && { account: name }),
                        ...(t.destinationAccount === antigo.name && { destinationAccount: name }),
                    }));
                    await lote.commit();
                }
                await db.doc(`${base}/accounts/${antigo.id}`).update(dados);
            }
            setForm(null);
        } catch (err) {
            console.error('Erro ao salvar conta:', err);
            setErro('Não foi possível salvar: ' + err.message);
        }
        setSalvando(false);
    };

    const excluir = async (a) => {
        const usos = usosDe(a.name).length;
        if (usos) return alert(`"${a.name}" tem ${usos} lançamento(s). Para não perder o histórico, não dá para excluir.`);
        if (!window.confirm(`Excluir "${a.name}"?`)) return;
        try {
            await db.doc(`${base}/accounts/${a.id}`).delete();
            if (form?.id === a.id) setForm(null);
        } catch (err) { alert('Erro ao excluir: ' + err.message); }
    };

    const lista = (titulo, icone, itens, vazio, detalhe) => (
        <div>
            <h4 className="text-[11px] font-black uppercase text-slate-500 mb-2 flex items-center gap-2"><Icon name={icone} size={14} /> {titulo}</h4>
            {itens.length === 0 ? <p className="text-xs font-bold text-slate-400 p-3 border border-dashed border-slate-200 rounded-xl">{vazio}</p> : (
                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {itens.map(a => (
                        <li key={a.id} className="flex items-center justify-between gap-3 p-3">
                            <div className="min-w-0">
                                <p className="font-black text-sm text-slate-800 truncate">{a.name}</p>
                                <p className="text-[11px] font-bold text-slate-500">{detalhe(a)}</p>
                            </div>
                            <div className="flex gap-1 shrink-0">
                                <button type="button" onClick={() => editar(a)} aria-label={`Editar ${a.name}`} title="Editar" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"><Icon name="edit" size={14} /></button>
                                <button type="button" onClick={() => excluir(a)} aria-label={`Excluir ${a.name}`} title="Excluir" className="p-2 rounded-lg text-red-500 hover:bg-red-50"><Icon name="trash-2" size={14} /></button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );

    const porNome = (a, b) => (a.name || '').localeCompare(b.name || '');

    return (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-black text-sm uppercase text-slate-800">Contas e Cartões do Financeiro</h3>
                    <p className="text-xs text-slate-500 mt-0.5">Usados em Lançamentos, Vendas, Saldo em Contas e Faturas. Não aparecem no site da loja.</p>
                </div>
                <div className="flex gap-2">
                    <button type="button" onClick={() => abrir({ type: 'corrente' })} className="px-4 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl font-black text-[11px] uppercase flex items-center gap-2"><Icon name="plus" size={14} /> Conta</button>
                    <button type="button" onClick={() => abrir({ type: 'cartao' })} className="px-4 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl font-black text-[11px] uppercase flex items-center gap-2"><Icon name="plus" size={14} /> Cartão</button>
                </div>
            </div>

            {form && (
                <form onSubmit={salvar} className="bg-slate-50/60 border border-slate-200 rounded-2xl p-4 space-y-4">
                    <h4 className="font-black text-xs uppercase text-slate-700">{form.id ? 'Editar' : cartao ? 'Novo' : 'Nova'} {cartao ? 'cartão de crédito' : 'conta'}</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <label className={cartao ? 'sm:col-span-2' : ''}>
                            <span className={rotulo}>Nome</span>
                            <input autoFocus type="text" maxLength={40} value={form.name} onChange={mudar('name')} placeholder={cartao ? 'Ex: Nubank Cartão' : 'Ex: Banco do Brasil, Caixa da Loja'} className={`${campo} bg-white`} />
                        </label>
                        {!cartao && (
                            <label>
                                <span className={rotulo}>Saldo inicial (R$)</span>
                                <input type="text" value={form.saldoInicial} onChange={mudar('saldoInicial')} placeholder="0,00" className={`${campo} bg-white`} />
                                <span className="text-[11px] text-slate-500 block mt-1">Quanto a conta tinha antes do primeiro lançamento no sistema.</span>
                            </label>
                        )}
                    </div>
                    {cartao && (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <label><span className={rotulo}>Dia do fechamento</span>
                                    <input type="number" min="1" max="31" value={form.closing} onChange={mudar('closing')} placeholder="Ex: 3" className={`${campo} bg-white`} /></label>
                                <label><span className={rotulo}>Dia do vencimento</span>
                                    <input type="number" min="1" max="31" value={form.due} onChange={mudar('due')} placeholder="Ex: 10" className={`${campo} bg-white`} /></label>
                                <label><span className={rotulo}>Limite (opcional)</span>
                                    <input type="text" value={form.limite} onChange={mudar('limite')} placeholder="0,00" className={`${campo} bg-white`} /></label>
                            </div>
                            <p className="text-[11px] text-slate-500">
                                Compras a partir do dia do fechamento entram na fatura seguinte. {form.id ? 'Mudar os dias vale só para as próximas compras. ' : ''}Não é preciso informar o número do cartão.
                            </p>
                        </>
                    )}
                    {erro && <p role="alert" className="text-xs font-bold text-red-600">{erro}</p>}
                    <div className="flex gap-2">
                        <button disabled={salvando} className="px-5 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-60 text-white rounded-xl font-black text-xs uppercase">{salvando ? 'Salvando...' : cartao ? 'Salvar cartão' : 'Salvar conta'}</button>
                        <button type="button" onClick={() => setForm(null)} className="px-5 py-3 text-slate-500 hover:bg-slate-100 rounded-xl font-black text-xs uppercase">Cancelar</button>
                    </div>
                </form>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {lista('Contas', 'dollar-sign', accounts.filter(a => !ehCartao(a)).sort(porNome), 'Nenhuma conta cadastrada.', a => `Saldo inicial: ${formatMoney(a.saldoInicial)}`)}
                {lista('Cartões de crédito', 'credit-card', accounts.filter(ehCartao).sort(porNome), 'Nenhum cartão cadastrado.',
                    a => a.closing && a.due ? `Fecha dia ${a.closing} · Vence dia ${a.due}${a.limite ? ` · Limite ${formatMoney(a.limite)}` : ''}` : 'Falta o dia do fechamento e do vencimento')}
            </div>
        </div>
    );
}
