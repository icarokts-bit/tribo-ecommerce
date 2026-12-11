import React from 'react';
import { createPortal } from 'react-dom';

// Margem zero na página esconde o endereço do site que o navegador imprime no rodapé.
// O respiro de cada folha vem do thead e do tfoot, que se repetem a cada página.
const CSS_IMPRESSAO = `
.folha-impressao { display: none; }
@media print {
    @page { size: A4; margin: 0; }
    html { font-size: 15px; }
    body > :not(.folha-impressao) { display: none !important; }
    .folha-impressao { display: block; }
}`;

/** Folha A4 que só aparece ao imprimir, no lugar da tela inteira. */
export default function Impressao({ children }) {
    return createPortal(
        <div className="folha-impressao">
            <style>{CSS_IMPRESSAO}</style>
            <table className="w-full table-fixed">
                <thead><tr><td className="h-[12mm]" /></tr></thead>
                <tbody><tr><td className="px-[14mm]">{children}</td></tr></tbody>
                <tfoot><tr><td className="h-[12mm]" /></tr></tfoot>
            </table>
        </div>, document.body);
}

export const Dado = ({ rotulo, children, className = '' }) => (
    <div className={`min-w-0 ${className}`}>
        <span className="block text-xs text-slate-500">{rotulo}</span>
        <span className="block font-bold break-words">{children}</span>
    </div>
);
