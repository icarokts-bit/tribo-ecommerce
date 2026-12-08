import React, { useState } from 'react';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { num, custoHoraImpressora } from '../../utils/custos3d';
import { Campo, Numero, Bloco, inputCls, btnPrimario, btnSecundario } from './ui';

const NOVA = { nome: '', precoCompra: '', vidaUtilHoras: '5000', manutencaoHora: '0,30', potenciaWatts: '150' };
const GRADE_CANAL = 'grid grid-cols-[minmax(0,1fr)_5rem_5rem_2.25rem] gap-2';

function FormImpressora({ inicial, onSalvar, onCancelar }) {
    const [f, setF] = useState(inicial);
    const [erro, setErro] = useState('');
    const set = (k) => (v) => setF(x => ({ ...x, [k]: v }));

    const salvar = async (e) => {
        e.preventDefault();
        if (num(f.precoCompra) <= 0 || num(f.vidaUtilHoras) <= 0 || num(f.potenciaWatts) <= 0) {
            return setErro('Preço, vida útil e consumo precisam ser maiores que zero.');
        }
        try { await onSalvar(f); } catch (err) { setErro(err.message); }
    };

    return (
        <form onSubmit={salvar} className="bg-slate-50 rounded-xl p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <Campo label="Nome"><input required value={f.nome} onChange={e => set('nome')(e.target.value)} className={inputCls} /></Campo>
                <Campo label="Preço pago (R$)"><Numero value={f.precoCompra} onChange={set('precoCompra')} /></Campo>
                <Campo label="Vida útil (horas)" dica="Horas até trocar de máquina"><Numero value={f.vidaUtilHoras} onChange={set('vidaUtilHoras')} /></Campo>
                <Campo label="Manutenção (R$/h)" dica="Bicos, correias, tela, FEP"><Numero value={f.manutencaoHora} onChange={set('manutencaoHora')} /></Campo>
                <Campo label="Consumo médio (W)"><Numero value={f.potenciaWatts} onChange={set('potenciaWatts')} /></Campo>
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <span className="text-sm text-slate-600 mr-auto">Desgaste e manutenção: <strong className="text-slate-900">{formatMoney(custoHoraImpressora(f))} por hora</strong></span>
                <button type="button" onClick={onCancelar} className={btnSecundario}>Cancelar</button>
                <button type="submit" className={btnPrimario}>Salvar impressora</button>
            </div>
            {erro && <p role="alert" className="text-xs font-bold text-red-700">{erro}</p>}
        </form>
    );
}

