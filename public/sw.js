// Nada é guardado em cache: o aplicativo instalado abre sempre a versão publicada.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const SEM_INTERNET = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sem internet</title>
<body style="margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;box-sizing:border-box;text-align:center;background:#0f172a;color:#fff;font-family:system-ui,sans-serif">
<h1 style="margin:0;font-size:24px">Sem internet</h1><p style="margin:0;color:#cbd5e1">Confira a conexão e tente de novo.</p>
<button onclick="location.reload()" style="padding:14px 24px;border:0;border-radius:12px;background:#f59e0b;color:#0f172a;font-size:16px;font-weight:700">Tentar de novo</button>`;

// Só a abertura de páginas; as chamadas ao banco de dados seguem direto, sem passar por aqui.
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(SEM_INTERNET, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
