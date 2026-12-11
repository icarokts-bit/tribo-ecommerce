import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { SemConta } from '../../components/ContasCartoes';
import PagarFatura from '../../components/PagarFatura';
import { db } from '../../firebase';
import { p, formatMoney, safeDateDisplay } from '../../utils/finance';
import { ehCartao, mesBR, lerFatura, dividaDoCartao } from '../../utils/cartao';

function Cartoes({ accounts = [], transactions = [], filterMonth, donoUid }) {
    const [pagando, setPagando] = useState(null);
    const cartoes = accounts.filter(ehCartao);

    // O pagamento gera 2 a 4 lançamentos com o mesmo baixaId: desfazer apaga todos
    const desfazer = async (baixaId) => {
        const itens = transactions.filter(t => t.baixaId === baixaId);
        if (!window.confirm('Desfazer este pagamento? O valor volta para a conta e a fatura fica em aberto de novo.')) return;
        try {
            const lote = db.batch();
            itens.forEach(t => lote.delete(db.doc(`artifacts/tribo-burger-financeiro/users/${donoUid}/transactions/${t.id}`)));
            await lote.commit();
        } catch (err) { alert('Erro ao desfazer: ' + err.message); }
    };

    if (cartoes.length === 0) return (
        <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-slate-300 space-y-3">
            <Icon name="credit-card" size={24} className="mx-auto text-slate-300" />
            <SemConta texto="Nenhum cartão de crédito cadastrado." className="inline-block" />
        </div>
    );

    return (
        <div className="space-y-4 fade-in">
            <div className="flex justify-end">
                <Link to="/admin/ajustes?aba=financeiro" className="text-[11px] font-black uppercase text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50 flex items-center gap-1.5"><Icon name="settings" size={13} /> Contas e cartões</Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                {cartoes.map(cartao => {
                    const f = lerFatura(cartao, transactions, filterMonth);
                    const divida = dividaDoCartao(cartao, transactions);
                    const parcial = f.quitada && f.rolado > 0;
                    const situacao = f.total <= 0 ? null : parcial ? ['Parcial', 'bg-orange-500 text-white'] : f.quitada ? ['Paga', 'bg-emerald-500 text-white'] : ['Aberta', 'bg-orange-100 text-orange-700 border border-orange-200'];
                    const baixas = [...new Map(f.baixas.filter(t => !(t.description || '').includes('Rolagem')).map(t => [t.baixaId || t.id, t])).values()];

                    return (
                        <div key={cartao.id} className={`rounded-xl border p-4 shadow-sm flex flex-col ${parcial ? 'bg-orange-50/30 border-orange-200' : f.quitada ? 'bg-emerald-50/30 border-emerald-200' : 'bg-white border-slate-200'}`}>
                            <div className="border-b border-slate-200 pb-3 mb-3">
                                <div className="flex justify-between items-start gap-2">
                                    <div className="min-w-0">
                                        <h3 className="font-black text-slate-800 uppercase text-[12px] flex items-center gap-1.5"><Icon name="credit-card" size={13} className="text-slate-400 shrink-0" /> <span className="truncate">{cartao.name}</span></h3>
                                        <p className="text-[10px] font-bold text-slate-500 mt-0.5">Fatura {mesBR(filterMonth)} · Vence {safeDateDisplay(f.vencimento)}</p>
                                    </div>
                                    {situacao && <span className={`text-[9px] font-black uppercase px-2 py-1 rounded shrink-0 ${situacao[1]}`}>{situacao[0]}</span>}
                                </div>
                                <p className="text-2xl font-black leading-none text-slate-900 mt-3">{formatMoney(f.total)}</p>
                                {(f.pago > 0 || f.rolado > 0) && (
                                    <p className="text-[10px] font-bold text-slate-600 mt-2">
                                        Pago {formatMoney(f.pago)}
                                        {f.rolado > 0 && ` · Passou para a próxima ${formatMoney(f.rolado)}`}
                                        {!f.quitada && f.saldo > 0 && ` · Falta ${formatMoney(f.saldo)}`}
                                    </p>
                                )}
                                <p className="text-[10px] font-bold text-slate-500 mt-1">
                                    Em aberto no cartão, com as próximas parcelas: {formatMoney(divida)}
                                    {p(cartao.limite) > 0 && ` · Limite livre: ${formatMoney(p(cartao.limite) - divida)}`}
                                </p>
                            </div>

                            {f.total > 0 && !f.quitada && (
                                <button type="button" onClick={() => setPagando({ cartao, saldo: f.saldo })}
                                    className="w-full mb-3 bg-slate-900 text-white px-3 py-2.5 rounded-lg font-black uppercase text-[11px] hover:bg-black flex items-center justify-center gap-2">
                                    <Icon name="check-circle" size={14} /> Pagar fatura
                                </button>
                            )}

                            {baixas.map(t => (
                                <div key={t.id} className="flex items-center justify-between gap-2 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2 mb-2">
                                    <span>Pago em {safeDateDisplay(t.date)}: {formatMoney(p(t.amount))}</span>
                                    {t.baixaId && <button type="button" onClick={() => desfazer(t.baixaId)} className="font-black underline">Desfazer</button>}
                                </div>
                            ))}

                            <h4 className="text-[10px] font-black uppercase text-slate-500 mb-2">Compras</h4>
                            {f.compras.length === 0 ? <p className="text-[11px] font-bold text-slate-400 text-center p-4 bg-slate-50 rounded-lg border border-dashed border-slate-200">Nenhuma compra nesta fatura</p> : (
                                <ul className="max-h-64 overflow-y-auto pr-1 space-y-1.5 custom-scrollbar">
                                    {f.compras.map(t => (
                                        <li key={t.id} className={`flex justify-between items-center gap-2 p-2.5 rounded-lg border ${t.category === 'Fatura Rolada' ? 'bg-orange-50 border-orange-200' : 'bg-slate-50 border-slate-100'}`}>
                                            <div className="min-w-0">
                                                <p className="text-[11px] font-black text-slate-700 truncate" title={t.description}>{t.description}</p>
                                                <p className="text-[9px] font-bold text-slate-500 truncate">{safeDateDisplay(t.date)}{t.category ? ` · ${t.category}` : ''}</p>
                                            </div>
                                            <span className={`text-[11px] font-black whitespace-nowrap ${t.type === 'entrada' ? 'text-emerald-600' : 'text-slate-800'}`}>{t.type === 'entrada' ? '-' : ''}{formatMoney(p(t.amount))}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </div>
            {pagando && <PagarFatura {...pagando} mes={filterMonth} accounts={accounts} donoUid={donoUid} onClose={() => setPagando(null)} />}
        </div>
    );
}

export default Cartoes;
