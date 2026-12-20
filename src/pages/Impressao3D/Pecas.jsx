import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { calcularPeca, canalComFrete, margemDaPeca, resultadoVenda } from '../../utils/custos3d';
import { Foto, inputCls, btnPrimario, btnSecundario } from './ui';

// O custo é recalculado com os preços atuais: se o filamento subir, a margem cai aqui.
export default function Pecas({ pecas, impressoras, insumos, config, onExcluir }) {
    const [busca, setBusca] = useState('');
    const [categoria, setCategoria] = useState('');

    if (!pecas.length) {
        return (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center gap-4 text-center">
                <p className="text-sm text-slate-600">Nenhuma peça salva. Calcule a primeira para acompanhar custo e lucro aqui.</p>
                <Link to="/admin/impressao-3d/calculadora" className={btnPrimario}>Calcular peça</Link>
            </div>
        );
    }

    const SEM = 'Sem categoria';
    const catDe = (p) => (p.categoria || '').trim() || SEM;
    const categorias = [...new Set(pecas.map(catDe))].sort((a, b) => (a === SEM) - (b === SEM) || a.localeCompare(b));
    const agrupar = categorias.some(c => c !== SEM);
    const filtro = categorias.includes(categoria) ? categoria : '';

    const linhas = pecas
        .filter(p => (p.nome || '').toLowerCase().includes(busca.toLowerCase()) && (!filtro || catDe(p) === filtro))
        .sort((a, b) => (a.nome || '').localeCompare(b.nome || ''))
        .map(p => {
            const canal = config.canais.find(c => c.id === p.canalId) || config.canais[0];
            const calc = calcularPeca(p, { impressora: impressoras.find(i => i.id === p.impressoraId), insumos, config, pecas, impressoras });
            const venda = resultadoVenda(p.precoSalvo, calc.total, canalComFrete(canal, p), config);
            return {
                p, canal, calc, venda,
                porHora: calc.horas > 0 ? venda.lucro / calc.horas : 0,
                abaixo: venda.margem < margemDaPeca(p, config) - 0.5, // tolera arredondamento de centavos
            };
        });
    // Uma lista por categoria, na ordem do filtro; "Sem categoria" por último
    const grupos = agrupar
        ? categorias.map(nome => ({ nome, linhas: linhas.filter(l => catDe(l.p) === nome) })).filter(g => g.linhas.length)
        : [{ nome: '', linhas }];

    return (
        <div className="bg-white rounded-2xl border border-slate-200">
            <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3 items-center justify-between">
                <div className="w-full sm:w-auto flex flex-wrap gap-3">
                    <div className="w-full sm:w-72"><input aria-label="Buscar peça" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar peça" className={inputCls} /></div>
                    {agrupar && (
                        <div className="w-full sm:w-56">
                            <select aria-label="Categoria" value={filtro} onChange={e => setCategoria(e.target.value)} className={inputCls}>
                                <option value="">Todas as categorias</option>
                                {categorias.map(c => <option key={c} value={c}>{c} ({pecas.filter(p => catDe(p) === c).length})</option>)}
                            </select>
                        </div>
                    )}
                </div>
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
                    {grupos.map(g => (
                    <tbody key={g.nome} className="divide-y divide-slate-100 tabular-nums text-right">
                        {g.nome && (
                            <tr className="bg-slate-50">
                                <th scope="colgroup" colSpan={7} className="px-3 py-2 text-left text-xs font-black text-slate-700 uppercase tracking-wide">
                                    {g.nome} <span className="font-bold text-slate-500 normal-case tracking-normal">· {g.linhas.length} {g.linhas.length === 1 ? 'peça' : 'peças'}</span>
                                </th>
                            </tr>
                        )}
                        {g.linhas.map(({ p, canal, calc, venda, porHora, abaixo }) => (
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
                                <td className="p-3 whitespace-nowrap"><Link to={`/admin/impressao-3d/novo-orcamento?peca=${p.id}`} aria-label={`Orçamento de ${p.nome}`} title="Fazer orçamento" className="inline-block align-middle p-2 text-slate-400 hover:text-teal-700"><Icon name="printer" size={16} /></Link><Link to={`/admin/impressao-3d/calculadora?copiar=${p.id}`} aria-label={`Duplicar ${p.nome}`} title="Duplicar, para criar uma variação" className="inline-block align-middle p-2 text-slate-400 hover:text-teal-700"><Icon name="copy" size={16} /></Link><button type="button" aria-label={`Excluir ${p.nome}`} onClick={() => onExcluir(p)} className="align-middle p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button></td>
                            </tr>
                        ))}
                    </tbody>
                    ))}
                </table>
                {!linhas.length && <p className="p-6 text-sm text-slate-500 text-center">{filtro ? `Nenhuma peça em ${filtro} com esse nome.` : 'Nenhuma peça com esse nome.'}</p>}
                {!agrupar && <p className="p-4 text-xs text-slate-500 border-t border-slate-100">Para separar por categoria, abra a peça e escolha a Categoria do site.</p>}
            </div>
        </div>
    );
}
