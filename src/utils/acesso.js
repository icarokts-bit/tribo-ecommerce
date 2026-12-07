import { db } from '../firebase';

// Contas master podem entrar sem confirmar o e-mail.
const EMAILS_MASTER = ['burger.tribo@gmail.com', 'icaro.kts@gmail.com'];

export const ehMaster = (user) => EMAILS_MASTER.includes(user?.email);
export const podeEntrarSemVerificar = ehMaster;

/**
 * Lê o crachá do usuário em acessos_funcionarios.
 * Retorna as permissões, ou { bloqueado: true } se o funcionário foi desativado.
 */
export async function carregarPermissoes(user) {
    const cracha = await db.collection('acessos_funcionarios').doc(user.uid).get();
    if (!cracha.exists) {
        return { isFuncionario: false, donoUid: user.uid, cargo: 'dono' };
    }
    const dados = cracha.data();
    if (dados.ativo === false || !dados.donoUid) return { bloqueado: true };
    return { isFuncionario: true, donoUid: dados.donoUid, cargo: dados.cargo || 'funcionario' };
}
