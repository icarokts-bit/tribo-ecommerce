import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { formatMoney } from '../utils/finance';

/** Itens com foto e, para peças do módulo 3D, o desenho com as medidas. Clique amplia. */
export default function ItensDoPedido({ itens }) {
    const [ampliada, setAmpliada] = useState(null);

    useEffect(() => {
        if (!ampliada) return;
        const tecla = (e) => e.key === 'Escape' && setAmpliada(null);
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [ampliada]);

    return (
        <>
            <ul className="divide-y divide-slate-200">
                {itens.map(it => (
                    <li key={it.chave} className="flex flex-wrap items-start gap-4 py-4 first:pt-0 last:pb-0">
                        {it.foto ? (
                            <button type="button" onClick={() => setAmpliada({ src: it.foto, alt: `Foto de ${it.nome}` })} title="Ampliar foto"
                                className="w-24 h-24 shrink-0 rounded-xl border border-slate-200 overflow-hidden bg-slate-50 cursor-zoom-in">
                                <img src={it.foto} alt={`Foto de ${it.nome}`} className="w-full h-full object-cover" />
                            </button>
                        ) : (
                            <span className="w-24 h-24 shrink-0 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-300"><Icon name="image" size={28} /></span>
                        )}
                        <div className="flex-1 min-w-32">
                            <p className="text-base font-black text-slate-900 break-words">{it.nome}</p>
                            <p className="text-base text-slate-600">{it.qtd} x {formatMoney(it.preco)}</p>
                            {it.tamanho && <p className="text-base text-slate-600">{it.tamanho}</p>}
                            <p className="text-base font-black text-slate-900 tabular-nums mt-1">{formatMoney(it.total)}</p>
                        </div>
                        {it.desenho && (
                            <button type="button" onClick={() => setAmpliada({ src: it.desenho, alt: `Desenho com medidas de ${it.nome}` })} title="Ampliar desenho"
                                className="w-full sm:w-56 shrink-0 rounded-xl border border-slate-200 overflow-hidden bg-white cursor-zoom-in">
                                <img src={it.desenho} alt={`Desenho com medidas de ${it.nome}`} className="w-full" />
                            </button>
                        )}
                    </li>
                ))}
            </ul>

            {ampliada && createPortal(
                <div className="fixed inset-0 z-[999] bg-slate-900/85 flex items-center justify-center p-4 cursor-zoom-out print:hidden" onClick={() => setAmpliada(null)}>
                    <img src={ampliada.src} alt={ampliada.alt} className="max-w-full max-h-full rounded-xl bg-white shadow-2xl" />
                    <button type="button" onClick={() => setAmpliada(null)} aria-label="Fechar imagem" className="absolute top-4 right-4 p-2 rounded-full bg-white/90 text-slate-700"><Icon name="x" size={20} /></button>
                </div>, document.body)}
        </>
    );
}
