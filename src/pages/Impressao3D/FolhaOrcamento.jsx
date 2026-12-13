import React from 'react';
import { Dado } from '../../components/Impressao';
import { formatMoney } from '../../utils/finance';
import { formatarTelefone, paleta } from '../../utils/loja';
import { numeroOrcamento } from '../../utils/orcamento';

// O que o cliente recebe: nunca mostrar custo, margem ou taxa aqui
export default function FolhaOrcamento({ loja, numero, cliente, linhas, total, emissao, validade, observacoes }) {
    const { cor, suave, sobreCor, texto } = paleta(loja.corPrincipal);
    const contato = [formatarTelefone(loja.whatsapp || loja.telefone), loja.mostrarEndereco !== false && loja.endereco].filter(Boolean);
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
                            {l.faixas?.length > 0 && (
                                <div>
                                    <span className="block text-xs font-bold text-slate-600 mb-1">Preço por quantidade</span>
                                    <div className="flex flex-wrap gap-2">
                                        {l.faixas.map(f => {
                                            const aqui = l.qtd >= f.de && (f.ate === null || l.qtd <= f.ate);
                                            return (
                                                <span key={f.de} className="rounded-lg border px-2.5 py-1 text-xs tabular-nums" style={aqui ? { borderColor: cor, backgroundColor: suave } : { borderColor: '#e2e8f0' }}>
                                                    <span className="text-slate-600">{f.rotulo}</span> <strong className="font-black">{formatMoney(f.preco)}</strong>
                                                </span>
                                            );
                                        })}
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
