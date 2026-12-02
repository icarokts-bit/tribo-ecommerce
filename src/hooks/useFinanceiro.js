import { useEffect, useMemo, useState } from 'react';
import firebase from 'firebase/compat/app';
import { db } from '../firebase';
import { p, getTxMonth, isInvoicePayment } from '../utils/finance';

// Usadas enquanto a loja não cadastrou as próprias formas de recebimento
export const FORMAS_RECEBIMENTO_PADRAO = [
    { id: 'dinheiro', name: 'Dinheiro', settlementType: 'immediate', feeType: 'none', tax: 0, delay: 0 },
    { id: 'pix', name: 'PIX Físico', settlementType: 'immediate', feeType: 'none', tax: 0, delay: 0 },
    { id: 'pixOnline', name: 'PIX Online', settlementType: 'immediate', feeType: 'percent', tax: 0, delay: 0 },
    { id: 'debito', name: 'Débito', settlementType: 'next_business_day', feeType: 'percent', tax: 0, delay: 1 },
    { id: 'credito', name: 'Crédito', settlementType: 'monthly', payDay: 10, feeType: 'percent', tax: 0, delay: 30 },
];

const totalDoDia = (registro, formas) => formas.reduce((s, f) => s + p(registro?.[f.id]), 0);

/**
 * Caixa diário e indicadores do mês (portado do sistema original).
 * dailyRecords/{AAAA-MM-DD} guarda os valores do dia por forma de recebimento.
 */
export default function useFinanceiro({ donoUid, filterMonth, cmvSettings = {}, transactions = [] }) {
    const [dailyRecords, setDailyRecords] = useState({});
    const [paymentMethods, setPaymentMethods] = useState(FORMAS_RECEBIMENTO_PADRAO);
    const ano = (filterMonth || '').slice(0, 4);

    useEffect(() => {
        if (!donoUid) return;
        return db.doc(`artifacts/tribo-burger-financeiro/users/${donoUid}/settings/paymentMethods`).onSnapshot(s => {
            const metodos = s.exists ? s.data().methods : null;
            setPaymentMethods(Array.isArray(metodos) && metodos.length ? metodos : FORMAS_RECEBIMENTO_PADRAO);
        }, err => console.error('Erro ao ler formas de recebimento:', err));
    }, [donoUid]);

    // Carrega o ano inteiro do mês filtrado (o id do documento é a data)
    useEffect(() => {
        if (!donoUid || !ano) return;
        const id = firebase.firestore.FieldPath.documentId();
        return db.collection(`artifacts/tribo-burger-financeiro/users/${donoUid}/dailyRecords`)
            .where(id, '>=', `${ano}-01-01`)
            .where(id, '<=', `${ano}-12-31`)
            .onSnapshot(s => {
                const r = {};
                s.docs.forEach(d => { r[d.id] = d.data(); });
                setDailyRecords(r);
            }, err => console.error('Erro ao ler caixa diário:', err));
    }, [donoUid, ano]);

    const salesDays = useMemo(
        () => Object.keys(dailyRecords).filter(d => d.startsWith(filterMonth)).sort((a, b) => b.localeCompare(a)),
        [dailyRecords, filterMonth]
    );

    const stats = useMemo(() => {
        let rb = 0, autoCardFees = 0, totalPedidos = 0, diasAtivos = 0;
        const somaDiaSemana = [0, 0, 0, 0, 0, 0, 0], contaDiaSemana = [0, 0, 0, 0, 0, 0, 0];

        salesDays.forEach(d => {
            const r = dailyRecords[d];
            const total = totalDoDia(r, paymentMethods);
            rb += total;
            totalPedidos += p(r.qtdPedidos);
            if (total > 0) {
                diasAtivos++;
                const [y, m, dia] = d.split('-').map(Number);
                const wd = new Date(y, m - 1, dia).getDay();
                somaDiaSemana[wd] += total;
                contaDiaSemana[wd]++;
            }
            if (cmvSettings?.autoFeeVendas !== false) {
                paymentMethods.forEach(f => {
                    if (f.feeType === 'percent' && p(f.tax) > 0) autoCardFees += p(r[f.id]) * (p(f.tax) / 100);
                });
            }
        });

        const catCosts = {};
        if (autoCardFees > 0) catCosts['Taxas de Cartão (Auto Vendas)'] = autoCardFees;
        transactions.forEach(t => {
            if (getTxMonth(t) === filterMonth && !isInvoicePayment(t) && t.type === 'saida') {
                catCosts[t.category] = (catCosts[t.category] || 0) + p(t.amount);
            }
        });
        const custos = Object.values(catCosts).reduce((a, b) => a + b, 0);

        const [y, m] = (filterMonth || '2000-01').split('-').map(Number);
        const diasNoMes = new Date(y, m, 0).getDate();
        const diasUteis = cmvSettings?.workingDays?.length ? cmvSettings.workingDays : [0, 1, 2, 3, 4, 5, 6];
        let diasOperacaoMes = 0;
        for (let i = 1; i <= diasNoMes; i++) if (diasUteis.includes(new Date(y, m - 1, i).getDay())) diasOperacaoMes++;

        const nomes = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
        const weekdayAverages = nomes
            .map((name, wd) => ({ name, avg: contaDiaSemana[wd] ? somaDiaSemana[wd] / contaDiaSemana[wd] : 0, count: contaDiaSemana[wd] }))
            .filter(x => x.avg > 0)
            .sort((a, b) => b.avg - a.avg);

        return {
            rb, catCosts, lucro: rb - custos, autoCardFees, diasAtivos, totalPedidos,
            ticketDiario: diasAtivos ? rb / diasAtivos : 0,
            ticketPedido: totalPedidos ? rb / totalPedidos : 0,
            projecaoMensal: diasAtivos ? (rb / diasAtivos) * diasOperacaoMes : 0,
            weekdayAverages,
        };
    }, [salesDays, dailyRecords, paymentMethods, transactions, filterMonth, cmvSettings]);

    const columnTotals = useMemo(() => {
        const t = { totalDia: 0, pedidos: 0, taxaEntrega: 0, motoboy: 0 };
        paymentMethods.forEach(f => { t[f.id] = 0; });
        salesDays.forEach(d => {
            const r = dailyRecords[d] || {};
            t.totalDia += totalDoDia(r, paymentMethods);
            t.pedidos += p(r.qtdPedidos);
            t.taxaEntrega += p(r.taxaEntrega);
            t.motoboy += p(r.motoboy);
            paymentMethods.forEach(f => { t[f.id] += p(r[f.id]); });
        });
        return t;
    }, [salesDays, dailyRecords, paymentMethods]);

    return { dailyRecords, paymentMethods, salesDays, stats, columnTotals };
}
