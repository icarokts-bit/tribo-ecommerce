import React, { useState } from 'react';
import { db } from '../firebase';
import { SemConta } from './ContasCartoes';
import { ehCartao, vencimentoDaCompra } from '../utils/cartao';
import { p, formatMoney, getLocalDateStr, calcularDataRecebimento } from '../utils/finance';

const caminho = (donoUid, col) => `artifacts/tribo-burger-financeiro/users/${donoUid}/${col}`;
const dataBR = (s) => s.split('-').reverse().join('/');

// ==========================================
// LANÇAR CAIXA DO DIA → gera "A Receber" por forma de recebimento (+ taxa como saída)
// ==========================================
export function LancarCaixaModal({ dados, onClose, donoUid, paymentMethods, accounts }) {
    const { date, record } = dados;
    const comValor = paymentMethods.filter(m => p(record[m.id]) > 0);
    const [account, setAccount] = useState('');
    const [quantities, setQuantities] = useState({});
    const [salvando, setSalvando] = useState(false);

    const executar = async () => {
        if (!account) return alert('Selecione a conta de destino.');
        const semQtd = comValor.find(m => m.feeType === 'fixed' && m.lancaAReceber !== false && quantities[m.id] === undefined);
        if (semQtd) return alert(`Informe a quantidade de vendas de: ${semQtd.name}`);

        setSalvando(true);
        try {
            const batch = db.batch();
            const timestamp = new Date().toISOString();
            const col = db.collection(caminho(donoUid, 'transactions'));

            for (const m of comValor) {
                if (m.lancaAReceber === false) continue; // forma marcada para não lançar
                const amount = p(record[m.id]);
                const clearanceDate = calcularDataRecebimento(date, m);

                let taxa = 0, taxaDesc = '';
                if (m.feeType === 'percent') {
                    taxa = amount * (p(m.tax) / 100);
                    taxaDesc = `Taxa ${m.name} (${m.tax}%) - Vendas`;
                } else if (m.feeType === 'fixed') {
                    const qtd = parseInt(quantities[m.id]) || 0;
                    taxa = qtd * p(m.tax);
                    taxaDesc = `Taxa Fixa ${m.name} (${qtd}x ${formatMoney(p(m.tax))})`;
                }

                const nome = m.name.toLowerCase();
                const categoria = nome.includes('ifood') || nome.includes('99') ? `Vendas ${m.name}`
                    : (m.id.toLowerCase().includes('pixonline') || nome.includes('tuna')) ? 'Vendas Pix Online'
                    : 'Vendas';
                const ehApp = categoria !== 'Vendas' && categoria !== 'Vendas Pix Online';
                const base = {
                    account, destinationAccount: '', status: 'pendente', date, clearanceDate,
                    installments: 1, feeType: 'none', feePercent: 0, timestamp, origemCaixa: date,
                };

                batch.set(col.doc(), {
                    ...base, description: `Vendas ${m.name} - ${dataBR(date)}`, amount, type: 'entrada',
                    category: categoria, supplier: m.name,
                });
                if (taxa > 0) {
                    batch.set(col.doc(), {
                        ...base, description: taxaDesc, amount: taxa, type: 'saida',
                        category: ehApp ? 'Taxas de Aplicativo' : 'Taxas Bancárias', supplier: ehApp ? m.name : 'Operadora',
                    });
                }
            }

            batch.set(db.doc(`${caminho(donoUid, 'dailyRecords')}/${date}`), { isLaunched: true }, { merge: true });
            await batch.commit();
            onClose();
        } catch (err) {
            console.error('Erro ao lançar caixa:', err);
            alert('Erro ao lançar o caixa: ' + err.message);
        }
        setSalvando(false);
    };

    return (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
            <div className="w-full max-w-sm p-6 rounded-2xl shadow-2xl border-t-4 border-emerald-500 flex flex-col gap-4 bg-white">
                <div className="text-center">
                    <h3 className="font-black uppercase text-slate-800 mb-1 tracking-widest">Lançar Entradas do Dia</h3>
                    <p className="font-black text-sm text-slate-500 uppercase">{dataBR(date)}</p>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1">
                    {comValor.map(m => (
                        <div key={m.id} className="flex justify-between text-[10px] font-black text-slate-600 uppercase">
                            <span>{m.name}{m.lancaAReceber === false ? ' (não lança)' : ''}:</span>
                            <span>{formatMoney(p(record[m.id]))}</span>
                        </div>
                    ))}
                    <div className="border-t border-slate-200 mt-2 pt-2 flex justify-between text-[11px] font-black text-slate-800 uppercase">
                        <span>Total a Lançar:</span>
                        <span>{formatMoney(comValor.filter(m => m.lancaAReceber !== false).reduce((s, m) => s + p(record[m.id]), 0))}</span>
                    </div>
                </div>

                {comValor.filter(m => m.feeType === 'fixed' && m.lancaAReceber !== false).map(m => (
                    <div key={m.id} className="space-y-1 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                        <label className="font-black uppercase text-slate-700 ml-1 text-[10px]">Qtd Vendas {m.name} (Taxa {formatMoney(p(m.tax))}/un)</label>
                        <input type="number" min="0" placeholder="Quantas vendas foram?"
                            className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold outline-none text-slate-800 focus:border-emerald-500"
                            value={quantities[m.id] ?? ''} onChange={e => setQuantities({ ...quantities, [m.id]: e.target.value })} />
                    </div>
                ))}

                {!accounts.some(a => a.type === 'corrente') && <SemConta />}
                <div className="space-y-1">
                    <label className="font-black uppercase text-slate-400 ml-1 text-[10px]">Conta Destino</label>
                    <select className="w-full p-2.5 bg-white border border-slate-200 rounded-xl font-bold outline-none text-slate-800 focus:border-emerald-500" value={account} onChange={e => setAccount(e.target.value)}>
                        <option value="">Selecione a conta...</option>
                        {accounts.filter(a => a.type === 'corrente').map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
                    </select>
                </div>

                <div className="flex flex-col gap-2 mt-2">
                    <button type="button" disabled={salvando} onClick={executar} className="w-full bg-emerald-500 disabled:bg-emerald-300 text-white p-3 rounded-xl font-black uppercase shadow-lg hover:bg-emerald-600">{salvando ? 'Lançando...' : 'Confirmar e Lançar'}</button>
                    <button type="button" onClick={onClose} className="w-full text-slate-400 p-2 font-black uppercase hover:text-red-500">Cancelar</button>
                </div>
            </div>
        </div>
    );
}

// Reabrir o caixa: desfaz o lançamento apagando as transações geradas por ele.
export async function reabrirCaixa(donoUid, date) {
    const col = db.collection(caminho(donoUid, 'transactions'));
    const gerados = await col.where('origemCaixa', '==', date).get();
    const aviso = gerados.size
        ? `Reabrir o caixa de ${dataBR(date)} vai APAGAR os ${gerados.size} lançamentos gerados por ele (entradas e taxas), para você poder lançar de novo sem duplicar. Continuar?`
        : `Reabrir o caixa de ${dataBR(date)}? Lançamentos feitos antes desta versão não são apagados automaticamente: confira no Dashboard para não duplicar.`;
    if (!window.confirm(aviso)) return;

    const batch = db.batch();
    gerados.docs.forEach(d => batch.delete(d.ref));
    batch.set(db.doc(`${caminho(donoUid, 'dailyRecords')}/${date}`), { isLaunched: false }, { merge: true });
    await batch.commit();
}

// ==========================================
// LIQUIDAÇÃO (baixa) de conta a pagar / a receber
// ==========================================
export function LiquidacaoModal({ transacao, onClose, donoUid, accounts }) {
    const [form, setForm] = useState({
        date: getLocalDateStr(),
        account: transacao.account || '',
        amount: String(transacao.amount || 0).replace('.', ','),
    });
    const [salvando, setSalvando] = useState(false);
    const ehSaida = transacao.type === 'saida';
    const opcoes = accounts.filter(a => ehSaida || !ehCartao(a));
    // Pagar com cartão: vira compra na fatura, em vez de sair da conta agora
    const cartao = accounts.find(a => a.name === form.account && ehCartao(a));
    const vence = cartao ? vencimentoDaCompra(form.date, cartao) || form.date : '';

    const executar = async () => {
        if (!form.account) return alert('Selecione a conta.');
        setSalvando(true);
        try {
            await db.doc(`${caminho(donoUid, 'transactions')}/${transacao.id}`).update({
                status: cartao ? 'pendente' : 'pago', clearanceDate: cartao ? vence : form.date, amount: p(form.amount), account: form.account,
                updatedAt: new Date().toISOString(),
            });
            onClose();
        } catch (err) {
            alert('Erro ao liquidar: ' + err.message);
        }
        setSalvando(false);
    };

    const campo = 'w-full p-2.5 bg-slate-50 border rounded-xl font-bold outline-none';
    return (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
            <div className="w-full max-w-sm p-6 rounded-2xl shadow-2xl border-t-4 border-emerald-500 flex flex-col gap-4 bg-white">
                <div className="text-center">
                    <h3 className="font-black uppercase text-slate-400 mb-1 tracking-widest">Confirmar Liquidação</h3>
                    <p className="font-black text-sm text-slate-800 uppercase">{transacao.description}</p>
                </div>
                <div className="space-y-3">
                    <div className="space-y-1"><label className="font-black uppercase text-slate-400 ml-1 text-[10px]">Data da Liquidação</label>
                        <input type="date" className={campo} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
                    <div className="space-y-1"><label className="font-black uppercase text-slate-400 ml-1 text-[10px]">{ehSaida ? 'Conta / Cartão' : 'Conta'}</label>
                        <select className={campo} value={form.account} onChange={e => setForm({ ...form, account: e.target.value })}>
                            <option value="">Selecione...</option>
                            {opcoes.map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
                        </select>
                        {cartao && <p className="text-[11px] font-bold text-indigo-900 ml-1">Entra na fatura que vence em {dataBR(vence)}.</p>}</div>
                    {accounts.length === 0 && <SemConta />}
                    <div className="space-y-1"><label className="font-black uppercase text-slate-400 ml-1 text-[10px]">Valor Final (R$)</label>
                        <input type="text" className="w-full p-2.5 bg-white border-2 border-slate-100 rounded-xl font-black text-lg text-center text-emerald-600 outline-none" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} /></div>
                </div>
                <div className="flex flex-col gap-2 mt-2">
                    <button type="button" disabled={salvando} onClick={executar} className="w-full bg-slate-900 text-emerald-400 p-3 rounded-xl font-black uppercase shadow-lg">{salvando ? 'Salvando...' : 'Confirmar e Liquidar'}</button>
                    <button type="button" onClick={onClose} className="w-full text-slate-400 p-2 font-black uppercase hover:text-red-500">Cancelar</button>
                </div>
            </div>
        </div>
    );
}
