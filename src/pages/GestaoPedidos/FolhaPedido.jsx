import React from 'react';
import { Dado } from '../../components/Impressao';
import { formatMoney } from '../../utils/finance';
import { formatarTelefone, paleta } from '../../utils/loja';

const Valor = ({ rotulo, valor }) => (
    <div className="flex justify-between gap-4"><span className="text-slate-600">{rotulo}</span><span className="font-bold tabular-nums">{formatMoney(valor)}</span></div>
);

/** Folha do pedido para separar, embalar ou mandar junto com a encomenda. */
export default function FolhaPedido({ loja, d, itens, resumo, data }) {
    const { cor, suave, sobreCor, texto } = paleta(loja.corPrincipal);
    const contato = [formatarTelefone(loja.whatsapp || loja.telefone), loja.mostrarEndereco !== false && loja.endereco].filter(Boolean);
    const unidades = itens.reduce((s, i) => s + i.qtd, 0);

    return (
        <div className="text-sm text-slate-900 space-y-5" style={{ printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}>
            <div className="flex items-center gap-5">
                {loja.logoUrl && <img src={loja.logoUrl} alt="" className="w-24 h-24 rounded-2xl object-contain shrink-0" />}
                <div className="min-w-0">
                    <span className="block text-2xl font-black" style={{ color: texto }}>{d.etapa === 'orcamento' ? 'Orçamento' : 'Pedido'} {d.numero}</span>
                    <strong className="block text-base break-words">{loja.nomeLoja}</strong>
                    {contato.map(c => <span key={c} className="block text-slate-600 break-words">{c}</span>)}
                </div>
            </div>

            <div className="grid grid-cols-3 gap-x-6 gap-y-3 rounded-xl p-4" style={{ backgroundColor: suave }}>
                <Dado rotulo="Cliente">{d.cliente}</Dado>
                <Dado rotulo="Telefone">{formatarTelefone(d.telefone) || 'Não informado'}</Dado>
                <Dado rotulo="Data">{data}</Dado>
                <Dado rotulo="Forma de envio">{d.envio || 'Não definida'}</Dado>
                <Dado rotulo="Pagamento">{d.pagamento || 'Não definido'}{d.pago ? ', pago' : ''}</Dado>
                {d.rastreio && <Dado rotulo="Rastreio">{d.rastreio}</Dado>}
                {!d.retirada && <Dado rotulo="Endereço de entrega" className="col-span-3">{d.endereco || 'Não informado'}{d.cep && !d.endereco.includes(d.cep) && `, CEP ${d.cep}`}</Dado>}
            </div>

            <div className="divide-y divide-slate-200">
                {!itens.length && <p className="font-bold">{resumo}</p>}
                {itens.map(i => (
                    <div key={i.chave} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0 break-inside-avoid">
                        {i.foto && <img src={i.foto} alt="" className="w-24 h-24 rounded-xl object-cover shrink-0" />}
                        <div className="flex-1 min-w-0">
                            <strong className="block text-base font-black break-words">{i.nome}</strong>
                            <span className="block text-slate-600">{i.qtd} x {formatMoney(i.preco)}</span>
                            {i.tamanho && <span className="block text-slate-600">{i.tamanho}</span>}
                        </div>
                        {i.desenho && <img src={i.desenho} alt="" className="w-48 shrink-0" />}
                        <strong className="text-base font-black tabular-nums shrink-0">{formatMoney(i.total)}</strong>
                    </div>
                ))}
            </div>

            <div className="break-inside-avoid space-y-4">
                <div className="ml-auto w-64 space-y-1">
                    <Valor rotulo="Subtotal" valor={d.subtotal} />
                    <Valor rotulo="Frete" valor={d.frete} />
                    {d.desconto > 0 && <Valor rotulo="Desconto" valor={-d.desconto} />}
                </div>
                <div className="flex items-center justify-between gap-4 rounded-xl px-5 py-4" style={{ backgroundColor: cor, color: sobreCor }}>
                    <span className="text-base font-bold">Total{unidades > 0 && <span className="font-medium"> ({unidades} {unidades === 1 ? 'item' : 'itens'})</span>}</span>
                    <strong className="text-2xl font-black tabular-nums">{formatMoney(d.total)}</strong>
                </div>
                {d.observacoes && <div><strong className="block mb-1">Observações</strong><p className="text-slate-700 whitespace-pre-wrap break-words">{d.observacoes}</p></div>}
            </div>
        </div>
    );
}
