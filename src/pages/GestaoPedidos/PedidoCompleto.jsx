import React, { useEffect, useMemo, useState } from 'react';
import { db } from '../../firebase';
import Icon from '../../components/Icon';
import Impressao from '../../components/Impressao';
import ItensDoPedido from '../../components/ItensDoPedido';
import { formatMoney } from '../../utils/finance';
import { ilustrarItens } from '../../utils/itensPedido';
import { formatarTelefone, perfilDaLoja } from '../../utils/loja';
import { ETAPAS, FORMAS_PAGAMENTO, dadosDoPedido } from '../../utils/pedido';
import FolhaPedido from './FolhaPedido';

const btn = 'px-4 py-2.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const btnClaro = `${btn} bg-white hover:bg-slate-50 text-slate-700 border border-slate-300`;
const btnEscuro = `${btn} bg-slate-900 hover:bg-black text-white`;
const btnVerde = `${btn} bg-emerald-600 hover:bg-emerald-700 text-white`;

const quando = (iso, opcoes = { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) => {
    const data = new Date(iso || NaN);
    return Number.isNaN(data.getTime()) ? '' : data.toLocaleString('pt-BR', opcoes);
};

const Cartao = ({ titulo, acao, children }) => (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-black text-slate-900">{titulo}</h2>
            {acao}
        </div>
        {children}
    </section>
);

const Campo = ({ rotulo, vazio = 'Não informado', children }) => (
    <div className="min-w-0">
        <span className="block text-sm text-slate-500">{rotulo}</span>
        {children ? <div className="text-base font-bold text-slate-900 break-words">{children}</div> : <div className="text-base font-bold text-amber-700">{vazio}</div>}
    </div>
);

const Linha = ({ rotulo, valor }) => (
    <div className="flex justify-between gap-4 text-base"><dt className="text-slate-600">{rotulo}</dt><dd className="font-bold tabular-nums text-slate-900">{formatMoney(valor)}</dd></div>
);

function Andamento({ pedido, d, onEtapa }) {
    const atual = ETAPAS.findIndex(e => e.id === d.etapa);
    const proxima = ETAPAS[atual + 1];
    const anterior = ETAPAS[atual - 1];
    const dataDe = (e) => quando(e.id === 'novo' ? d.criadoEm : pedido.datasEtapas?.[e.id] || (e.id === 'concluido' && pedido.deliveredAt));
    return (
        <Cartao titulo="Andamento" acao={
            <div className="flex flex-wrap justify-end gap-2">
                {anterior && <button type="button" onClick={() => onEtapa(anterior.id)} className={btnClaro}>Voltar para {anterior.nome}</button>}
                {proxima && <button type="button" onClick={() => onEtapa(proxima.id)} className={proxima.id === 'concluido' ? btnVerde : btnEscuro}>{proxima.id === 'concluido' ? 'Marcar como entregue' : `Avançar para ${proxima.nome}`}</button>}
            </div>
        }>
            <ol className="grid grid-cols-5">
                {ETAPAS.map((e, i) => (
                    <li key={e.id} aria-current={i === atual ? 'step' : undefined} className="relative flex flex-col items-center text-center">
                        {i > 0 && <span className={`absolute top-4 right-1/2 w-full h-0.5 ${i <= atual ? 'bg-emerald-600' : 'bg-slate-200'}`} />}
                        <span className={`relative w-8 h-8 rounded-full flex items-center justify-center text-sm font-black ${i < atual || d.etapa === 'concluido' ? 'bg-emerald-600 text-white' : i === atual ? 'bg-white text-emerald-700 border-2 border-emerald-600' : 'bg-slate-200 text-slate-500'}`}>
                            {i < atual || d.etapa === 'concluido' ? <Icon name="check" size={16} /> : i + 1}
                        </span>
                        <span className={`mt-2 text-sm font-bold tracking-tight sm:tracking-normal ${i <= atual ? 'text-slate-900' : 'text-slate-500'}`}>{e.nome}</span>
                        {i <= atual && <span className="text-sm text-slate-500">{dataDe(e)}</span>}
                    </li>
                ))}
            </ol>
        </Cartao>
    );
}

function Rastreio({ valor, correios, onSalvar }) {
    const [codigo, setCodigo] = useState(valor);
    const limpo = codigo.trim().toUpperCase();
    return (
        <form onSubmit={e => { e.preventDefault(); onSalvar(limpo); }} className="space-y-2">
            <label className="block">
                <span className="block text-sm text-slate-500 mb-1">Código de rastreio</span>
                <span className="flex gap-2">
                    <input value={codigo} onChange={e => setCodigo(e.target.value)} placeholder="AA123456789BR"
                        className="flex-1 min-w-0 p-2.5 bg-white border border-slate-300 rounded-xl text-base font-bold uppercase placeholder:font-normal outline-none focus:border-slate-900" />
                    <button type="submit" disabled={limpo === valor} className={btnEscuro}>Salvar</button>
                </span>
            </label>
            {valor && correios && <a href={`https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(valor)}`} target="_blank" rel="noreferrer" className="inline-block text-sm font-bold text-blue-700 hover:underline">Acompanhar nos Correios</a>}
        </form>
    );
}

function CopiarEndereco({ texto }) {
    const [copiado, setCopiado] = useState(false);
    const copiar = () => navigator.clipboard.writeText(texto).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); }).catch(() => alert('Não foi possível copiar. Selecione o endereço e copie.'));
    return <button type="button" onClick={copiar} className="text-sm font-bold text-blue-700 hover:underline cursor-pointer">{copiado ? 'Copiado' : 'Copiar endereço'}</button>;
}

