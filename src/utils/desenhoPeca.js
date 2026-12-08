// Desenho da peça com as medidas, feito a partir dos movimentos do arquivo fatiado.
// Funciona com qualquer fatiador e não depende da miniatura, que nem todo arquivo traz.
import { fluxosGcode } from './lerFatiador.js';

const MAX_TRECHOS = 6e6;
const CAMPOS = 5; // x0, y0, x1, y1, z

// Não fazem parte da peça, ou ficam escondidos dentro dela
const IGNORAR = /support|skirt|brim|custom|prime|wipe|flush|raft|^(sparse infill|internal infill|fill|undefined)$/i;
const PAREDE = /^(outer wall|overhang wall|external perimeter|overhang perimeter|wall-outer)$/i;

// Lê "G1 X10 Y5 E.2" para v. Sem split nem regex: são milhões de linhas.
const v = { X: NaN, Y: NaN, Z: NaN, E: NaN, I: NaN, J: NaN };
const lerEixos = (l) => {
    v.X = v.Y = v.Z = v.E = v.I = v.J = NaN;
    for (let i = l.indexOf(' '); i >= 0;) {
        const c = l[i + 1];
        if (c === ';') return;
        const prox = l.indexOf(' ', i + 1);
        if (c in v) v[c] = parseFloat(prox < 0 ? l.slice(i + 2) : l.slice(i + 2, prox));
        i = prox;
    }
};

/** Recebe o G-code linha a linha e separa os trechos impressos de cada objeto da mesa. */
export function criarLeitor() {
    const objetos = new Map();
    let x = 0, y = 0, z = 0, e = 0, relativo = false, eRelativo = false;
    let nome = '', objeto = null, parede = false, valendo = false, pausado = false, largura = 0.42, camada = 0, total = 0;

    const guardar = (x0, y0, x1, y1) => {
        if (++total > MAX_TRECHOS) throw new Error('arquivo grande demais');
        if (!objeto) {
            objeto = objetos.get(nome) || { nome, n: 0, dados: new Float32Array(5120), largura: 0.42, base: Math.max(0, camada ? z - camada : 0) };
            objetos.set(nome, objeto);
        }
        if (objeto.n + CAMPOS > objeto.dados.length) {
            const maior = new Float32Array(objeto.dados.length * 2);
            maior.set(objeto.dados);
            objeto.dados = maior;
        }
        if (parede) objeto.largura = largura;
        const d = objeto.dados, i = objeto.n;
        d[i] = x0; d[i + 1] = y0; d[i + 2] = x1; d[i + 3] = y1; d[i + 4] = z;
        objeto.n += CAMPOS;
    };

    const arco = (x0, y0, x1, y1, i, j, horario) => {
        const cx = x0 + i, cy = y0 + j, raio = Math.hypot(i, j);
        const inicio = Math.atan2(y0 - cy, x0 - cx);
        let giro = Math.atan2(y1 - cy, x1 - cx) - inicio;
        if (horario && giro >= -1e-6) giro -= 2 * Math.PI;
        if (!horario && giro <= 1e-6) giro += 2 * Math.PI;
        const passos = Math.max(1, Math.ceil(Math.abs(giro) / 0.15));
        let ax = x0, ay = y0;
        for (let p = 1; p <= passos; p++) {
            const a = inicio + (giro * p) / passos;
            const bx = p === passos ? x1 : cx + raio * Math.cos(a), by = p === passos ? y1 : cy + raio * Math.sin(a);
            guardar(ax, ay, bx, by);
            ax = bx; ay = by;
        }
    };

    const trocarObjeto = (novo) => { if (novo !== nome) { nome = novo; objeto = null; } };

    const comentario = (l) => {
        let m;
        if ((m = l.match(/^;\s*(?:TYPE|FEATURE):\s*(.+)/))) {
            const t = m[1].trim();
            valendo = !IGNORAR.test(t);
            parede = PAREDE.test(t);
            pausado = false;
        } else if ((m = l.match(/^;\s*(?:LINE_)?WIDTH:\s*([\d.]+)/))) largura = Number(m[1]);
        else if ((m = l.match(/^;\s*(?:LAYER_)?HEIGHT:\s*([\d.]+)/) || l.match(/^;Layer height:\s*([\d.]+)/))) camada = Number(m[1]);
        else if ((m = l.match(/^; (?:start )?printing object,?\s*(.+)/))) trocarObjeto(m[1].trim());
        else if (/^; stop printing object/.test(l)) trocarObjeto('');
        else if ((m = l.match(/^;MESH:(.+)/))) trocarObjeto(m[1].trim() === 'NONMESH' ? '' : m[1].trim());
        else if (/^; CP TOOLCHANGE START/.test(l)) pausado = true;
        else if (/^; CP TOOLCHANGE END/.test(l)) pausado = false;
    };

    const linha = (l) => {
        const c = l.charCodeAt(0);
        if (c === 59) { comentario(l); return; }
        if (c === 77) { // M
            if (l.startsWith('M82')) eRelativo = false;
            else if (l.startsWith('M83')) eRelativo = true;
            else if (l.startsWith('M620 S')) pausado = true; // troca de filamento da Bambu
            else if (l.startsWith('M621 S')) pausado = false;
            else if (l.startsWith('M486 S')) trocarObjeto(l.startsWith('M486 S-') ? '' : l.slice(6).trim());
            return;
        }
        if (c === 69) { // E
            if (l.startsWith('EXCLUDE_OBJECT_START')) trocarObjeto(l.slice(20).trim());
            else if (l.startsWith('EXCLUDE_OBJECT_END')) trocarObjeto('');
            return;
        }
        if (c !== 71) return; // G
        const g = l.slice(1, 3).trim();
        // Sem mexer no modo do E: os fatiadores voltam do G91 contando que ele continuou igual
        if (g === '90') { relativo = false; return; }
        if (g === '91') { relativo = true; return; }
        const posicao = g === '92' && l[3] !== '.';
        if (!posicao && g !== '1' && g !== '0' && g !== '2' && g !== '3') return;

        lerEixos(l);
        const { X, Y, Z, E, I, J } = v, x0 = x, y0 = y, soma = relativo && !posicao;
        if (X === X) x = soma ? x + X : X;
        if (Y === Y) y = soma ? y + Y : Y;
        if (Z === Z) z = soma ? z + Z : Z;
        if (E !== E) return;
        const saiu = eRelativo ? E : E - e;
        if (!eRelativo || posicao) e = E;
        if (posicao || !valendo || pausado || saiu <= 0) return;
        if ((g === '2' || g === '3') && (I === I || J === J)) arco(x0, y0, x, y, I || 0, J || 0, g === '2');
        else if (x !== x0 || y !== y0) guardar(x0, y0, x, y);
    };

    return { linha, objetos: () => [...objetos.values()] };
}

