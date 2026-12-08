import React from 'react';
import { formatMoney } from '../../utils/finance';
import { numeroOrcamento } from '../../utils/orcamento';

const luminancia = (hex) => [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);

// Cor escolhida em Ajustes. Cores claras recebem texto escuro para continuar legíveis.
const paleta = (corLoja) => {
    const cor = /^#[0-9a-f]{6}$/i.test(corLoja || '') ? corLoja : '#0f766e';
    const clara = luminancia(cor) > 0.3;
    return { cor, suave: `${cor}14`, sobreCor: clara ? '#0f172a' : '#ffffff', texto: clara ? '#0f172a' : cor };
};

const telefone = (valor) => {
    const n = String(valor || '').replace(/[^0-9]/g, '').replace(/^55(?=[0-9]{10,11}$)/, '');
    return n.length === 10 || n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : valor;
};

const Dado = ({ rotulo, children, className = '' }) => (
    <div className={`min-w-0 ${className}`}>
        <span className="block text-xs text-slate-500">{rotulo}</span>
        <span className="block font-bold break-words">{children}</span>
    </div>
);

// O que o cliente recebe: nunca mostrar custo, margem ou taxa aqui
export default function FolhaOrcamento({ loja, numero, cliente, linhas, total, emissao, validade, observacoes }) {
    const { cor, suave, sobreCor, texto } = paleta(loja.corPrincipal);
    const contato = [telefone(loja.whatsapp || loja.telefone), loja.mostrarEndereco !== false && loja.endereco].filter(Boolean);
    const unidades = linhas.reduce((s, l) => s + l.qtd, 0);

    return (
        <div className="text-sm text-slate-900 space-y-6" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
            <div className="flex items-center gap-5">
                {loja.logoUrl && <img src={loja.logoUrl} alt={`Logo ${loja.nomeLoja}`} className="w-24 h-24 sm:w-32 sm:h-32 print:w-32 print:h-32 rounded-2xl object-contain shrink-0" />}
                <div className="min-w-0">
                    <span className="block text-2xl font-black" style={{ color: texto }}>Orçamento{numero && ` ${numeroOrcamento(numero)}`}</span>
                    <strong className="block text-base break-words">{loja.nomeLoja}</strong>
                    {contato.map(c => <span key={c} className="block text-slate-600 break-words">{c}</span>)}
                </div>
            </div>

            <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-xl p-4" style={{ backgroundColor: suave }}>
                {cliente.trim() && <Dado rotulo="Cliente" className="flex-1 basis-40">{cliente}</Dado>}
                <Dado rotulo="Data">{emissao}</Dado>
                {validade && <Dado rotulo="Válido até">{validade}</Dado>}
            </div>

            <div className="divide-y divide-slate-200">
                {linhas.map(l => (
                    <div key={l.id} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0 break-inside-avoid">
                        {l.foto && <img src={l.foto} alt="" className="w-20 h-20 sm:w-28 sm:h-28 print:w-28 print:h-28 rounded-xl object-cover shrink-0" />}
                        <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <strong className="block text-base font-black break-words">{l.nome}</strong>
                                    <span className="text-slate-600">{l.qtd} x {formatMoney(l.preco)}</span>
                                </div>
                                <strong className="text-base font-black tabular-nums shrink-0">{formatMoney(l.total)}</strong>
                            </div>
                            {l.tamanho && <Dado rotulo="Tamanho">{l.tamanho}</Dado>}
                            {l.composicao.length > 0 && (
                                <div>
                                    {l.qtd > 1 && <span className="block text-xs font-bold text-slate-600 mb-1">Em cada peça</span>}
                                    <div className="flex flex-wrap gap-x-6 gap-y-2">
                                        {l.composicao.map(c => <Dado key={c.rotulo} rotulo={c.rotulo}>{c.texto}</Dado>)}
                                    </div>
                                </div>
                            )}
                            {l.desenho && <img src={l.desenho} alt={`Desenho com as medidas: ${l.tamanho}`} className="w-72 max-w-full" />}
                        </div>
                    </div>
                ))}
            </div>

            <div className="break-inside-avoid space-y-5">
                <div className="flex items-center justify-between gap-4 rounded-xl px-5 py-4" style={{ backgroundColor: cor, color: sobreCor }}>
                    <span className="text-base font-bold">Total <span className="font-medium">({unidades} {unidades === 1 ? 'peça' : 'peças'})</span></span>
                    <strong className="text-2xl font-black tabular-nums">{formatMoney(total)}</strong>
                </div>
                {observacoes.trim() && (
                    <div>
                        <strong className="block mb-1">Observações</strong>
                        <p className="text-slate-700 whitespace-pre-wrap break-words">{observacoes}</p>
                    </div>
                )}
            </div>
        </div>
    );
}
