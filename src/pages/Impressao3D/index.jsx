import React, { useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { db } from '../../firebase';
import useModulo from '../../hooks/useModulo';
import { perfilDaLoja } from '../../utils/loja';
import { numeroOrcamento, pedidoDoOrcamento } from '../../utils/orcamento';
import { CONFIG_PADRAO, canalComFrete, gerarFicha } from '../../utils/custos3d';
import Calculadora from './Calculadora';
import Pecas from './Pecas';
import Impressoras from './Impressoras';
import Orcamento from './Orcamento';
import Orcamentos from './Orcamentos';
import Apresentacao from './Apresentacao';

const Carregando = () => <p className="p-8 text-sm font-bold text-slate-500">Carregando...</p>;

const explicar = (err) => new Error(err?.code === 'permission-denied'
    ? 'Sem permissão para salvar. Confira se o módulo está ativo para esta loja.'
    : `Não foi possível salvar: ${err.message}`);

// Itens antigos do Estoque usam outros nomes de campo
const normalizarInsumo = (i) => {
    const un = String(i.unidade || i.unit || 'un').toLowerCase();
    return {
        id: i.id,
        nome: i.nome || i.name || 'Sem nome',
        unidade: un === 'kg' ? 'g' : un === 'l' ? 'ml' : un,
        custoUnitario: i.custoUnitario || i.precoCusto || i.price || i.valor || 0,
    };
};

// Ao reabrir, mostra o preço que foi salvo em vez de trocar pelo sugerido do dia
const paraEditar = (peca) => peca && { ...peca, precoVenda: String(peca.precoSalvo ?? '').replace('.', ',') };

function Pagina({ titulo, children }) {
    return (
        <div className="space-y-5 w-full max-w-7xl mx-auto text-slate-800">
            <h1 className="text-xl font-black text-slate-900">{titulo}</h1>
            {children}
        </div>
    );
}

export default function Impressao3D({ user, donoUid }) {
    const liberado = useModulo('custos3d', donoUid, user);
    if (liberado === null) return <Carregando />;
    return liberado ? <Modulo key={donoUid} donoUid={donoUid} /> : <Apresentacao email={user?.email} />;
}

function Modulo({ donoUid }) {
    const base = `artifacts/tribo-burger-financeiro/users/${donoUid}`;
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const editar = useLocation().state?.orcamento;
    const consultaOrcamentos = useCallback(() => db.collection(`${base}/modulo_custos3d`).where('tipo', '==', 'orcamento'), [base]);
    const [docs, setDocs] = useState(null);
    const [insumos, setInsumos] = useState(null);
    const [categorias, setCategorias] = useState([]);
    const [taxas, setTaxas] = useState(null); // tarifas já usadas em Custos de Produtos
    const [loja, setLoja] = useState({}); // nome, logo e contato do orçamento
    const [erro, setErro] = useState('');

    useEffect(() => {
        const falhou = (err) => { console.error(err); setErro('Não foi possível carregar os dados. Recarregue a página.'); };
        const lista = (s) => s.docs.map(d => ({ ...d.data(), id: d.id }));
        const u1 = db.collection(`${base}/modulo_custos3d`).where('tipo', 'in', ['impressora', 'peca', 'config']).onSnapshot(s => setDocs(lista(s)), falhou);
        const u2 = db.collection(`${base}/estoque`).onSnapshot(s => setInsumos(lista(s).map(normalizarInsumo)), falhou);
        db.doc(`${base}/delivery/catalog_state`).get().then(d => setCategorias(d.data()?.categories || [])).catch(console.error);
        db.collection(`${base}/settings`).get().then(s => setLoja(perfilDaLoja(lista(s)))).catch(console.error);
        db.doc(`${base}/settings/cost_rates`).get().then(d => setTaxas(d.data() || {})).catch(() => setTaxas({}));
        return () => { u1(); u2(); };
    }, [base]);

    if (erro) return <p role="alert" className="p-8 text-sm font-bold text-red-700">{erro}</p>;
    if (!docs || !insumos || !taxas) return <Carregando />;

    const impressoras = docs.filter(d => d.tipo === 'impressora');
    const pecas = docs.filter(d => d.tipo === 'peca');
    const config = {
        ...CONFIG_PADRAO,
        tarifaKwh: taxas.tarifaKwh ?? CONFIG_PADRAO.tarifaKwh,
        custoHoraMaoDeObra: taxas.custoHoraMaoDeObra ?? CONFIG_PADRAO.custoHoraMaoDeObra,
        taxaFalhaPerc: taxas.taxaFalhaPadrao ?? CONFIG_PADRAO.taxaFalhaPerc,
        ...docs.find(d => d.id === 'config'),
    };

    const gravar = (id, dados) => db.doc(`${base}/modulo_custos3d/${id}`)
        .set({ ...dados, id, updatedAt: new Date().toISOString() })
        .catch(err => { throw explicar(err); });

    // Salva a peça e a ficha correspondente, que o Catálogo usa em "Importar de uma Ficha Técnica"
    const salvarPeca = async (form, { calc, canal, preco, impressora, destino }) => {
        const id = form.id || crypto.randomUUID();
        const ficha = gerarFicha(id, form, calc, { impressora, insumos, config, canal: canalComFrete(canal, form), preco });
        // Dimensões preenchidas depois em Custos de Produtos não são sobrescritas
        if (form.id) ['comprimento', 'largura', 'altura'].forEach(k => delete ficha[k]);
        const batch = db.batch();
        batch.set(db.doc(`${base}/modulo_custos3d/${id}`), {
            ...form, id, tipo: 'peca', canalId: canal.id, precoSalvo: preco, updatedAt: new Date().toISOString(),
        });
        batch.set(db.doc(`${base}/ecommerce_products/${id}`), ficha, { merge: true });
        await batch.commit().catch(err => { throw explicar(err); });
        navigate(`/admin/impressao-3d/${destino === 'orcamento' ? `novo-orcamento?peca=${id}` : 'pecas'}`);
    };

    // O contador e o orçamento são gravados juntos: dois usuários ao mesmo tempo não repetem número
    const salvarOrcamento = async (dados, imprimir) => {
        const id = editar?.id || crypto.randomUUID();
        const contador = db.doc(`${base}/modulo_custos3d/contador_orcamento`);
        await db.runTransaction(async (t) => {
            const numero = editar?.numero || ((await t.get(contador)).data()?.ultimo || 0) + 1;
            if (!editar) t.set(contador, { tipo: 'contador', ultimo: numero });
            // O pedido já lançado continua ligado: aprovar de novo não cria outro
            const lancado = editar?.pedidoId ? { pedidoId: editar.pedidoId, pedidoNumero: editar.pedidoNumero } : {};
            t.set(db.doc(`${base}/modulo_custos3d/${id}`), { ...dados, ...lancado, id, numero, tipo: 'orcamento', status: 'aberto', updatedAt: new Date().toISOString() });
        }).catch(err => { throw explicar(err); });
        navigate(`/admin/impressao-3d/orcamentos${imprimir ? `?ver=${id}` : ''}`, { replace: true, state: imprimir ? { imprimir } : null });
    };

    const mudarStatus = (orc, status) => db.doc(`${base}/modulo_custos3d/${orc.id}`)
        .update({ status, updatedAt: new Date().toISOString() })
        .catch(err => alert(explicar(err).message));

    // Aprova e cria o pedido na coluna de produção da Gestão de Pedidos, com o mesmo contador
    // de números do quadro. Tudo junto: ou fica o pedido e o orçamento aprovado, ou nada.
    const lancarPedido = async (orc) => {
        const orcRef = db.doc(`${base}/modulo_custos3d/${orc.id}`);
        const contador = db.doc(`${base}/settings/order_counter`);
        const pedidoId = crypto.randomUUID();
        try {
            await db.runTransaction(async (t) => {
                const [atual, cont] = [await t.get(orcRef), await t.get(contador)];
                const agora = new Date();
                const quando = agora.toISOString();
                if (!atual.exists) throw new Error('o orçamento foi excluído.');
                if (atual.data().pedidoId) {
                    t.update(orcRef, { status: 'aprovado', updatedAt: quando });
                    return;
                }
                const numero = Number(cont.data()?.lastOrderNumber || 0) + 1;
                const pedido = pedidoDoOrcamento(atual.data(), numero, pedidoId, agora);
                t.set(contador, { lastOrderNumber: numero, updatedAt: quando }, { merge: true });
                t.set(db.doc(`${base}/orders/${pedidoId}`), pedido);
                t.update(orcRef, { status: 'aprovado', pedidoId, pedidoNumero: pedido.orderNumber, updatedAt: quando });
            });
        } catch (err) {
            alert(explicar(err).message);
        }
    };

    const excluir = async (pergunta, caminhos) => {
        if (!window.confirm(pergunta)) return;
        const batch = db.batch();
        caminhos.forEach(c => batch.delete(db.doc(`${base}/${c}`)));
        await batch.commit().catch(err => alert(explicar(err).message));
    };

    const comuns = { impressoras, insumos, config };
    const pecaId = params.get('peca');
    const copiar = params.get('copiar');
    const original = copiar && pecas.find(p => p.id === copiar);
    // Cópia para criar uma variação: sem o id e sem preço, que é sugerido de novo pelo custo dela
    const copia = original && { ...original, id: undefined, nome: `${original.nome} (cópia)`, precoVenda: '', atacado: [] };
    const usadaEm = (p) => pecas.filter(k => (k.componentes || []).some(c => c.pecaId === p.id)).map(k => `"${k.nome}"`);

    return (
        <Routes>
            <Route path="calculadora" element={
                <Pagina titulo="Calculadora de custo">
                    <Calculadora key={pecaId || (copia ? `copia-${copiar}` : 'nova')} peca={copia || paraEditar(pecas.find(p => p.id === pecaId))} pecas={pecas} categorias={categorias} onSalvar={salvarPeca} {...comuns} />
                </Pagina>
            } />
            <Route path="pecas" element={
                <Pagina titulo="Peças e margens">
                    <Pecas pecas={pecas} {...comuns}
                        onExcluir={p => excluir(`Excluir "${p.nome}" e a ficha dela em Custos de Produtos? O produto no site não é apagado.${usadaEm(p).length ? ` Ela faz parte de ${usadaEm(p).join(', ')}, que vão ficar sem o custo dela.` : ''}`, [`modulo_custos3d/${p.id}`, `ecommerce_products/${p.id}`])} />
                </Pagina>
            } />
            <Route path="novo-orcamento" element={
                <Pagina titulo={editar ? 'Editar orçamento' : 'Novo orçamento'}>
                    <Orcamento key={editar?.id || pecaId || 'novo'} pecas={pecas} insumos={insumos} loja={loja} pecaInicial={pecaId} editar={editar} onSalvar={salvarOrcamento} />
                </Pagina>
            } />
            <Route path="orcamentos" element={
                <Pagina titulo="Orçamentos">
                    <Orcamentos consulta={consultaOrcamentos} verId={params.get('ver')} pecas={pecas} loja={loja} onStatus={mudarStatus} onLancar={lancarPedido}
                        onExcluir={o => excluir(`Excluir o orçamento ${numeroOrcamento(o.numero)}? Esse número não será usado de novo.`, [`modulo_custos3d/${o.id}`])} />
                </Pagina>
            } />
            <Route path="impressoras" element={
                <Pagina titulo="Impressoras e custos">
                    <Impressoras impressoras={impressoras} config={config}
                        onSalvarImpressora={f => gravar(f.id || crypto.randomUUID(), { ...f, tipo: 'impressora' })}
                        onExcluirImpressora={i => excluir(`Excluir a impressora "${i.nome}"? As peças que usam ela vão pedir outra impressora.`, [`modulo_custos3d/${i.id}`])}
                        onSalvarConfig={c => gravar('config', { ...c, tipo: 'config' })} />
                </Pagina>
            } />
            <Route path="*" element={<Navigate to="/admin/impressao-3d/calculadora" replace />} />
        </Routes>
    );
}
