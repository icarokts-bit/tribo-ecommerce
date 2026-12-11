import React, { useState } from 'react';
import { db } from '../firebase';
import { SemConta } from './ContasCartoes';
import { formatMoney, getLocalDateStr } from '../utils/finance';
import { num } from '../utils/custos3d';
import { ehCartao, mesBR, mesSeguinte, pagamentoDaFatura } from '../utils/cartao';

export default function PagarFatura({ cartao, mes, saldo, accounts, donoUid, onClose }) {
    const contas = accounts.filter(a => !ehCartao(a));
    const [conta, setConta] = useState(contas.length === 1 ? contas[0].name : '');
    const [data, setData] = useState(getLocalDateStr());
    const [texto, setTexto] = useState(saldo.toFixed(2).replace('.', ','));
    const [rolar, setRolar] = useState(true);
    const [salvando, setSalvando] = useState(false);
    const [erro, setErro] = useState('');
    const valor = Math.round(num(texto) * 100) / 100;
    const resta = Math.round((saldo - valor) * 100) / 100;

    const pagar = async (e) => {
        e.preventDefault();
        if (!conta) return setErro('Escolha a conta que vai pagar.');
        if (!data) return setErro('Informe a data do pagamento.');
        if (valor <= 0) return setErro('Informe o valor pago.');
        setSalvando(true); setErro('');
        try {
            const col = db.collection(`artifacts/tribo-burger-financeiro/users/${donoUid}/transactions`);
            const lote = db.batch();
            pagamentoDaFatura({ cartao, mes, saldo, valor, conta, data, rolar, baixaId: col.doc().id }).forEach(t => lote.set(col.doc(), t));
            await lote.commit();
            onClose();
        } catch (err) {
            console.error('Erro ao pagar fatura:', err);
            setErro('Não foi possível registrar: ' + err.message);
            setSalvando(false);
        }
    };

    const campo = 'w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold outline-none text-slate-800 focus:border-emerald-500';
    const rotulo = 'font-black uppercase text-slate-500 text-[10px] block mb-1';
    return (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm z-[120] flex items-center justify-center p-4">
            <form onSubmit={pagar} role="dialog" aria-modal="true" aria-label={`Pagar fatura ${cartao.name}`} className="w-full max-w-sm p-6 rounded-2xl shadow-2xl border-t-4 border-emerald-500 space-y-4 bg-white">
                <div className="text-center">
                    <h3 className="font-black uppercase text-slate-800 text-sm">Pagar fatura {cartao.name}</h3>
                    <p className="text-xs font-bold text-slate-500 mt-1">{mesBR(mes)} · Falta pagar {formatMoney(saldo)}</p>
                </div>
                {contas.length === 0 && <SemConta texto="Cadastre a conta de onde sai o dinheiro." />}
                <label className="block"><span className={rotulo}>Conta que paga</span>
                    <select className={campo} value={conta} onChange={e => setConta(e.target.value)}>
                        <option value="">Escolha...</option>
                        {contas.map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
                    </select></label>
                <div className="grid grid-cols-2 gap-3">
                    <label><span className={rotulo}>Data</span><input type="date" className={campo} value={data} onChange={e => setData(e.target.value)} /></label>
                    <label><span className={rotulo}>Valor pago (R$)</span><input type="text" inputMode="decimal" className={campo} value={texto} onChange={e => setTexto(e.target.value)} /></label>
                </div>
                {valor > 0 && resta > 0 && (
                    <label className="flex items-start gap-2 text-xs font-bold text-slate-700 cursor-pointer bg-orange-50 border border-orange-200 rounded-xl p-3">
                        <input type="checkbox" checked={rolar} onChange={e => setRolar(e.target.checked)} className="w-4 h-4 accent-emerald-600 shrink-0" />
                        <span>Passar os {formatMoney(resta)} que faltam para a fatura de {mesBR(mesSeguinte(mes))}</span>
                    </label>
                )}
                {resta < 0 && (
                    <p className="text-xs font-bold text-slate-700 bg-orange-50 border border-orange-200 rounded-xl p-3">O valor passa {formatMoney(-resta)} do saldo. Essa diferença será lançada como juros e encargos.</p>
                )}
                {erro && <p role="alert" className="text-xs font-bold text-red-600">{erro}</p>}
                <div className="space-y-1">
                    <button disabled={salvando || !contas.length} className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white p-3 rounded-xl font-black uppercase text-xs">{salvando ? 'Registrando...' : 'Registrar pagamento'}</button>
                    <button type="button" onClick={onClose} className="w-full text-slate-500 p-2 font-black uppercase text-xs">Cancelar</button>
                </div>
            </form>
        </div>
    );
}
