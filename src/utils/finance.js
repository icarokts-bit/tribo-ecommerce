// Com vírgula, o ponto é separador de milhar: '1.234,56' = 1234.56
export function p(v) {
    const s = String(v || 0);
    return parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0;
}

export function formatMoney(v) { 
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0); 
}

export const isInvoicePayment = (t) => t && ((t.description || "").toLowerCase().includes("fatura") || (t.category || "").toLowerCase().includes("fatura"));

export const getTxMonth = (t) => t ? (t.clearanceDate || t.date || '').slice(0, 7) : '';

export const getTransactionDates = (t) => t ? { 
    clearanceDate: t.clearanceDate || t.date || '', 
    // Usa o Vencimento para compras NOVAS, mas respeita o histórico antigo para não misturar:
    billingMonth: t.billingMonth || (t.clearanceDate ? t.clearanceDate.slice(0, 7) : (t.date ? t.date.slice(0, 7) : '')) 
} : { clearanceDate: '', billingMonth: '' };

export const safeDateDisplay = (dateStr) => dateStr ? dateStr.split('-').reverse().join('/') : "--/--/----";

// ==========================================
// DATAS (sempre no fuso local, formato AAAA-MM-DD)
// ==========================================
const fmtData = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseData = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

export const getLocalDateStr = () => fmtData(new Date());
export const getLocalMonthStr = () => getLocalDateStr().slice(0, 7);

// Próximo dia útil (pula sábado e domingo)
export const getNextBusinessDay = (dateStr) => {
    const d = parseData(dateStr);
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 6) d.setDate(d.getDate() + 2);
    else if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    return fmtData(d);
};

// Repasse semanal: fecha no dia closeDay e paga no dia payDay seguinte (0 = domingo)
export const getNextWeeklyDate = (dateStr, closeDay, payDay) => {
    const d = parseData(dateStr);
    const ateFechar = (Number(closeDay) - d.getDay() + 7) % 7;
    let ateDepositar = (Number(payDay) - Number(closeDay) + 7) % 7;
    if (ateDepositar === 0) ateDepositar = 7;
    d.setDate(d.getDate() + ateFechar + ateDepositar);
    return fmtData(d);
};

// Data em que o dinheiro da venda cai na conta, conforme a forma de recebimento
export const calcularDataRecebimento = (dateStr, m) => {
    if (m.settlementType === 'next_business_day') return getNextBusinessDay(dateStr);
    if (m.settlementType === 'weekly') return getNextWeeklyDate(dateStr, m.closeDay, m.payDay);
    if (m.settlementType === 'monthly') {
        const [y, mes] = dateStr.split('-').map(Number);
        const proxMes = mes === 12 ? 1 : mes + 1;
        const ano = mes === 12 ? y + 1 : y;
        const dia = Math.min(Number(m.payDay) || 10, new Date(ano, proxMes, 0).getDate());
        return `${ano}-${String(proxMes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
    }
    if (Number(m.delay) > 0) {
        const d = parseData(dateStr);
        d.setDate(d.getDate() + Number(m.delay));
        return fmtData(d);
    }
    return dateStr;
};
