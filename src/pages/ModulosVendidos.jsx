import React, { useCallback, useEffect, useState } from 'react';
import { functions } from '../firebase';
import { Campo, Bloco, inputCls, btnPrimario } from './Impressao3D/ui';

const chamar = (nome, dados) => functions.httpsCallable(nome)(dados).then(r => r.data);

const situacao = (m) => {
    if (!m.ativo) return ['Desativado', 'text-slate-500'];
    if (m.expiraEm && m.expiraEm < Date.now()) return ['Vencido', 'text-red-700'];
    return [m.expiraEm ? `Ativo até ${new Date(m.expiraEm).toLocaleDateString('pt-BR')}` : 'Ativo sem vencimento', 'text-emerald-700'];
};

// Somente contas master: libera ou desativa módulos por loja
export default function ModulosVendidos() {
    const [lojas, setLojas] = useState(null);
    const [email, setEmail] = useState('');
    const [validade, setValidade] = useState('');
    const [msg, setMsg] = useState(null);
    const [salvando, setSalvando] = useState(false);

    const carregar = useCallback(() => chamar('listarModulos', {})
        .then(r => setLojas(r.lojas))
        .catch(err => setMsg({ erro: true, texto: `Não foi possível carregar a lista: ${err.message}` })), []);
    useEffect(() => { carregar(); }, [carregar]);

    const definir = async (emailLoja, ativo, data) => {
        setSalvando(true);
        setMsg(null);
        try {
            // Vale até o fim do dia escolhido
            await chamar('definirModulo', { email: emailLoja, modulo: 'custos3d', ativo, expiraEm: data ? new Date(`${data}T23:59:59`).getTime() : null });
            setMsg({ texto: `${ativo ? 'Liberado' : 'Desativado'} para ${emailLoja}.` });
            if (ativo) { setEmail(''); setValidade(''); }
            await carregar();
        } catch (err) {
            setMsg({ erro: true, texto: err.message });
        }
        setSalvando(false);
    };

    return (
        <div className="space-y-5 w-full max-w-4xl mx-auto text-slate-800">
            <h1 className="text-xl font-black text-slate-900">Módulos vendidos</h1>
            <Bloco titulo="Liberar Impressão 3D">
                <form onSubmit={e => { e.preventDefault(); definir(email.trim(), true, validade); }} className="grid grid-cols-1 sm:grid-cols-[1fr_12rem_auto] gap-3 items-start">
                    <Campo label="E-mail de login do lojista"><input type="email" required value={email} onChange={e => setEmail(e.target.value)} className={inputCls} /></Campo>
                    <Campo label="Válido até" dica="Vazio: sem vencimento"><input type="date" value={validade} onChange={e => setValidade(e.target.value)} className={inputCls} /></Campo>
                    <button type="submit" disabled={salvando} className={`${btnPrimario} sm:mt-5`}>Liberar</button>
                </form>
                {msg && <p role="status" className={`text-xs font-bold ${msg.erro ? 'text-red-700' : 'text-emerald-700'}`}>{msg.texto}</p>}
            </Bloco>
            <Bloco titulo="Lojas">
                {lojas && !lojas.length && <p className="text-sm text-slate-600">Nenhuma loja com o módulo.</p>}
                <ul className="divide-y divide-slate-100">
                    {(lojas || []).filter(l => l.custos3d).map(l => {
                        const [texto, cor] = situacao(l.custos3d);
                        return (
                            <li key={l.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                                <strong className="flex-1 min-w-48 break-all">{l.email}</strong>
                                <span className={`font-bold ${cor}`}>{texto}</span>
                                {l.custos3d.ativo && <button type="button" disabled={salvando} onClick={() => window.confirm(`Desativar o módulo de ${l.email}? Os dados são mantidos.`) && definir(l.email, false)} className="text-xs font-black text-red-700 cursor-pointer">Desativar</button>}
                            </li>
                        );
                    })}
                </ul>
            </Bloco>
        </div>
    );
}
