import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../firebase';
import Icon from './Icon';
import { formatMoney } from '../utils/finance';
import { colunaSugerida, lancamentoNoCaixa, limitesDoDia, pedidosParaCaixa } from '../utils/pedidosCaixa';

const dataBr = (d) => d.split('-').reverse().join('/');
const FECHADO = 'O caixa deste dia já foi fechado. Clique em "Fechado (Reabrir)" na linha do dia e puxe os pedidos de novo.';

/** Leva os pedidos do dia (Gestão de Pedidos) para o caixa diário, uma vez cada. */
export default function PuxarPedidos({ donoUid, dia, paymentMethods, onClose }) {
    const base = `artifacts/tribo-burger-financeiro/users/${donoUid}`;
    const [dados, setDados] = useState(null); // { grupos, lancados }
    const [escolha, setEscolha] = useState({});
    const [aberto, setAberto] = useState(null);
    const [erro, setErro] = useState('');
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        let vivo = true;
        const [ini, fim] = limitesDoDia(dia);
        Promise.all([
            db.collection(`${base}/orders`).where('createdAt', '>=', ini).where('createdAt', '<', fim).get(),
            db.doc(`${base}/dailyRecords/${dia}`).get(),
            db.doc(`${base}/settings/mapaFormasPedidos`).get(),
        ]).then(([pedidos, registro, mapa]) => {
            if (!vivo) return;
            const r = pedidosParaCaixa(pedidos.docs.map(d => ({ ...d.data(), id: d.id })), dia, registro.data()?.pedidosLancados);
            const salvo = mapa.data()?.formas || {};
            setEscolha(Object.fromEntries(r.grupos.map(g => [g.forma, colunaSugerida(g.forma, paymentMethods, salvo)])));
            setDados(r);
            if (registro.data()?.isLaunched) setErro(FECHADO);
        }).catch(err => { console.error(err); if (vivo) setErro('Não foi possível buscar os pedidos. Tente de novo.'); });
        return () => { vivo = false; };
    }, [base, dia, paymentMethods]);

    useEffect(() => {
        const tecla = (e) => e.key === 'Escape' && !salvando && onClose();
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onClose, salvando]);

    const escolhidos = dados ? dados.grupos.filter(g => escolha[g.forma]) : [];
    const totalEscolhido = escolhidos.reduce((s, g) => s + g.total, 0);
    const qtdEscolhida = escolhidos.reduce((s, g) => s + g.pedidos.length, 0);

    // Relê o caixa na hora de gravar: se outra pessoa lançou algum pedido nesse meio tempo, ele não entra de novo
    const lancar = async () => {
        setSalvando(true); setErro('');
        const diaRef = db.doc(`${base}/dailyRecords/${dia}`);
        try {
            await db.runTransaction(async (t) => {
                const atual = (await t.get(diaRef)).data() || {};
                if (atual.isLaunched) throw new Error('fechado');
                const ja = atual.pedidosLancados || {};
                const grupos = escolhidos.map(g => {
                    const pedidos = g.pedidos.filter(p => !ja[p.id]);
                    return { ...g, pedidos, total: pedidos.reduce((s, p) => s + p.valor, 0) };
                }).filter(g => g.pedidos.length);
                const { qtd, ...gravar } = lancamentoNoCaixa(atual, grupos, escolha);
                if (!qtd) return;
                t.set(diaRef, gravar, { merge: true });
                t.set(db.doc(`${base}/settings/mapaFormasPedidos`), { formas: Object.fromEntries(escolhidos.map(g => [g.forma, escolha[g.forma]])) }, { merge: true });
            });
            onClose();
        } catch (err) {
            console.error(err);
            setErro(err.message === 'fechado' ? FECHADO : 'Não foi possível lançar no caixa. Tente de novo.');
            setSalvando(false);
        }
    };

    const titulo = `Pedidos de ${dataBr(dia)}`;
    return createPortal(
        <div className="fixed inset-0 z-[999] bg-slate-900/70 flex items-center justify-center p-4 print:hidden" onClick={() => !salvando && onClose()}>
            <div role="dialog" aria-modal="true" aria-label={titulo} onClick={e => e.stopPropagation()}
                className="bg-white text-slate-700 rounded-2xl shadow-xl w-full max-w-lg max-h-full overflow-y-auto">
                <div className="p-5 border-b border-slate-200 flex items-start gap-3">
                    <div className="flex-1">
                        <h2 className="text-lg font-black text-slate-900">{titulo}</h2>
                        <p className="text-sm text-slate-500">Pedidos da Gestão de Pedidos, menos orçamentos e cancelados. O valor inclui o frete.</p>
                    </div>
                    <button type="button" onClick={onClose} disabled={salvando} aria-label="Fechar" className="p-1 text-slate-400 hover:text-slate-700"><Icon name="x" size={20} /></button>
                </div>

                <div className="p-5 space-y-4">
                    {!dados && !erro && <p className="text-sm font-bold text-slate-500">Buscando pedidos...</p>}

                    {dados && !dados.grupos.length && (
                        <p className="text-sm font-bold text-slate-600">
                            {dados.lancados ? `Os ${dados.lancados === 1 ? 'pedido' : `${dados.lancados} pedidos`} deste dia já ${dados.lancados === 1 ? 'está' : 'estão'} no caixa.` : 'Nenhum pedido neste dia.'}
                        </p>
                    )}

                    {dados?.grupos.map(g => (
                        <div key={g.forma} className="border border-slate-200 rounded-xl p-4 space-y-3">
                            <div className="flex items-center justify-between gap-3">
                                <button type="button" onClick={() => setAberto(aberto === g.forma ? null : g.forma)} aria-expanded={aberto === g.forma} className="text-left text-sm font-black text-slate-900 flex items-center gap-1.5">
                                    <Icon name={aberto === g.forma ? 'chevron-up' : 'chevron-down'} size={16} className="text-slate-400" />
                                    {g.forma} <span className="font-bold text-slate-500">({g.pedidos.length} {g.pedidos.length === 1 ? 'pedido' : 'pedidos'})</span>
                                </button>
                                <strong className="text-sm text-emerald-700 tabular-nums">{formatMoney(g.total)}</strong>
                            </div>
                            {aberto === g.forma && (
                                <ul className="text-sm space-y-1 bg-slate-50 rounded-lg p-3">
                                    {g.pedidos.map(p => (
                                        <li key={p.id} className="flex justify-between gap-3"><span>{p.numero && `#${p.numero} `}{p.cliente}</span><span className="tabular-nums">{formatMoney(p.valor)}</span></li>
                                    ))}
                                </ul>
                            )}
                            <label className="block">
                                <span className="text-xs font-bold text-slate-600">Lançar na coluna</span>
                                <select value={escolha[g.forma] || ''} onChange={e => setEscolha({ ...escolha, [g.forma]: e.target.value })}
                                    className={`w-full mt-1 p-2.5 bg-white border rounded-xl text-sm font-bold outline-none ${escolha[g.forma] ? 'border-slate-300' : 'border-amber-400'}`}>
                                    <option value="">Não lançar agora</option>
                                    {paymentMethods.map(m => <option key={m.id} value={m.id}>{m.name}{m.maquina ? ` (${m.maquina})` : ''}</option>)}
                                </select>
                            </label>
                        </div>
                    ))}

                    {dados?.grupos.length > 0 && dados.lancados > 0 && <p className="text-sm text-slate-500">Outros {dados.lancados} {dados.lancados === 1 ? 'pedido deste dia já está' : 'pedidos deste dia já estão'} no caixa e não entram de novo.</p>}
                    {erro && <p role="alert" className="text-sm font-bold text-red-700">{erro}</p>}

                    {dados?.grupos.length > 0 && erro !== FECHADO && (
                        <button type="button" onClick={lancar} disabled={salvando || !qtdEscolhida}
                            className="w-full p-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-black rounded-xl flex items-center justify-center gap-2">
                            <Icon name="check-circle" size={18} />
                            {salvando ? 'Lançando...' : qtdEscolhida ? `Lançar ${qtdEscolhida} ${qtdEscolhida === 1 ? 'pedido' : 'pedidos'} no caixa: ${formatMoney(totalEscolhido)}` : 'Escolha a coluna de cada forma'}
                        </button>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
