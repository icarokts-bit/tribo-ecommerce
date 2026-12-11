import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { SemConta } from '../../components/ContasCartoes';
import { p, formatMoney } from '../../utils/finance';

function Saldos({ accounts, transactions, getEffectiveStatus }) {
    
    // 1. Limpa os duplicados "fantasmas" da base de dados antes de processar
    const uniqueAccounts = useMemo(() => {
        const map = new Map();
        (accounts || []).forEach(acc => {
            if (acc.name && !map.has(acc.name.trim().toLowerCase())) {
                map.set(acc.name.trim().toLowerCase(), acc);
            }
        });
        return Array.from(map.values());
    }, [accounts]);

    // 2. Calcula os saldos unificando nomes maiúsculos/minúsculos (Normalização Forte)
    const accountBalances = useMemo(() => {
        const bal = {}; 
        
        // Inicializa as contas
        uniqueAccounts.forEach(a => {
            const key = a.name.trim().toLowerCase();
            bal[key] = p(a.saldoInicial);
        });
        
        // Soma todos os lançamentos ignorando maiúsculas e espaços extras
        transactions.forEach(t => {
            if (getEffectiveStatus(t) === 'pago') {
                const amt = p(t.amount);
                
                if (t.account) {
                    const accKey = String(t.account).trim().toLowerCase();
                    if (t.type === 'entrada') bal[accKey] = (bal[accKey] || 0) + amt;
                    else if (t.type === 'saida') bal[accKey] = (bal[accKey] || 0) - amt;
                    else if (t.type === 'transferencia') bal[accKey] = (bal[accKey] || 0) - amt; 
                }
                
                if (t.type === 'transferencia' && t.destinationAccount) {
                    const destKey = String(t.destinationAccount).trim().toLowerCase();
                    bal[destKey] = (bal[destKey] || 0) + amt; 
                }
            }
        });
        return bal;
    }, [transactions, uniqueAccounts, getEffectiveStatus]);

    // 3. Calcula o património total usando a chave normalizada
    const totalPatrimony = useMemo(() => 
        uniqueAccounts.filter(a => a.type === 'corrente')
        .reduce((acc, a) => acc + (accountBalances[(a.name||'').trim().toLowerCase()] || 0), 0)
    , [uniqueAccounts, accountBalances]);

    const contas = uniqueAccounts.filter(a => a.type === 'corrente');
    const ehPrincipal = (a) => ['MERCADO PAGO', 'C6 BANK', 'IFOOD', 'CAIXA LOJA'].includes(a.name.trim().toUpperCase());
    const ehReserva = (a) => !ehPrincipal(a) && ['FUNDO', 'APLICAÇÃO', 'APLICACAO', 'INVESTIMENTO', 'RESERVA', 'POUPANÇA', 'POUPANCA'].some(k => a.name.toUpperCase().includes(k));
    const grupos = [
        { titulo: 'Contas Principais', icone: 'star', corIcone: 'text-[#D97757]', borda: 'border-[#F27A18] bg-orange-50/30', corValor: 'text-slate-900', contas: contas.filter(ehPrincipal) },
        { titulo: 'Fundos & Aplicações', icone: 'trending-up', corIcone: 'text-emerald-600', borda: 'border-emerald-500 bg-emerald-50/20', corValor: 'text-emerald-700', contas: contas.filter(ehReserva) },
        { titulo: 'Contas', icone: 'wallet', corIcone: 'text-slate-500', borda: 'border-[#1A202C]', corValor: 'text-slate-800', contas: contas.filter(a => !ehPrincipal(a) && !ehReserva(a)) },
    ];

    return (
        <div className="space-y-4 fade-in">
            <div className="stat-banner !border-black !bg-[#D97757] p-5 rounded-xl text-center"><p className="font-black uppercase tracking-wider mb-1 text-white opacity-80">Patrimônio Líquido Disponível em Caixa</p><h3 className="text-3xl font-black text-white">{formatMoney(totalPatrimony)}</h3></div>
            
            <div className="flex justify-end">
                <Link to="/admin/ajustes?aba=financeiro" className="text-[11px] font-black uppercase text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 hover:bg-slate-50 flex items-center gap-1.5"><Icon name="settings" size={13} /> Contas e cartões</Link>
            </div>
            {contas.length === 0 && <SemConta />}

            {grupos.filter(g => g.contas.length > 0).map(g => (
                <div key={g.titulo} className="space-y-3">
                    <h2 className="font-black uppercase text-slate-800 border-b-2 pb-1.5 flex items-center gap-1.5"><Icon name={g.icone} size={14} className={g.corIcone} /> {g.titulo}</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {g.contas.map(acc => {
                            const bal = accountBalances[acc.name.trim().toLowerCase()] || 0;
                            return (
                                <div key={acc.id || acc.name} className={`glass-card p-4 rounded-xl border-l-4 flex flex-col justify-center items-center ${g.borda}`}>
                                    <span className="font-black text-slate-500 uppercase tracking-widest text-[9px]">{acc.name}</span>
                                    <h3 className={`text-lg font-black mt-1 ${bal >= 0 ? g.corValor : 'text-red-500'}`}>{formatMoney(bal)}</h3>
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
}

export default Saldos;