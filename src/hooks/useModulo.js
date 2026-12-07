import { useEffect, useState } from 'react';
import { db } from '../firebase';
import { ehMaster } from '../utils/acesso';

/**
 * Módulo vendido à parte. A liberação fica em modulos_loja/{donoUid}, que só o servidor grava
 * (function definirModulo). Retorna null enquanto carrega.
 */
export default function useModulo(modulo, donoUid, user) {
    const [estado, setEstado] = useState({ uid: null, liberado: false });
    const master = ehMaster(user);

    useEffect(() => {
        if (!donoUid || master) return;
        return db.doc(`modulos_loja/${donoUid}`).onSnapshot(s => {
            const m = s.data()?.[modulo];
            setEstado({ uid: donoUid, liberado: !!m?.ativo && (!m.expiraEm || m.expiraEm > Date.now()) });
        }, err => {
            console.error('Erro ao verificar módulo:', err);
            setEstado({ uid: donoUid, liberado: false });
        });
    }, [modulo, donoUid, master]);

    if (master) return true;
    return donoUid && estado.uid === donoUid ? estado.liberado : null;
}
