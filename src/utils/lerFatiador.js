// Lê tempo e gramas do arquivo do fatiador, no próprio navegador (nada é enviado).
// .gcode: Cura, PrusaSlicer, OrcaSlicer, Bambu Studio. .3mf: só quando já fatiado (.gcode.3mf).

const PEDACO = 512 * 1024; // os dados ficam no começo ou no fim do arquivo
const DENSIDADE_PLA = 1.24, RAIO_MM = 1.75 / 2;

const somar = (lista) => lista.split(/[,;]/).reduce((s, v) => s + (parseFloat(v) || 0), 0);

const duracaoEmSegundos = (t) => {
    const p = (u) => Number(t.match(new RegExp(`(\\d+)\\s*${u}(?![a-z])`, 'i'))?.[1] || 0);
    return p('d') * 86400 + p('h') * 3600 + p('m') * 60 + p('s');
};

// Cor e tipo de cada filamento usado, na ordem dos pesos. Vazio se o arquivo não deixa claro.
function filamentosUsados(texto, quantos) {
    const lista = (chave) => (texto.match(new RegExp(`^; ${chave} = (.+)`, 'm'))?.[1] || '').split(';').map(v => v.replace(/"/g, '').trim());
    const cores = lista('filament_colou?r'), tipos = lista('filament_type');
    const ids = (texto.match(/^; filament:\s*([\d, ]+)/m)?.[1] || cores.map((_, i) => i + 1).join()).split(',').map(Number).sort((a, b) => a - b);
    const claro = ids.length === quantos;
    return Array.from({ length: quantos }, (_, i) => {
        const cor = claro ? cores[ids[i] - 1] : '';
        return /^#[0-9a-f]{6}/i.test(cor || '') ? { cor: cor.slice(0, 7).toUpperCase(), tipo: tipos[ids[i] - 1] || '' } : { cor: '', tipo: '' };
    });
}

export function interpretarGcode(texto) {
    const tempo = texto.match(/total estimated time\s*[:=]\s*([^;\r\n]+)/i)
        || texto.match(/estimated printing time \(normal mode\)\s*=\s*([^;\r\n]+)/i);
    const tempoCura = texto.match(/^;TIME:(\d+)/m);
    const segundos = tempo ? duracaoEmSegundos(tempo[1]) : Number(tempoCura?.[1] || 0);

    let filamentos = [], estimado = false;
    const peso = texto.match(/total filament weight \[g\]\s*[:=]\s*([\d., ]+)/i)
        || texto.match(/^;\s*filament used \[g\]\s*=\s*([\d.,; ]+)/im);
    const metros = texto.match(/^;Filament used:\s*([^\r\n]+)/im);
    if (peso && somar(peso[1]) > 0) {
        filamentos = peso[1].split(/[,;]/).map(v => parseFloat(v) || 0).filter(v => v > 0);
    } else if (metros) {
        // O Cura só informa metros: converte assumindo PLA 1,75 mm
        estimado = true;
        filamentos = metros[1].split(',').map(v => parseFloat(v) || 0).filter(v => v > 0)
            .map(m => (m * 1000 * Math.PI * RAIO_MM ** 2 / 1000) * DENSIDADE_PLA);
    }
    return { segundos, filamentos, usados: filamentosUsados(texto, filamentos.length), estimado };
}

// Metadata/slice_info.config do .gcode.3mf: uma entrada <plate> por mesa
export function interpretarSliceInfo(xml) {
    let segundos = 0;
    const porFilamento = {}, dados = {};
    const mesas = xml.match(/<plate>[\s\S]*?<\/plate>/g) || [];
    for (const mesa of mesas) {
        segundos += Number(mesa.match(/key="prediction"\s+value="([\d.]+)"/)?.[1] || 0);
        const fil = mesa.match(/<filament\b[^>]*>/g) || [];
        for (const f of fil) {
            const id = f.match(/\bid="([^"]+)"/)?.[1] || '1';
            dados[id] = { cor: (f.match(/\bcolor="(#[0-9a-f]{6})/i)?.[1] || '').toUpperCase(), tipo: f.match(/\btype="([^"]*)"/)?.[1] || '' };
            porFilamento[id] = (porFilamento[id] || 0) + Number(f.match(/used_g="([\d.]+)"/)?.[1] || 0);
        }
        if (!fil.length) porFilamento['1'] = (porFilamento['1'] || 0) + Number(mesa.match(/key="weight"\s+value="([\d.]+)"/)?.[1] || 0);
    }
    const ids = Object.keys(porFilamento).filter(id => porFilamento[id] > 0);
    return { segundos, filamentos: ids.map(id => porFilamento[id]), usados: ids.map(id => dados[id] || { cor: '', tipo: '' }), estimado: false, mesas: mesas.length };
}

// Lista os arquivos de um zip; cada um só é lido quando aberto
async function listarZip(file) {
    const base = Math.max(0, file.size - 66000);
    const fim = new DataView(await file.slice(base).arrayBuffer());
    let e = fim.byteLength - 22;
    while (e >= 0 && fim.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return [];
    const tam = fim.getUint32(e + 12, true), ini = fim.getUint32(e + 16, true);
    const dir = new DataView(await file.slice(ini, ini + tam).arrayBuffer());
    const arquivos = [];
    for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
        const nLen = dir.getUint16(p + 28, true);
        const metodo = dir.getUint16(p + 10, true), comp = dir.getUint32(p + 20, true), local = dir.getUint32(p + 42, true);
        arquivos.push({
            nome: new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nLen)),
            abrir: async () => {
                const cab = new DataView(await file.slice(local, local + 30).arrayBuffer());
                const dados = local + 30 + cab.getUint16(26, true) + cab.getUint16(28, true);
                const fluxo = file.slice(dados, dados + comp).stream();
                return metodo === 0 ? fluxo : fluxo.pipeThrough(new DecompressionStream('deflate-raw'));
            },
        });
        p += 46 + nLen + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
    }
    return arquivos;
}

/** G-code de cada mesa do arquivo, para leitura aos poucos */
export async function fluxosGcode(file) {
    if (!file.name.toLowerCase().endsWith('.3mf')) return [file.stream()];
    const mesas = (await listarZip(file)).filter(a => /^Metadata\/plate_\d+\.gcode$/.test(a.nome));
    return Promise.all(mesas.map(a => a.abrir()));
}

export async function lerArquivoFatiador(file) {
    const nome = file.name.toLowerCase();
    let r;
    if (nome.endsWith('.3mf')) {
        const info = (await listarZip(file)).find(a => a.nome === 'Metadata/slice_info.config');
        const xml = info && await new Response(await info.abrir()).text();
        r = xml && interpretarSliceInfo(xml);
        if (!r || (!r.segundos && !r.filamentos.length)) throw new Error('Este .3mf é só o projeto, sem o fatiamento. Fatie a peça e exporte o arquivo fatiado (.gcode ou .gcode.3mf).');
    } else if (nome.endsWith('.gcode') || nome.endsWith('.gco') || nome.endsWith('.g')) {
        const texto = file.size <= PEDACO * 2
            ? await file.text()
            : `${await file.slice(0, PEDACO).text()}\n${await file.slice(-PEDACO).text()}`;
        r = interpretarGcode(texto);
        if (!r.segundos && !r.filamentos.length) throw new Error('Não achei tempo nem peso neste arquivo. Preencha os campos manualmente.');
    } else {
        throw new Error('Formato não suportado. Use .gcode ou .gcode.3mf; para resina, preencha manualmente.');
    }
    const min = Math.round(r.segundos / 60);
    return { ...r, horas: Math.floor(min / 60), minutos: min % 60, nome: file.name.replace(/(\.gcode)?\.(3mf|gcode|gco|g)$/i, '').replace(/[_]+/g, ' ') };
}

/** Produto impresso em várias mesas, um arquivo por mesa: soma tempo e material. Mesma cor e tipo viram uma linha. */
export async function lerArquivosFatiador(files) {
    const lidos = [];
    for (const file of files) {
        try { lidos.push(await lerArquivoFatiador(file)); } catch (err) { throw files.length > 1 ? new Error(`${file.name}: ${err.message}`) : err; }
    }
    const materiais = [];
    for (const r of lidos) {
        r.filamentos.forEach((gramas, i) => {
            const { cor, tipo } = r.usados[i];
            const igual = cor && materiais.find(m => m.cor === cor && m.tipo === tipo);
            if (igual) igual.gramas += gramas;
            else materiais.push({ cor, tipo, gramas });
        });
    }
    const min = Math.round(lidos.reduce((s, r) => s + r.segundos, 0) / 60);
    return {
        nome: lidos[0].nome, materiais, horas: Math.floor(min / 60), minutos: min % 60,
        mesas: lidos.reduce((s, r) => s + (r.mesas || 1), 0),
        estimado: lidos.some(r => r.estimado),
        semTempo: lidos.some(r => !r.segundos), semPeso: lidos.some(r => !r.filamentos.length),
    };
}
