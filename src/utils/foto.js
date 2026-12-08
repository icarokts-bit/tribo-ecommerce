/**
 * Reduz a foto e devolve em data URL. Ela fica dentro do documento da peça no Firestore
 * (limite de 1 MB), e a lista carrega todas de uma vez: por isso 480 px, suficiente para imprimir.
 */
export async function reduzirFoto(file, lado = 480) {
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; // PNG transparente ficaria preto em JPEG
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.75);
    } catch {
        throw new Error('Não foi possível abrir essa foto. Use JPG, PNG ou WebP.');
    } finally {
        URL.revokeObjectURL(url);
    }
}
