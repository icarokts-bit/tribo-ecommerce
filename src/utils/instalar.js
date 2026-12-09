import { useSyncExternalStore } from 'react';

// O Chrome e o Edge avisam uma única vez que o sistema pode ser instalado, às vezes
// antes de a tela existir. Por isso o aviso é guardado aqui, fora dos componentes.
let estado = { convite: null, instalado: false };
const ouvintes = new Set();
const mudar = (novo) => { estado = { ...estado, ...novo }; ouvintes.forEach(f => f()); };

if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); mudar({ convite: e, instalado: false }); });
    window.addEventListener('appinstalled', () => mudar({ convite: null, instalado: true }));
}

const assinar = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
export const useInstalacao = () => useSyncExternalStore(assinar, () => estado);

// O convite só vale uma vez; se a pessoa cancelar, o navegador manda outro depois.
export async function instalarAgora() {
    const { convite } = estado;
    if (!convite) return;
    mudar({ convite: null });
    await convite.prompt();
}

// Já está aberto como aplicativo?
export const abertoComoApp = () =>
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function aparelhoAtual(nav = window.navigator) {
    if (/android/i.test(nav.userAgent)) return 'android';
    // O iPad se apresenta como Mac, mas tem tela de toque
    if (/iphone|ipad|ipod/i.test(nav.userAgent) || (/macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1)) return 'ios';
    return 'computador';
}
