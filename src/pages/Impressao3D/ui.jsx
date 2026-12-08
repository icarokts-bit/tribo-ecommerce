import React from 'react';
import Icon from '../../components/Icon';

export const inputCls = 'w-full p-2.5 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-teal-600';
export const btnPrimario = 'bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white px-5 py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed';
export const btnSecundario = 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-4 py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer';

export function Campo({ label, dica, children, className = '' }) {
    return (
        <label className={`block ${className}`}>
            <span className="text-xs font-bold text-slate-600 block mb-1">{label}</span>
            {children}
            {dica && <span className="text-xs font-medium text-slate-500 block mt-1">{dica}</span>}
        </label>
    );
}

export function Numero({ value, onChange, ...props }) {
    const texto = typeof value === 'number' ? String(value).replace('.', ',') : (value ?? '');
    return <input type="text" inputMode="decimal" value={texto} onChange={e => onChange(e.target.value.replace(/[^\d.,]/g, ''))} className={inputCls} {...props} />;
}

export function Foto({ src, className = 'w-12 h-12' }) {
    return (
        <span className={`${className} shrink-0 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center text-slate-400`}>
            {src ? <img src={src} alt="" className="w-full h-full object-cover" /> : <Icon name="image" size={18} />}
        </span>
    );
}

export function Bloco({ titulo, acao, children }) {
    return (
        <section className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-black text-slate-900">{titulo}</h2>
                {acao}
            </div>
            {children}
        </section>
    );
}
