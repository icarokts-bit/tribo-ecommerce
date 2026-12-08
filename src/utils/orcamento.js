// Datas do orçamento ficam como 'AAAA-MM-DD' no horário local: vencer é comparar textos.
export const dataLocal = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');

export const dataBr = (iso) => (iso || '').split('-').reverse().join('/');

/** Data de validade. Vazio quando o orçamento não tem prazo. */
export const validoAte = (dias, hoje = new Date()) => {
    const n = Math.min(3650, Math.floor(dias));
    return n >= 1 ? dataLocal(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + n)) : '';
};

export const numeroOrcamento = (n) => String(n).padStart(4, '0');

/** Só vence o que ainda está em aberto: aprovado e recusado já foram resolvidos. */
export function situacao(orc, hoje = dataLocal()) {
    if (orc.status === 'aprovado') return { chave: 'aprovado', texto: 'Aprovado' };
    if (orc.status === 'recusado') return { chave: 'recusado', texto: 'Recusado' };
    if (!orc.validoAte) return { chave: 'aberto', texto: 'Em aberto' };
    const faltam = Math.round((Date.parse(orc.validoAte) - Date.parse(hoje)) / 86400000);
    if (faltam < 0) return { chave: 'vencido', texto: faltam === -1 ? 'Venceu ontem' : `Venceu há ${-faltam} dias` };
    if (faltam > 3) return { chave: 'aberto', texto: 'Em aberto' };
    return { chave: 'aberto', perto: true, texto: ['Vence hoje', 'Vence amanhã'][faltam] || `Vence em ${faltam} dias` };
}
