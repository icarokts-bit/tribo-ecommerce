import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { calcularPeca, canalComFrete, margemDaPeca, resultadoVenda } from '../../utils/custos3d';
import { Foto, inputCls, btnPrimario, btnSecundario } from './ui';

// O custo é recalculado com os preços atuais: se o filamento subir, a margem cai aqui.
export default function Pecas({ pecas, impressoras, insumos, config, onExcluir }) {
    const [busca, setBusca] = useState('');

    if (!pecas.length) {
        return (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center gap-4 text-center">
                <p className="text-sm text-slate-600">Nenhuma peça salva. Calcule a primeira para acompanhar custo e lucro aqui.</p>
                <Link to="/admin/impressao-3d/calculadora" className={btnPrimario}>Calcular peça</Link>
            </div>
        );
    }

    const linhas = pecas
        .filter(p => (p.nome || '').toLowerCase().includes(busca.toLowerCase()))
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
        .map(p => {
            const canal = config.canais.find(c => c.id === p.canalId) || config.canais[0];
            const calc = calcularPeca(p, { impressora: impressoras.find(i => i.id === p.impressoraId), insumos, config });
            const venda = resultadoVenda(p.precoSalvo, calc.total, canalComFrete(canal, p), config);
            return {
                p, canal, calc, venda,
                porHora: calc.horas > 0 ? venda.lucro / calc.horas : 0,
                abaixo: venda.margem < margemDaPeca(p, config) - 0.5, // tolera arredondamento de centavos
            };
        });

    return (
        <div className="bg-white rounded-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3 items-center justify-between">
                <div className="w-full sm:w-72"><input aria-label="Buscar peça" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar peça" className={inputCls} /></div>
                <div className="flex gap-3">
                    <Link to="/admin/impressao-3d/novo-orcamento" className={btnSecundario}>Fazer orçamento</Link>
                    <Link to="/admin/impressao-3d/calculadora" className={btnPrimario}>Nova peça</Link>
                </div>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[760px]">
                    <thead className="text-xs text-slate-500 text-right">
                        <tr className="border-b border-slate-200">
                            <th className="p-3 text-left">Peça</th>
                            <th className="p-3">Custo hoje</th>
                            <th className="p-3">Preço</th>
                            <th className="p-3">Lucro</th>
                            <th className="p-3">Margem</th>
                            <th className="p-3">Lucro por hora de máquina</th>
                            <th className="p-3"><span className="sr-only">Ações</span></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums text-right">
                        {linhas.map(({ p, canal, calc, venda, porHora, abaixo }) => (
                            <tr key={p.id}>
                                <td className="p-3 text-left">
                                    <div className="flex items-center gap-3">
                                        <Foto src={p.foto} />
                                        <div>
                                            <Link to={`/admin/impressao-3d/calculadora?peca=${p.id}`} className="font-bold text-slate-900 hover:text-teal-700">{p.nome}</Link>
                                            <span className="block text-xs text-slate-500">{canal?.nome}</span>
                                        </div>
                                    </div>
                                </td>
                                {calc.pendencias.length ? (
                                    <td colSpan={5} className="p-3 text-left text-xs font-bold text-amber-800">{calc.pendencias.join('. ')}</td>
                                ) : (
                                    <>
                                        <td className="p-3">{formatMoney(calc.total)}</td>
                                        <td className="p-3 font-bold">{formatMoney(p.precoSalvo)}</td>
                                        <td className="p-3">{formatMoney(venda.lucro)}</td>
                                        <td className={`p-3 font-bold ${venda.lucro <= 0 ? 'text-red-700' : abaixo ? 'text-amber-700' : 'text-emerald-700'}`}>
                                            {venda.margem.toFixed(1).replace('.', ',')}%
                                            {abaixo && <span className="block text-[11px] font-medium">{venda.lucro <= 0 ? 'prejuízo' : 'abaixo da meta'}</span>}
                                        </td>
                                        <td className="p-3">{formatMoney(porHora)}</td>
                                    </>
                                )}
                                <td className="p-3 whitespace-nowrap"><Link to={`/admin/impressao-3d/novo-orcamento?peca=${p.id}`} aria-label={`Orçamento de ${p.nome}`} title="Fazer orçamento" className="inline-block align-middle p-2 text-slate-400 hover:text-teal-700"><Icon name="printer" size={16} /></Link><button type="button" aria-label={`Excluir ${p.nome}`} onClick={() => onExcluir(p)} className="align-middle p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!linhas.length && <p className="p-6 text-sm text-slate-500 text-center">Nenhuma peça com esse nome.</p>}
            </div>
        </div>
    );
}
