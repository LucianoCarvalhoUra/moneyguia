---
title: 'Atualizar o HTML standalone do MoneyGuia'
type: 'bugfix'
created: '2026-11-09'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
baseline_commit: 'NO_VCS'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `MoneyGuia.html` ainda contém o bundle antigo, que grava diretamente em `user_subscriptions` e recebe 403 de RLS ao atribuir planos pelo Admin.

**Approach:** Gerar o bundle standalone a partir do código-fonte atual e atualizar `MoneyGuia.html` para que use `admin-users` com a ação `update_user_plan`, mantendo a proteção RLS.

</frozen-after-approval>

## Implementation Notes

- Vite usa `vite-plugin-singlefile` e gera `dist/index.html` como HTML standalone; esse arquivo atual já contém o fluxo atualizado.
- Sincronizar o artefato gerado para `MoneyGuia.html`; não alterar políticas RLS, publicar função nem modificar banco remoto.
- Verificar que o HTML resultante contém `update_user_plan`, não contém o log antigo nem o upsert direto para `user_subscriptions`, e que o build passa.