// Pontas de cada faixa de 0,1 mm: bastam para medir em qualquer ângulo
const contorno = ({ dados, n }) => {
    const faixas = new Map();
    for (let i = 0; i < n; i += CAMPOS) {
        const x = dados[i + 2], y = dados[i + 3], k = Math.round(y * 10), f = faixas.get(k);
        if (!f) faixas.set(k, [x, y, x, y]);
        else {
            if (x < f[0]) { f[0] = x; f[1] = y; }
            if (x > f[2]) { f[2] = x; f[3] = y; }
        }
    }
    return [...faixas.values()].flat();
};

const extensao = (pontos, graus) => {
    const c = Math.cos(graus * Math.PI / 180), s = Math.sin(graus * Math.PI / 180);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pontos.length; i += 2) {
        const x = pontos[i] * c + pontos[i + 1] * s, y = pontos[i + 1] * c - pontos[i] * s;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
    }
    return { graus, x0, y0, x: x1 - x0, y: y1 - y0, area: (x1 - x0) * (y1 - y0) };
};

// O fatiador pode girar a peça para caber na mesa: mede no ângulo em que ela ocupa menos espaço
export function medir(objeto) {
    const pontos = contorno(objeto);
    const reto = extensao(pontos, 0);
    let melhor = reto;
    const tentar = (g) => { const r = extensao(pontos, g); if (r.area < melhor.area) melhor = r; };
    for (let g = 1; g < 90; g++) tentar(g);
    const centro = melhor.graus;
    for (let g = -9; g <= 9; g++) tentar(centro + g / 10);
    if (melhor.area > reto.area * 0.97) melhor = reto;
    let topo = 0;
    for (let i = 4; i < objeto.n; i += CAMPOS) if (objeto.dados[i] > topo) topo = objeto.dados[i];
    return { ...objeto, pontos, graus: melhor.graus, x: melhor.x + objeto.largura, y: melhor.y + objeto.largura, z: topo - objeto.base };
}