export default function Impressoras({ impressoras, config, onSalvarImpressora, onExcluirImpressora, onSalvarConfig }) {
    const [editando, setEditando] = useState(null);
    const [cfg, setCfg] = useState(config);
    const [msg, setMsg] = useState(null);
    const set = (k) => (v) => { setMsg(null); setCfg(c => ({ ...c, [k]: v })); };
    const setCanal = (i, dados) => set('canais')(cfg.canais.map((c, n) => (n === i ? { ...c, ...dados } : c)));

    const salvarCfg = async (e) => {
        e.preventDefault();
        const canais = cfg.canais.filter(c => c.nome.trim());
        if (!canais.length) return setMsg({ erro: true, texto: 'Mantenha pelo menos um canal de venda.' });
        try {
            await onSalvarConfig({ ...cfg, canais });
            setMsg({ texto: 'Salvo. As peças já usam os novos valores.' });
        } catch (err) { setMsg({ erro: true, texto: err.message }); }
    };

    return (
        <div className="space-y-5">
            <Bloco titulo="Impressoras" acao={!editando && <button type="button" onClick={() => setEditando(NOVA)} className={btnPrimario}>Nova impressora</button>}>
                {editando && (
                    <FormImpressora key={editando.id || 'nova'} inicial={editando} onCancelar={() => setEditando(null)}
                        onSalvar={async (f) => { await onSalvarImpressora(f); setEditando(null); }} />
                )}
                {!impressoras.length && !editando && <p className="text-sm text-slate-600">Cadastre sua impressora para calcular energia e desgaste.</p>}
                <ul className="divide-y divide-slate-100">
                    {impressoras.map(i => (
                        <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                            <div className="flex-1 min-w-48">
                                <strong className="block text-sm text-slate-900">{i.nome}</strong>
                                <span className="text-xs text-slate-500">{formatMoney(num(i.precoCompra))}, {num(i.vidaUtilHoras).toLocaleString('pt-BR')} h de vida útil, {num(i.potenciaWatts)} W</span>
                            </div>
                            <span className="text-sm font-bold tabular-nums">{formatMoney(custoHoraImpressora(i) + num(i.potenciaWatts) / 1000 * num(config.tarifaKwh))}/h <span className="font-medium text-slate-500">com energia</span></span>
                            <button type="button" aria-label={`Editar ${i.nome}`} onClick={() => setEditando(i)} className="p-2 text-slate-400 hover:text-teal-700 cursor-pointer"><Icon name="edit-2" size={16} /></button>
                            <button type="button" aria-label={`Excluir ${i.nome}`} onClick={() => onExcluirImpressora(i)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                        </li>
                    ))}
                </ul>
            </Bloco>

            <form onSubmit={salvarCfg}>
                <Bloco titulo="Custos e canais de venda">
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                        <Campo label="Energia (R$/kWh)" dica="Com impostos, da conta de luz"><Numero value={cfg.tarifaKwh} onChange={set('tarifaKwh')} /></Campo>
                        <Campo label="Mão de obra (R$/h)"><Numero value={cfg.custoHoraMaoDeObra} onChange={set('custoHoraMaoDeObra')} /></Campo>
                        <Campo label="Perdas com falhas (%)" dica="Sobre material, energia e máquina"><Numero value={cfg.taxaFalhaPerc} onChange={set('taxaFalhaPerc')} /></Campo>
                        <Campo label="Imposto sobre venda (%)"><Numero value={cfg.impostoPerc} onChange={set('impostoPerc')} /></Campo>
                        <Campo label="Lucro desejado (%)" dica="Do preço, já sem custos e taxas"><Numero value={cfg.margemPerc} onChange={set('margemPerc')} /></Campo>
                    </div>
                    <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
                        <input type="checkbox" checked={!!cfg.final99} onChange={e => set('final99')(e.target.checked)} className="w-4 h-4 accent-teal-700" />
                        Arredondar o preço sugerido para cima, terminando em ,99
                    </label>
                    <div className="space-y-2 max-w-2xl">
                        <div className={`${GRADE_CANAL} text-xs font-bold text-slate-600`}><span>Canal de venda</span><span>Taxa %</span><span>Fixa R$</span><span /></div>
                        {cfg.canais.map((c, i) => (
                            <div key={c.id} className={GRADE_CANAL}>
                                <input aria-label="Nome do canal" value={c.nome} onChange={e => setCanal(i, { nome: e.target.value })} className={inputCls} />
                                <Numero aria-label={`Taxa percentual de ${c.nome}`} value={c.taxaPerc} onChange={v => setCanal(i, { taxaPerc: v })} />
                                <Numero aria-label={`Taxa fixa de ${c.nome}`} value={c.taxaFixa} onChange={v => setCanal(i, { taxaFixa: v })} />
                                {cfg.canais.length > 1 && <button type="button" aria-label={`Remover ${c.nome}`} onClick={() => set('canais')(cfg.canais.filter((_, n) => n !== i))} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>}
                            </div>
                        ))}
                        <button type="button" onClick={() => set('canais')([...cfg.canais, { id: crypto.randomUUID(), nome: '', taxaPerc: '', taxaFixa: '' }])} className="text-xs font-black text-teal-700 cursor-pointer">+ Adicionar canal</button>
                    </div>
                    <div className="flex items-center justify-end gap-4">
                        {msg && <p role="status" className={`text-xs font-bold ${msg.erro ? 'text-red-700' : 'text-emerald-700'}`}>{msg.texto}</p>}
                        <button type="submit" className={btnPrimario}>Salvar custos</button>
                    </div>
                </Bloco>
            </form>
        </div>
    );
}
