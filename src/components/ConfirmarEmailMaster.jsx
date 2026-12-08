import React, { useEffect, useState } from 'react';
import { ehMaster } from '../utils/acesso';

/**
 * Contas master entram sem confirmar o e-mail, mas o banco e as functions só aceitam
 * master com e-mail confirmado. Este aviso dá o caminho para confirmar.
 */
export default function ConfirmarEmailMaster({ user }) {
    const [msg, setMsg] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const confirmado = !!user?.emailVerified;

    // E-mail já confirmado, mas o login guardado ainda é de antes: renova sem precisar sair
    useEffect(() => {
        if (!ehMaster(user) || !confirmado) return;
        user.getIdTokenResult()
            .then(r => (r.claims.email_verified ? null : user.getIdToken(true)))
            .catch(console.error);
    }, [user, confirmado]);

    if (!ehMaster(user) || confirmado) return null;

    const executar = async (acao) => {
        setOcupado(true);
        setMsg('');
        try {
            await acao();
        } catch (err) {
            setMsg(err.code === 'auth/too-many-requests' ? 'Muitas tentativas. Aguarde alguns minutos.' : `Não deu certo: ${err.message}`);
        }
        setOcupado(false);
    };
    const enviar = () => executar(async () => {
        await user.sendEmailVerification();
        setMsg(`Link enviado para ${user.email}. Veja também o spam.`);
    });
    const conferir = () => executar(async () => {
        await user.reload();
        if (!user.emailVerified) return setMsg('Ainda não confirmado. Abra o link que chegou no e-mail.');
        await user.getIdToken(true);
        window.location.reload();
    });

    const botao = 'px-4 py-2 rounded-xl text-sm font-black cursor-pointer disabled:opacity-50';
    return (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-3 text-amber-950 w-full max-w-7xl mx-auto mb-5">
            <p className="text-sm font-bold">Confirme o e-mail {user.email} para salvar no módulo Impressão 3D e liberar lojas.</p>
            <div className="flex flex-wrap gap-2">
                <button type="button" disabled={ocupado} onClick={enviar} className={`${botao} bg-amber-900 text-white`}>Enviar link de confirmação</button>
                <button type="button" disabled={ocupado} onClick={conferir} className={`${botao} bg-white border border-amber-300`}>Já confirmei</button>
            </div>
            {msg && <p role="status" className="text-sm">{msg}</p>}
        </div>
    );
}
