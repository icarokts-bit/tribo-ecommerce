# Tribo Sistemas — ERP + E-commerce

ERP SaaS para lojistas: financeiro, RH, gestão de pedidos e vitrine online por loja.

- **Front:** React 19 + Vite + Tailwind, hospedado na Vercel (push na `main` publica).
- **Back:** Firebase (Auth, Firestore, Cloud Functions v2) — projeto `tribo-ecommerce`, plano Blaze.

## Estrutura

| Caminho | O que é |
|---|---|
| `src/App.jsx` | Rotas, menu lateral e dados globais do ERP (`erpProps`) |
| `src/pages/Cardapio.jsx` + `templates/` | Vitrine pública em `/:slug` |
| `src/pages/Financeiro/`, `GestaoPedidos/` | Módulos do painel `/admin/*` |
| `src/pages/_desativado/` | Telas de assinatura do SaaS, guardadas para religar (ver LEIAME) |
| `src/utils/acesso.js` | Regra de login: e-mail verificado e crachá de funcionário |
| `functions/index.js` | Cloud Functions: clientes e pedidos da vitrine, funcionários, domínio |
| `firestore.rules` | Regras de segurança do banco |
| `scripts/` | Scripts administrativos (Admin SDK) |

Dados de cada loja ficam em `artifacts/tribo-burger-financeiro/users/{donoUid}/...`.
Funcionários acessam a loja do dono via `acessos_funcionarios/{uid}` (criado só pelo servidor).

## Desenvolvimento

```bash
npm install
npm run dev      # http://localhost:5173
npm run lint
npm run build
```

## Deploy — ordem importa

1. `npx firebase-tools deploy --only functions:default --project tribo-ecommerce`
2. Push na `main` (Vercel publica o front)
3. `npx firebase-tools deploy --only firestore:rules --project tribo-ecommerce`

Se o front for publicado antes das functions, a vitrine para de funcionar.

## Credenciais

Nunca commitar chaves de service account. Scripts em `scripts/` e `setupDB.cjs` usam:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\caminho\fora\do\projeto\chave.json"
```