// Sem o nome dos objetos no arquivo (padrão em alguns fatiadores), separa o que está a mais de 2 mm de distância
export function separar(objeto) {
    const { dados: d, n } = objeto;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i += CAMPOS) {
        x0 = Math.min(x0, d[i], d[i + 2]); x1 = Math.max(x1, d[i], d[i + 2]);
        y0 = Math.min(y0, d[i + 1], d[i + 3]); y1 = Math.max(y1, d[i + 1], d[i + 3]);
    }
    const colunas = Math.floor(x1 - x0) + 3, celulas = colunas * (Math.floor(y1 - y0) + 3);
    if (!(celulas < 4e6)) return [objeto];
    const celula = (x, y) => (Math.floor(y - y0) + 1) * colunas + Math.floor(x - x0) + 1; // 1 mm, com borda vazia
    const grupo = new Int32Array(celulas); // -1 ocupada, depois o número do grupo
    for (let i = 0; i < n; i += CAMPOS) {
        const dx = d[i + 2] - d[i], dy = d[i + 3] - d[i + 1], passos = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))) || 1;
        for (let p = 0; p <= passos; p++) grupo[celula(d[i] + (dx * p) / passos, d[i + 1] + (dy * p) / passos)] = -1;
    }
    let grupos = 0;
    for (let c = 0; c < celulas; c++) {
        if (grupo[c] !== -1) continue;
        grupo[c] = ++grupos;
        for (const pilha = [c]; pilha.length;) {
            const a = pilha.pop();
            for (const l of [-colunas, 0, colunas]) for (const k of [-1, 0, 1]) {
                if (grupo[a + l + k] === -1) { grupo[a + l + k] = grupos; pilha.push(a + l + k); }
            }
        }
    }
    if (grupos < 2) return [objeto];
    const tamanhos = new Int32Array(grupos + 1);
    for (let i = 0; i < n; i += CAMPOS) tamanhos[grupo[celula(d[i], d[i + 1])]] += CAMPOS;
    const partes = Array.from({ length: grupos }, (_, g) => ({ ...objeto, n: 0, dados: new Float32Array(tamanhos[g + 1]) }));
    for (let i = 0; i < n; i += CAMPOS) {
        const p = partes[grupo[celula(d[i], d[i + 1])] - 1];
        for (let k = 0; k < CAMPOS; k++) p.dados[p.n++] = d[i + k];
    }
    return partes;
}

/** Peças diferentes do arquivo, da maior para a menor. Cópias iguais aparecem uma vez. "mesa" é o número da mesa, no conjunto todo dela. */
export async function lerPecas(files) {
    const todas = [], mesas = [];
    let mesa = 0;
    for (const file of files) for (const fluxo of await fluxosGcode(file)) {
        mesa++;
        const leitor = criarLeitor();
        const texto = new TextDecoder(), entrada = fluxo.getReader();
        let resto = '', lidos = 0;
        for (;;) {
            const { done, value } = await entrada.read();
            const linhas = (resto + (done ? texto.decode() : texto.decode(value, { stream: true }))).split('\n');
            resto = done ? '' : linhas.pop();
            for (const l of linhas) leitor.linha(l);
            if (done) break;
            lidos += value.length;
            if (lidos > 2e6) { lidos = 0; await new Promise(r => setTimeout(r)); } // não trava a tela
        }
        const objetos = leitor.objetos();
        const separados = objetos.filter(o => o.nome);
        const partes = separados.length ? separados : objetos.flatMap(separar);
        todas.push(...partes.map(medir));
        // Produto feito de partes soltas, como um nome em letras: dá para medir o conjunto
        if (!separados.length && partes.length > 1) mesas.push(...objetos.map(o => ({ ...medir(o), mesa })));
    }
    const vistas = new Set();
    const pecas = todas
        .sort((a, b) => b.x * b.y * b.z - a.x * a.y * a.z)
        .filter(p => {
            const chave = [...[p.x, p.y].map(Math.round).sort((a, b) => a - b), Math.round(p.z)].join();
            return !vistas.has(chave) && vistas.add(chave);
        });
    return [...pecas, ...mesas];
}

