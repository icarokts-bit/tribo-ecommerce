// Dados da loja (Ajustes) usados nas folhas impressas.

// Perfil salvo em settings/loja. Contas antigas têm nome e logo em outro documento.
export const perfilDaLoja = (docs) => {
    const ordem = [...docs].sort((a, b) => (b.id === 'loja') - (a.id === 'loja'));
    const campo = (k) => ordem.find(d => d[k])?.[k] || '';
    return {
        ...Object.fromEntries(['nomeLoja', 'logoUrl', 'corPrincipal', 'whatsapp', 'telefone', 'endereco'].map(k => [k, campo(k)])),
        mostrarEndereco: ordem.find(d => 'mostrarEndereco' in d)?.mostrarEndereco,
    };
};

const luminancia = (hex) => [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);

// Cor escolhida em Ajustes. Cores claras recebem texto escuro para continuar legíveis.
export const paleta = (corLoja) => {
    const cor = /^#[0-9a-f]{6}$/i.test(corLoja || '') ? corLoja : '#0f766e';
    const clara = luminancia(cor) > 0.3;
    return { cor, suave: `${cor}14`, sobreCor: clara ? '#0f172a' : '#ffffff', texto: clara ? '#0f172a' : cor };
};

export const formatarTelefone = (valor) => {
    const n = String(valor || '').replace(/[^0-9]/g, '').replace(/^55(?=[0-9]{10,11}$)/, '');
    return n.length === 10 || n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : valor;
};