/** Página inteira de um pedido: itens, valores, cliente, entrega, pagamento e andamento. */
export default function PedidoCompleto({ pedido, catalogo, pecas, donoUid, onVoltar, onEtapa, onSalvar, onEditar, onExcluir, onWhatsApp }) {
    const [loja, setLoja] = useState({});
    const [orcamento, setOrcamento] = useState(null);
    const base = `artifacts/tribo-burger-financeiro/users/${donoUid}`;
    const d = dadosDoPedido(pedido);
    const nomeTipo = d.etapa === 'orcamento' ? 'Orçamento' : 'Pedido';

    useEffect(() => {
        db.collection(`${base}/settings`).get()
            .then(s => setLoja(perfilDaLoja(s.docs.map(x => ({ ...x.data(), id: x.id })))))
            .catch(console.error);
    }, [base]);

    // Pedidos lançados antes de os itens guardarem a peça: a peça vem do orçamento 3D
    const idOrcamento = (pedido.items || pedido.itens || []).some(i => !i.pecaId) ? pedido.orcamentoId : null;
    useEffect(() => {
        if (!idOrcamento) return;
        let vivo = true;
        db.doc(`${base}/modulo_custos3d/${idOrcamento}`).get().then(x => vivo && setOrcamento(x.data() || null)).catch(() => {});
        return () => { vivo = false; };
    }, [base, idOrcamento]);

    // O título da página vira o nome do arquivo ao salvar em PDF
    useEffect(() => {
        const anterior = document.title;
        document.title = `${nomeTipo} ${d.numero} ${d.cliente}`;
        return () => { document.title = anterior; };
    }, [nomeTipo, d.numero, d.cliente]);

    const itens = useMemo(() => ilustrarItens(pedido, { catalogo, pecas, orcamento }), [pedido, catalogo, pecas, orcamento]);
    const resumo = pedido.resumoItens || 'Pedido sem lista de itens';
    const fone = d.telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    const enderecoCompleto = [d.endereco, d.cep && !d.endereco.includes(d.cep) && `CEP ${d.cep}`].filter(Boolean).join(', ');

    return (
        <div className="max-w-6xl mx-auto space-y-4 text-slate-800">
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={onVoltar} className={btnClaro}><Icon name="arrow-left" size={16} />Voltar</button>
                <div className="flex-1 min-w-48">
                    <h1 className="text-2xl font-black text-slate-900">{nomeTipo} {d.numero}</h1>
                    <p className="text-sm text-slate-600">{[quando(d.criadoEm, { dateStyle: 'short', timeStyle: 'short' }), d.origem].filter(Boolean).join(', ')}</p>
                </div>
                <button type="button" onClick={onWhatsApp} className={btnClaro}><Icon name="message-circle" size={16} />Enviar no WhatsApp</button>
                <button type="button" onClick={onEditar} className={btnClaro}><Icon name="edit" size={16} />Editar</button>
                <button type="button" onClick={() => window.print()} className={btnEscuro}><Icon name="printer" size={16} />Imprimir</button>
            </div>

            {d.etapa === 'cancelado' ? (
                <div role="status" className="bg-red-50 border border-red-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-base font-bold text-red-800">Pedido cancelado</p>
                    <button type="button" onClick={() => onEtapa('novo')} className={btnClaro}>Reabrir pedido</button>
                </div>
            ) : d.etapa === 'orcamento' ? (
                <div className="bg-orange-50 border border-orange-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-base font-bold text-orange-900">Aguardando a aprovação do cliente</p>
                    <button type="button" onClick={() => onEtapa('producao')} className={btnVerde}>Aprovar e produzir</button>
                </div>
            ) : <Andamento pedido={pedido} d={d} onEtapa={onEtapa} />}

            {d.faltam.length > 0 && !['cancelado', 'concluido'].includes(d.etapa) && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-base text-amber-900"><strong>Falta preencher:</strong> {d.faltam.join(', ')}.</p>
                    <button type="button" onClick={onEditar} className={btnClaro}>Completar dados</button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                <div className="lg:col-span-2 space-y-4 min-w-0">
                    <Cartao titulo={itens.length > 1 ? `Itens (${itens.length})` : 'Itens'}>
                        {itens.length ? <ItensDoPedido itens={itens} /> : <p className="text-base font-bold">{resumo}</p>}
                        <dl className="border-t border-slate-200 pt-4 space-y-2 sm:ml-auto sm:max-w-xs">
                            <Linha rotulo="Subtotal" valor={d.subtotal} />
                            <Linha rotulo="Frete" valor={d.frete} />
                            {d.desconto > 0 && <Linha rotulo="Desconto" valor={-d.desconto} />}
                            <div className="flex justify-between items-baseline gap-4 border-t border-slate-200 pt-2"><dt className="text-base font-black text-slate-900">Total</dt><dd className="text-2xl font-black tabular-nums text-slate-900">{formatMoney(d.total)}</dd></div>
                        </dl>
                    </Cartao>
                    {d.observacoes && <Cartao titulo="Observações"><p className="text-base whitespace-pre-wrap break-words">{d.observacoes}</p></Cartao>}
                </div>

                <div className="space-y-4 min-w-0">
                    <Cartao titulo="Cliente">
                        <Campo rotulo="Nome">{d.cliente}</Campo>
                        <Campo rotulo="Telefone">{d.telefone && <a href={`https://wa.me/55${fone}`} target="_blank" rel="noreferrer" className="text-emerald-700 hover:underline">{formatarTelefone(d.telefone)}</a>}</Campo>
                        {d.email && <Campo rotulo="E-mail"><a href={`mailto:${d.email}`} className="hover:underline">{d.email}</a></Campo>}
                    </Cartao>

                    <Cartao titulo="Entrega">
                        <Campo rotulo="Forma de envio" vazio="Não definida">{d.envio}</Campo>
                        {!d.retirada && (
                            <>
                                <Campo rotulo="Endereço">{enderecoCompleto}</Campo>
                                {d.endereco && <CopiarEndereco texto={`${d.cliente}\n${enderecoCompleto}`} />}
                                <Rastreio key={d.rastreio} valor={d.rastreio} correios={d.correios} onSalvar={c => onSalvar({ trackingCode: c, codigoRastreio: c })} />
                            </>
                        )}
                    </Cartao>

                    <Cartao titulo="Pagamento" acao={<span className={`px-2.5 py-1 rounded-lg text-sm font-bold ${d.pago ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>{d.pago ? 'Pago' : 'A receber'}</span>}>
                        <label className="block">
                            <span className="block text-sm text-slate-500 mb-1">Forma de pagamento</span>
                            <select value={d.pagamento} onChange={e => onSalvar({ paymentMethod: e.target.value, formaPagamento: e.target.value, pagamento: e.target.value })}
                                className={`w-full p-2.5 bg-white border rounded-xl text-base font-bold outline-none focus:border-slate-900 ${d.pagamento ? 'border-slate-300 text-slate-900' : 'border-amber-400 text-amber-700'}`}>
                                <option value="">Não definida</option>
                                {[...new Set([...FORMAS_PAGAMENTO, d.pagamento])].filter(Boolean).map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </label>
                        {d.pago && d.pagoEm && <Campo rotulo="Recebido em">{quando(d.pagoEm)}</Campo>}
                        {d.pago
                            ? <button type="button" onClick={() => onSalvar({ pago: false, pagoEm: null })} className="text-sm font-bold text-slate-600 hover:underline cursor-pointer">Desfazer pagamento</button>
                            : <button type="button" onClick={() => onSalvar({ pago: true, pagoEm: new Date().toISOString() })} className={`${btnVerde} w-full`}>Marcar como pago</button>}
                    </Cartao>

                    <div className="flex flex-wrap gap-x-5 gap-y-2 px-1">
                        {!['cancelado', 'concluido', 'orcamento'].includes(d.etapa) && (
                            <button type="button" onClick={() => window.confirm(`Cancelar o pedido ${d.numero}? Ele sai do quadro e continua no Histórico.`) && onEtapa('cancelado')} className="text-sm font-bold text-red-700 hover:underline cursor-pointer">Cancelar pedido</button>
                        )}
                        <button type="button" onClick={onExcluir} className="text-sm font-bold text-slate-600 hover:underline cursor-pointer">Excluir de vez</button>
                    </div>
                </div>
            </div>

            <Impressao><FolhaPedido loja={loja} d={d} itens={itens} resumo={resumo} data={quando(d.criadoEm, { dateStyle: 'short' })} /></Impressao>
        </div>
    );
}