const cm = (mm) => Math.max(0.1, mm / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

// Medidas vistas de frente, com a peça girada "giro" graus na mesa
const medidas = (p, giro) => {
    const e = extensao(p.pontos, p.graus + giro);
    return [e.x + p.largura, e.y + p.largura, p.z];
};

/** Largura x profundidade x altura */
export const tamanhoPeca = (p, giro = 0) => `${medidas(p, giro).map(cm).join(' x ')} cm`;

/**
 * Sombreia a peça a partir de um mapa com a altura (mm) de cada pixel; NaN é fundo.
 * Na vista inclinada, altura e posição na tela bastam para saber a inclinação da superfície.
 */
function sombrear(mapa, larg, alt, esc, ce, se) {
    const raio = Math.max(2, Math.min(8, Math.ceil(0.3 * esc))); // alisa os degraus das camadas
    const salto = Math.max(0.8, (raio * 2.5) / esc);             // diferença maior que isso é outra superfície
    const alisar = (de, passo) => {
        const para = new Float32Array(de.length).fill(NaN);
        for (let i = 0; i < de.length; i++) {
            const z = de[i];
            if (z !== z) continue;
            let soma = z, n = 1;
            for (let k = 1; k <= raio; k++) {
                const a = de[i - k * passo], b = de[i + k * passo];
                // Aos pares, para não entortar a inclinação perto das bordas
                if (Math.abs(a - z) < salto && Math.abs(b - z) < salto) { soma += a + b; n += 2; } else break;
            }
            para[i] = soma / n;
        }
        return para;
    };
    let z = mapa;
    for (let v = 0; v < 2; v++) z = alisar(alisar(z, 1), larg);

    const imagem = new ImageData(larg, alt), px = imagem.data;
    for (let i = 0; i < z.length; i++) {
        if (z[i] !== z[i]) continue;
        let borda = false;
        const inclinacao = (passo) => {
            const a = z[i] - z[i - passo], b = z[i + passo] - z[i];
            const va = Math.abs(a) < salto, vb = Math.abs(b) < salto;
            if (!va || !vb) borda = true;
            return (va && vb ? (a + b) / 2 : va ? a : vb ? b : 0) * esc;
        };
        const nx = -inclinacao(1) / se, ny = (ce + inclinacao(larg)) / se; // na tela, y cresce para baixo
        const luz = Math.max(0, (nx * -0.45 + ny * 0.55 + 0.7) / Math.hypot(nx, ny, 1));
        const t = (0.3 + 0.7 * luz) * (borda ? 0.75 : 1);
        px[i * 4] = 190 * t; px[i * 4 + 1] = 211 * t; px[i * 4 + 2] = 235 * t; px[i * 4 + 3] = 255;
    }
    return imagem;
}

const LADO = 640, FONTE = 34, AFASTAR = 24;

/** Vista de frente, um pouco do alto e da direita, com as três medidas. Devolve um JPEG em data URL. */
export function desenharPeca(p, giro = 0) {
    const [W, D, H] = medidas(p, giro);
    const baixa = H < Math.max(W, D) * 0.3; // peça baixa é vista mais de cima
    const a = (baixa ? 30 : 20) * Math.PI / 180, elevacao = (baixa ? 55 : 25) * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(elevacao), se = Math.sin(elevacao);
    const projetar = (x, y, z) => [x * ca + y * sa, -(z * ce + (y * ca - x * sa) * se)];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fonte = `bold ${FONTE}px Arial, sans-serif`;
    ctx.font = fonte;

    const cantos = [[0, 0, 0], [W, 0, 0], [0, D, 0], [W, D, 0], [0, 0, H], [W, 0, H], [0, D, H], [W, D, H]].map(c => projetar(...c));
    const limites = (pts) => [Math.min(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[0])), Math.max(...pts.map(q => q[1]))];
    const [bx0, by0, bx1, by1] = limites(cantos);

    // Cada cota: aresta da caixa, lado para onde ela se afasta e texto
    const cotas = (esc) => [
        [[0, 0, 0], [0, 0, H], H, -1],
        [[0, 0, 0], [W, 0, 0], W, -1],
        [[W, 0, 0], [W, D, 0], D, 1],
    ].map(([de, ate, valor, lado], k) => {
        const [p0, p1] = [de, ate].map(c => projetar(...c).map(v => v * esc));
        const comp = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
        const t = [(p1[0] - p0[0]) / comp, (p1[1] - p0[1]) / comp];
        const n = k === 0 ? [-1, 0] : [lado * Math.abs(t[1]), Math.abs(t[0])];
        const texto = `${cm(valor)} cm`, larg = ctx.measureText(texto).width;
        const tx = (p0[0] + p1[0]) / 2 + n[0] * (AFASTAR + 14), ty = (p0[1] + p1[1]) / 2 + n[1] * (AFASTAR + 14) + (k ? FONTE * 0.4 : 0);
        return { p0, p1, t, n, comp, texto, tx, ty, lado, caixa: [[lado < 0 ? tx - larg : tx, ty - FONTE / 2], [lado < 0 ? tx : tx + larg, ty + FONTE / 2]] };
    });
    const tudo = (esc) => limites([[bx0 * esc, by0 * esc], [bx1 * esc, by1 * esc + AFASTAR], ...cotas(esc).flatMap(c => c.caixa)]);
    let tam = 520, esc, lim;
    do {
        tam -= 10;
        esc = tam / Math.max(bx1 - bx0, by1 - by0);
        lim = tudo(esc);
    } while (tam > 100 && (lim[2] - lim[0] > LADO - 20 || lim[3] - lim[1] > LADO - 20));

    canvas.width = LADO;
    canvas.height = Math.ceil(lim[3] - lim[1] + 20);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const ox = (LADO - lim[2] - lim[0]) / 2, oy = 10 - lim[1];

    // Gira os pontos da mesa para a peça ficar reta, encostada na origem
    const graus = p.graus + giro;
    const ext = extensao(p.pontos, graus);
    const c = Math.cos(graus * Math.PI / 180), s = Math.sin(graus * Math.PI / 180);
    const dx = p.largura / 2 - ext.x0, dy = p.largura / 2 - ext.y0;

    // De baixo para cima: vista do alto, uma camada só pode ser coberta pelas de cima
    const NITIDEZ = 2, larg = LADO * NITIDEZ, alt = canvas.height * NITIDEZ, e = esc * NITIDEZ;
    const mapa = new Float32Array(larg * alt).fill(NaN);
    const rx = Math.max(1, p.largura * 0.65 * e), ry = Math.max(1, p.largura * Math.max(0.65 * se, 0.4 * ce) * e);
    const d = p.dados;
    for (let i = 0; i < p.n; i += CAMPOS) {
        const x0 = d[i], y0 = d[i + 1], camada = d[i + 4], z = camada - p.base;
        // Junta os pedacinhos seguidos que, somados, não passam de um pixel da imagem final
        while (i + CAMPOS < p.n && Math.abs(d[i + 2] - x0) + Math.abs(d[i + 3] - y0) < NITIDEZ / e
            && d[i + 5] === d[i + 2] && d[i + 6] === d[i + 3] && d[i + 9] === camada) i += CAMPOS;
        const ax = x0 * c + y0 * s + dx, ay = y0 * c - x0 * s + dy;
        const bx = d[i + 2] * c + d[i + 3] * s + dx, by = d[i + 3] * c - d[i + 2] * s + dy;
        const u0 = (ax * ca + ay * sa) * e + ox * NITIDEZ, v0 = -(z * ce + (ay * ca - ax * sa) * se) * e + oy * NITIDEZ;
        const du = (bx * ca + by * sa) * e + ox * NITIDEZ - u0, dv = -(z * ce + (by * ca - bx * sa) * se) * e + oy * NITIDEZ - v0;
        const passos = Math.max(1, Math.ceil(Math.max(Math.abs(du) / rx, Math.abs(dv) / ry)));
        for (let k = 0; k <= passos; k++) {
            const u = u0 + (du * k) / passos, v = v0 + (dv * k) / passos;
            const ini = Math.max(0, Math.round(u - rx)), fim = Math.min(larg, Math.round(u + rx));
            for (let l = Math.max(0, Math.round(v - ry)), ate = Math.min(alt, Math.round(v + ry)); l < ate; l++) {
                for (let q = l * larg + ini, ultimo = l * larg + fim; q < ultimo; q++) mapa[q] = z;
            }
        }
    }
    const grande = document.createElement('canvas');
    grande.width = larg;
    grande.height = alt;
    grande.getContext('2d').putImageData(sombrear(mapa, larg, alt, e, ce, se), 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(grande, 0, 0, LADO, canvas.height);
    ctx.translate(ox, oy);

    ctx.strokeStyle = ctx.fillStyle = '#0f172a';
    ctx.font = fonte;
    ctx.textBaseline = 'middle';
    for (const q of cotas(esc)) {
        const [i0, i1] = [q.p0, q.p1].map(v => [v[0] + q.n[0] * AFASTAR, v[1] + q.n[1] * AFASTAR]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const [v, f] of [[q.p0, i0], [q.p1, i1]]) { ctx.moveTo(v[0] + q.n[0] * 8, v[1] + q.n[1] * 8); ctx.lineTo(f[0] + q.n[0] * 6, f[1] + q.n[1] * 6); }
        ctx.moveTo(...i0);
        ctx.lineTo(...i1);
        const seta = Math.min(12, q.comp / 3);
        for (const [v, dir] of [[i0, 1], [i1, -1]]) {
            for (const l of [-0.5, 0.5]) { ctx.moveTo(...v); ctx.lineTo(v[0] + seta * (dir * q.t[0] + l * q.n[0]), v[1] + seta * (dir * q.t[1] + l * q.n[1])); }
        }
        ctx.stroke();
        ctx.textAlign = q.lado < 0 ? 'right' : 'left';
        ctx.fillText(q.texto, q.tx, q.ty);
    }
    return canvas.toDataURL('image/jpeg', 0.75);
}
