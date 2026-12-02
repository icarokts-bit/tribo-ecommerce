# Telas desativadas — sistema de assinatura do SaaS

Desligadas do roteamento em 28/10/2026 e guardadas aqui para religar depois.
Nada nesta pasta é importado pelo App, então não entra no build.

| Arquivo | Função |
|---|---|
| Assinatura.jsx | Planos e dias restantes da assinatura (links de pagamento Asaas) |
| Bloqueio.jsx | Tela exibida quando a assinatura vence |
| PainelMaster.jsx | Lista de lojistas (`usuarios`) e renovação manual |
| MinhaConta.jsx | Dados da empresa (`empresas/{uid}`) e troca de senha |
| SupportWidget.jsx | Botão de suporte (WhatsApp + function `enviarEmailSuporte`, que ainda não existe) |

Antes de religar:
- PainelMaster lê/grava `usuarios` direto do navegador. As regras do Firestore bloqueiam isso;
  a renovação precisa virar uma Cloud Function restrita às contas master.
- O vencimento precisa ser checado no servidor/regras, não só na tela.
