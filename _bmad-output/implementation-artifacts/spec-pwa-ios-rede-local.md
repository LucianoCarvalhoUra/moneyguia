---
title: "Preparar MoneyGuia para Safari iOS e instalação PWA"
type: "feature"
created: "2026-11-17"
status: "done"
route: "oneshot"
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problema:** A aplicação precisa ser acessível na rede Wi-Fi local e oferecer uma experiência adequada no Safari do iPhone, incluindo instalação pela Tela de Início.

**Abordagem:** Configurar o servidor Vite para a rede local, metadados iOS e manifesto PWA com ícones, proteger o layout contra áreas seguras e evitar zoom automático em campos, além de documentar acesso e allowlist de redirecionamentos Supabase.

</frozen-after-approval>

## Implementation Notes

- `vite.config.ts` agora anuncia o servidor na rede local; `index.html` inclui metadados Apple, viewport e manifesto estático, sem service worker (uso offline não foi solicitado).
- `public/manifest.json` configura instalação standalone em portrait. `public/pwa-192x192.png` e `public/pwa-512x512.png` foram gerados a partir do ícone Apple existente; a versão 512 não declara finalidade maskable.
- `src/index.css` protege o layout autenticado com as áreas seguras e mantém campos de entrada com 16px em telas móveis. A restrição de zoom do viewport foi mantida conforme pedido.
- `README.md` documenta execução, acesso pelo IPv4 e URLs de redirecionamento do Supabase, incluindo a recomendação HTTPS para redirecionamentos fora de localhost. Os links locais devem ser ajustados se o IPv4 mudar.
- Verificações: `npm run build` passou; manifesto e ícones foram encontrados no `dist`; Vite respondeu HTTP 200 via `127.0.0.1` e via IPv4 Wi-Fi. `npx eslint vite.config.ts` passou. `npm run lint` e o lint do `Layout.tsx` apontam erros preexistentes fora das linhas alteradas (`ReportsIA.tsx` e `Layout.tsx:57`).

## Review Triage Log

- false — A restrição de zoom é uma consequência real, mas foi explicitamente solicitada; mantida como requisito, além da regra CSS de 16px para prevenir autozoom em campos.
- medium (defer) — `Layout.tsx` encontra `/admin` antes de `/admin/csat`; título genérico na rota de CSAT é independente desta alteração e foi registrado em `deferred-work.md`.
- medium (defer) — O botão Fechar do modal LGPD chama `onAccept()` sem persistir aceite; problema preexistente registrado em `deferred-work.md`.
- low (defer) — Dimensões Open Graph declaradas divergem do arquivo de imagem; metadados preexistentes registrados em `deferred-work.md`.
- false — O favicon é resolvido pelo caminho convencional `/favicon.ico`, cujo arquivo existe; um link explícito não é necessário para esse caminho.
- false — O ícone Apple de 180×180 existe e o manifesto declara a mesma dimensão.
- low (corrigido) — O ícone de 512×512 havia sido declarado também como maskable; removida essa finalidade porque o artwork não foi preparado especificamente para recorte maskable.
- false — Cache offline não faz parte do pedido; manifesto e metadados bastam para o fluxo de instalação desejado no iOS.
- false — Os placeholders antigos do README não impedem o novo guia, que contém os passos específicos solicitados.
- false — O guia cobre acesso HTTP pela rede local e allowlist de produção HTTPS, em linha com o cenário pedido.
- false — Imagem e screenshot no schema estruturado não são necessários para instalar ou executar o PWA.
- false — Portrait é uma orientação solicitada explicitamente.
