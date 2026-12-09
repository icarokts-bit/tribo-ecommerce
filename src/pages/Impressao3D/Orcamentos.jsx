import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../../components/Icon';
import { formatMoney } from '../../utils/finance';
import { dataBr, numeroOrcamento, situacao } from '../../utils/orcamento';
import Folha from './FolhaOrcamento';
import { inputCls, btnPrimario, btnSecundario } from './ui';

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

const LISTA = '/admin/impressao-3d/orcamentos';
const NOVO = '/admin/impressao-3d/novo-orcamento';
const FILTROS = [['todos', 'Todos'], ['aberto', 'Em aberto'], ['vencido', 'Vencidos'], ['aprovado', 'Aprovados'], ['recusado', 'Recusados']];
const CORES = { aberto: 'bg-slate-100 text-slate-700', vencido: 'bg-red-700 text-white', aprovado: 'bg-emerald-100 text-emerald-900', recusado: 'bg-slate-100 text-slate-500' };

const Selo = ({ s }) => (
    <span className={`inline-block px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${s.perto ? 'bg-amber-100 text-amber-900' : CORES[s.chave]}`}>{s.texto}</span>
);

const Situacao = ({ orc, onStatus }) => (
    <select aria-label={`Situação do orçamento ${numeroOrcamento(orc.numero)}`} value={orc.status} onChange={e => onStatus(orc, e.target.value)} className={inputCls}>
        <option value="aberto">Em aberto</option>
        <option value="aprovado">Aprovado</option>
        <option value="recusado">Recusado</option>
    </select>
);

// Aviso de que o orçamento já virou pedido, com atalho para a Gestão de Pedidos
const Lancado = ({ orc }) => (
    <Link to="/admin/pedidos" className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-800 hover:underline whitespace-nowrap">
        <Icon name="shopping-bag" size={14} />Pedido {orc.pedidoNumero}
    </Link>
);

