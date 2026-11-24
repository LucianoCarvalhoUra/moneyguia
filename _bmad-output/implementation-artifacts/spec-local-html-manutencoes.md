---
title: 'Atualizar HTML local com o módulo de manutenção'
type: 'bugfix'
created: '2026-11-24'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
baseline_commit: 'a5b88c8e95b924d5efe717cc8cff8aabf3bf78d1'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O usuário abre `MoneyGuia.html` via `file://`, mas esse HTML standalone não contém a versão atual do app nem o módulo de manutenção.

**Approach:** Gerar novamente o HTML standalone a partir do build Vite e atualizar somente `MoneyGuia.html`. Preservar todas as demais alterações locais. O código do módulo já está no commit local; a publicação no GitHub/Vercel depende do usuário enviar esse commit, sem push automático.

</frozen-after-approval>

## Implementation Notes

- `npm run build` passou; `MoneyGuia.html` foi sincronizado com `dist/index.html`, e os hashes SHA-256 dos dois arquivos coincidem.
- A rota `maintenances` está presente no HTML local. O Vercel publica o app Vite via `/index.html`; o commit com o módulo está na branch local, sem push remoto.
