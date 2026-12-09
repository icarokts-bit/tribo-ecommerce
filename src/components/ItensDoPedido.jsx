import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import Icon from './Icon';
import { formatMoney } from '../utils/finance';
import { ilustrarItens } from '../utils/itensPedido';

/** Itens do pedido com foto e, para peças do módulo 3D, o desenho com as medidas. Clique amplia. */
export default function ItensDoPedido({ pedido, catalogo, pecas, donoUid }) {
    const [orcamento, setOrcamento] = useState(null);
    const [ampliada, setAmpliada] = useState(null);

    // Pedidos lançados de um orçamento 3D antes de os itens guardarem a peça: a peça vem do orçamento
    const idOrcamento = pedido.orcamentoId;
    const precisaOrcamento = idOrcamento && (pedido.items || pedido.itens || []).some(i => !i.pecaId);
    useEffect(() => {
        if (!precisaOrcamento || !donoUid) return;
        let vivo = true;
        db.doc(`artifacts/tribo-burger-financeiro/users/${donoUid}/modulo_custos3d/${idOrcamento}`).get()
            .then(d => vivo && setOrcamento(d.data() || null))
            .catch(() => {});
        return () => { vivo = false; };
    }, [precisaOrcamento, idOrcamento, donoUid]);

    useEffect(() => {
        if (!ampliada) return;
        const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setAmpliada(null); } };
        window.addEventListener('keydown', tecla, true);
        return () => window.removeEventListener('keydown', tecla, true);
    }, [ampliada]);

    const itens = ilustrarItens(pedido, { catalogo, pecas, orcamento });
    if (!itens.length) return null;

    return (
        <div>
            <span className="text-xs font-black uppercase text-slate-400 block mb-2">Itens do pedido</span>
            <ul className="space-y-3">
                {itens.map(it => (
                    <li key={it.chave} className="border border-slate-200 rounded-xl p-3 space-y-3">
                        <div className="flex gap-3 items-center">
                            {it.foto ? (
                                <button type="button" onClick={() => setAmpliada({ src: it.foto, alt: `Foto de ${it.nome}` })} title="Ampliar foto"
                                    className="w-20 h-20 shrink-0 rounded-lg border border-slate-200 overflow-hidden bg-slate-50 cursor-zoom-in">
                                    <img src={it.foto} alt={`Foto de ${it.nome}`} className="w-full h-full object-cover" />
                                </button>
                            ) : (
                                <span className="w-20 h-20 shrink-0 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-300"><Icon name="image" size={24} /></span>
                            )}
                            <div className="flex-1 min-w-0">
                                <p className="font-black text-slate-900 break-words">{it.nome}</p>
                                <p className="font-bold text-slate-500">{it.qtd} × {formatMoney(it.preco)}</p>
                                {it.tamanho && <p className="mt-1 inline-block bg-slate-100 text-slate-700 rounded-md px-2 py-0.5 text-xs font-bold">{it.tamanho}</p>}
                            </div>
                            <strong className="font-black text-slate-900 tabular-nums self-start">{formatMoney(it.total)}</strong>
                        </div>
                        {it.desenho && (
                            <button type="button" onClick={() => setAmpliada({ src: it.desenho, alt: `Desenho com medidas de ${it.nome}` })} title="Ampliar desenho"
                                className="block w-full max-w-xs mx-auto rounded-lg border border-slate-200 overflow-hidden bg-white cursor-zoom-in">
                                <img src={it.desenho} alt={`Desenho com medidas de ${it.nome}`} className="w-full" />
                            </button>
                        )}
                    </li>
                ))}
            </ul>

            {ampliada && (
                <div className="fixed inset-0 z-[200] bg-slate-900/85 flex items-center justify-center p-4 cursor-zoom-out" onClick={() => setAmpliada(null)}>
                    <img src={ampliada.src} alt={ampliada.alt} className="max-w-full max-h-full rounded-xl bg-white shadow-2xl" />
                    <button type="button" onClick={() => setAmpliada(null)} aria-label="Fechar imagem" className="absolute top-4 right-4 p-2 rounded-full bg-white/90 text-slate-700"><Icon name="x" size={20} /></button>
                </div>
            )}
        </div>
    );
}
