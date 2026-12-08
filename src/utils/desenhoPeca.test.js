// Rodar com: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { lerPecas, tamanhoPeca } from './desenhoPeca.js';

const ponto = (x, y, cx, cy, g) => {
    const a = g * Math.PI / 180;
    return `X${(cx + x * Math.cos(a) - y * Math.sin(a)).toFixed(3)} Y${(cy + x * Math.sin(a) + y * Math.cos(a)).toFixed(3)}`;
};
// Parede externa de uma caixa com medidas externas w x d, centrada em cx, cy
const caixa = (w, d, cx, cy, g = 0) => {
    const x = (w - 0.4) / 2, y = (d - 0.4) / 2;
    return [`G1 ${ponto(-x, -y, cx, cy, g)} F9000`, ...[[x, -y], [x, y], [-x, y], [-x, -y]].map(q => `G1 ${ponto(...q, cx, cy, g)} E1`)].join('\n');
};
const camadas = (n, f) => Array.from({ length: n }, (_, i) => `;HEIGHT:0.2\nG1 Z${((i + 1) * 0.2).toFixed(2)}\n${f(i)}`).join('\n');
const ler = async (texto, nome = 'a.gcode') => (await lerPecas([new File([texto], nome)])).map(p => tamanhoPeca(p));

test('mede só a peça: sem purga, saia, suporte, torre nem troca de filamento', async () => {
    const g = `M83\nG1 X0 Y0\nG1 X250 E9\n${camadas(50, () => `;TYPE:Skirt/Brim\n${caixa(90, 90, 100, 100)}\n;TYPE:Support material\n${caixa(80, 80, 100, 100)}\n;TYPE:External perimeter\n;WIDTH:0.4\n${caixa(40, 25, 100, 100)}\nM620 S1A\nG91\nG1 Z3\nG90\n${caixa(200, 200, 100, 100)}\nG91\nG1 Z-3\nG90\nM621 S1A\n;TYPE:Wipe tower\n${caixa(150, 20, 100, 100)}`)}`;
    assert.deepEqual(await ler(g), ['4 x 2,5 x 1 cm']);
});

test('separa os objetos da mesa, junta cópias e desfaz o giro do fatiador', async () => {
    const g = `M83\n${camadas(100, i => `; printing object A id:0 copy 0\n;TYPE:Outer wall\n;WIDTH:0.4\n${caixa(60, 20, 50, 50)}\n; stop printing object A id:0 copy 0\n; printing object A id:0 copy 1\n${caixa(60, 20, 150, 150, 33.3)}\n; stop printing object A id:0 copy 1${i < 10 ? `\n; printing object B id:1 copy 0\n${caixa(10, 10, 200, 20)}\n; stop printing object B id:1 copy 0` : ''}`)}`;
    assert.deepEqual(await ler(g), ['6 x 2 x 2 cm', '1 x 1 x 0,2 cm']);
});

test('sem identificação no arquivo, separa pela distância e oferece o conjunto', async () => {
    const g = `M83
${camadas(50, () => `;TYPE:Outer wall
;WIDTH:0.4
${caixa(30, 20, 50, 50)}
${caixa(30, 20, 84, 50)}
${caixa(15, 10, 50, 80)}`)}`;
    assert.deepEqual(await ler(g), ['3 x 2 x 1 cm', '1,5 x 1 x 1 cm', '6,4 x 4,5 x 1 cm']);
});

test('extrusão absoluta do Cura e círculo em arco', async () => {
    let e = 0;
    const cura = camadas(50, () => caixa(30, 30, 50, 50).replace(/E1/g, () => `E${++e}`));
    assert.deepEqual(await ler(`M82\nG92 E0\n;LAYER:0\n;MESH:x.stl\n;TYPE:WALL-OUTER\n${cura}`), ['3 x 3 x 1 cm']);
    const arco = `M83\n; FEATURE: Outer wall\n; LINE_WIDTH: 0.4\n; LAYER_HEIGHT: 0.2\n${camadas(50, () => 'G1 X120 Y100\nG3 X80 Y100 I-20 J0 E5\nG3 X120 Y100 I20 J0 E5\nG2 X120 Y100 I-20 J0 E5')}`;
    assert.deepEqual(await ler(arco), ['4 x 4 x 1 cm']);
});