function PerguntaPedido({ orc, onLancar, onSoAprovar, onClose }) {
    const [lancando, setLancando] = useState(false);
    useEffect(() => {
        const tecla = (e) => e.key === 'Escape' && !lancando && onClose();
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onClose, lancando]);
    const lancar = async () => { setLancando(true); await onLancar(orc); onClose(); };
    const titulo = `Orçamento ${numeroOrcamento(orc.numero)} aprovado`;
    return createPortal(
        <div className="fixed inset-0 z-[999] bg-slate-900/60 flex items-center justify-center p-4 print:hidden" onClick={() => !lancando && onClose()}>
            <div role="dialog" aria-modal="true" aria-label={titulo} onClick={e => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 text-slate-700">
                <h2 className="text-lg font-black text-slate-900">{titulo}</h2>
                <p className="text-sm">Quer lançar como pedido? Ele entra em Gestão de Pedidos, na coluna <strong>Na impressora / Fabrico</strong>, com as peças e o valor deste orçamento.</p>
                <p className="text-sm font-bold text-slate-900">{orc.cliente || 'Sem cliente'}, {formatMoney(orc.total)}</p>
                <div className="flex flex-wrap gap-3 pt-2">
                    <button type="button" disabled={lancando} onClick={lancar} className={`${btnPrimario} flex-1`}><Icon name="shopping-bag" size={16} />{lancando ? 'Lançando...' : 'Lançar pedido'}</button>
                    <button type="button" disabled={lancando} onClick={() => { onSoAprovar(orc); onClose(); }} className={btnSecundario}>Só aprovar</button>
                </div>
            </div>
        </div>,
        document.body
    );
}

function Ver({ orc, pecas, loja, onStatus, onPedir }) {
    const navigate = useNavigate();
    const imprimirAoAbrir = useLocation().state?.imprimir;
    const s = situacao(orc);
    const titulo = `Orçamento ${numeroOrcamento(orc.numero)}`;

    // O título da página vira o nome do arquivo ao salvar em PDF
    useEffect(() => {
        const anterior = document.title;
        document.title = `${titulo} ${orc.cliente}`.trim();
        return () => { document.title = anterior; };
    }, [titulo, orc.cliente]);

    // Vindo de "Salvar e imprimir". O estado é limpo para não reimprimir ao recarregar a página.
    useEffect(() => {
        if (!imprimirAoAbrir) return;
        const t = setTimeout(() => {
            navigate(`${LISTA}?ver=${orc.id}`, { replace: true });
            window.print();
        }, 400);
        return () => clearTimeout(t);
    }, [imprimirAoAbrir, navigate, orc.id]);

    const folha = (
        <Folha loja={loja} numero={orc.numero} cliente={orc.cliente} observacoes={orc.observacoes} total={orc.total}
            linhas={orc.itens.map(i => {
                const p = pecas.find(x => x.id === i.id);
                // Se a peça mudou de tamanho depois, o desenho novo não vale para este orçamento
                return { ...i, foto: p?.foto, desenho: i.tamanho && p?.tamanho === i.tamanho ? p.desenho : '' };
            })}
            emissao={dataBr(orc.emissao)} validade={dataBr(orc.validoAte)} />
    );

    return (
        <div className="max-w-4xl w-full mx-auto space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <Link to={LISTA} className={btnSecundario}><Icon name="arrow-left" size={16} />Orçamentos</Link>
                <Selo s={s} />
                {orc.pedidoNumero
                    ? <Lancado orc={orc} />
                    : s.chave === 'aprovado' && <button type="button" onClick={() => onPedir(orc)} className={btnSecundario}><Icon name="shopping-bag" size={16} />Lançar como pedido</button>}
                <div className="w-36 ml-auto"><Situacao orc={orc} onStatus={onStatus} /></div>
                <Link to={NOVO} state={{ orcamento: orc }} className={btnSecundario}>{s.chave === 'vencido' ? 'Renovar' : 'Editar'}</Link>
                <button type="button" onClick={() => window.print()} className={btnPrimario}><Icon name="printer" size={16} />Imprimir ou salvar em PDF</button>
            </div>
            <section aria-label={titulo} className="bg-white shadow-lg p-5 md:p-10">{folha}</section>
            {createPortal(
                <div className="folha-impressao">
                    <style>{CSS_IMPRESSAO}</style>
                    <table className="w-full table-fixed">
                        <thead><tr><td className="h-[12mm]" /></tr></thead>
                        <tbody><tr><td className="px-[14mm]">{folha}</td></tr></tbody>
                        <tfoot><tr><td className="h-[12mm]" /></tr></tfoot>
                    </table>
                </div>, document.body)}
        </div>
    );
}

// "consulta" só é ouvida com a tela aberta, para o histórico não pesar no resto do módulo
export default function Orcamentos({ consulta, verId, pecas, loja, onStatus, onLancar, onExcluir }) {
    const [lista, setLista] = useState(null);
    const [perguntar, setPerguntar] = useState(null); // orçamento sendo aprovado
    const [erro, setErro] = useState(false);
    const [filtro, setFiltro] = useState('todos');
    const [busca, setBusca] = useState('');

    useEffect(() => consulta().onSnapshot(
        s => setLista(s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => b.numero - a.numero)),
        err => { console.error(err); setErro(true); },
    ), [consulta]);

    if (erro) return <p role="alert" className="text-sm font-bold text-red-700">Não foi possível carregar os orçamentos. Recarregue a página.</p>;
    if (!lista) return <p className="text-sm font-bold text-slate-500">Carregando...</p>;

    // Ao aprovar, pergunta se vira pedido. O que já virou pedido não pergunta de novo.
    const status = (orc, novo) => (novo === 'aprovado' && !orc.pedidoId ? setPerguntar(orc) : onStatus(orc, novo));
    const pergunta = perguntar && <PerguntaPedido orc={perguntar} onLancar={onLancar} onSoAprovar={o => onStatus(o, 'aprovado')} onClose={() => setPerguntar(null)} />;

    const aberto = verId && lista.find(o => o.id === verId);
    if (aberto) return <><Ver key={aberto.id} orc={aberto} pecas={pecas} loja={loja} onStatus={status} onPedir={setPerguntar} />{pergunta}</>;

    if (!lista.length) {
        return (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center gap-4 text-center">
                <p className="text-sm text-slate-600">Nenhum orçamento salvo. Os que você fizer aparecem aqui, com número e validade.</p>
                <Link to={NOVO} className={btnPrimario}>Novo orçamento</Link>
            </div>
        );
    }

    const todos = lista.map(orc => ({ orc, s: situacao(orc) }));
    const quantos = (k) => (k === 'todos' ? todos.length : todos.filter(x => x.s.chave === k).length);
    const termo = busca.trim().toLowerCase();
    const visiveis = todos.filter(({ orc, s }) => (filtro === 'todos' || s.chave === filtro)
        && (orc.cliente.toLowerCase().includes(termo) || numeroOrcamento(orc.numero).includes(termo)));

    return (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap gap-3 items-center justify-between">
                    <div className="w-full sm:w-72"><input aria-label="Buscar orçamento" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por cliente ou número" className={inputCls} /></div>
                    <Link to={NOVO} className={btnPrimario}>Novo orçamento</Link>
                </div>
                <div className="flex flex-wrap gap-2">
                    {FILTROS.map(([k, rotulo]) => (
                        <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${filtro === k ? 'bg-teal-700 border-teal-700 text-white' : k === 'vencido' && quantos(k) ? 'border-red-300 text-red-700 hover:bg-red-50' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                            {rotulo} ({quantos(k)})
                        </button>
                    ))}
                </div>
            </div>
            <ul className="divide-y divide-slate-200">
                {visiveis.map(({ orc, s }) => (
                    <li key={orc.id} className={`flex flex-wrap items-center gap-x-4 gap-y-3 p-4 ${s.chave === 'vencido' ? 'bg-red-50' : ''}`}>
                        <Link to={`${LISTA}?ver=${orc.id}`} className="flex-1 min-w-56 group">
                            <strong className="block text-sm text-slate-900 group-hover:text-teal-700 break-words"><span className="tabular-nums">{numeroOrcamento(orc.numero)}</span> {orc.cliente || 'Sem cliente'}</strong>
                            <span className="text-xs text-slate-600">{dataBr(orc.emissao)}{orc.validoAte && `, válido até ${dataBr(orc.validoAte)}`}</span>
                        </Link>
                        {orc.pedidoNumero && <Lancado orc={orc} />}
                        <Selo s={s} />
                        <strong className="text-sm tabular-nums sm:w-28 text-right">{formatMoney(orc.total)}</strong>
                        <div className="w-36"><Situacao orc={orc} onStatus={status} /></div>
                        <div className="flex items-center">
                            <Link to={NOVO} state={{ orcamento: orc }} aria-label={`${s.chave === 'vencido' ? 'Renovar' : 'Editar'} orçamento ${numeroOrcamento(orc.numero)}`} title={s.chave === 'vencido' ? 'Renovar' : 'Editar'} className="p-2 text-slate-500 hover:text-teal-700"><Icon name="edit-2" size={16} /></Link>
                            <button type="button" aria-label={`Excluir orçamento ${numeroOrcamento(orc.numero)}`} onClick={() => onExcluir(orc)} className="p-2 text-slate-500 hover:text-red-600 cursor-pointer"><Icon name="trash" size={16} /></button>
                        </div>
                    </li>
                ))}
            </ul>
            {!visiveis.length && <p className="p-6 text-sm text-slate-500 text-center">Nenhum orçamento encontrado.</p>}
            {pergunta}
        </div>
    );
}
