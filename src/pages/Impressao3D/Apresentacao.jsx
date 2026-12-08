import React from 'react';
import Icon from '../../components/Icon';
import { btnPrimario } from './ui';

const WHATSAPP_VENDAS = '5511971399885';

const BENEFICIOS = [
    'Lê tempo e gramas do arquivo do Bambu Studio, OrcaSlicer, PrusaSlicer e Cura',
    'Soma filamento, energia, desgaste da máquina, mão de obra, embalagem e falhas',
    'Mostra o preço para cada canal de venda, já com taxas e imposto',
    'Imprime orçamento com a foto das peças e o logo da loja, sem mostrar o custo',
    'Numera e guarda os orçamentos e avisa quais venceram',
    'Mostra quais peças ficaram abaixo da margem quando o filamento sobe',
];

// Tela vista por quem ainda não contratou o módulo
export default function Apresentacao({ email }) {
    const texto = encodeURIComponent(`Olá! Quero contratar o módulo Impressão 3D. Meu login: ${email || ''}`);
    return (
        <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl border border-slate-200 p-6 md:p-10 space-y-6">
            <div className="space-y-2">
                <h1 className="text-2xl font-black text-slate-900">Saiba quanto custa cada peça que você imprime</h1>
                <p className="text-slate-600">O módulo Impressão 3D calcula o custo real e o preço de venda a partir do arquivo do seu fatiador.</p>
            </div>
            <ul className="space-y-3 text-sm text-slate-700">
                {BENEFICIOS.map(t => <li key={t} className="flex gap-3"><Icon name="check" size={18} className="text-teal-700 shrink-0" />{t}</li>)}
            </ul>
            <a href={`https://wa.me/${WHATSAPP_VENDAS}?text=${texto}`} target="_blank" rel="noreferrer" className={btnPrimario}>Contratar pelo WhatsApp</a>
        </div>
    );
}
