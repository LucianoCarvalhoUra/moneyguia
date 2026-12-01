---
title: 'Corrigir gravação de assinatura pelo painel Admin'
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

**Problem:** A atribuição manual de plano no painel Admin grava diretamente em `user_subscriptions` para outro usuário e recebe HTTP 403 da RLS.

**Approach:** Usar a ação `update_user_plan` já existente na função Edge `admin-users`, que autentica o administrador antes de gravar com a chave de serviço. Manter as políticas RLS; não conceder escrita ampla no cliente.

</frozen-after-approval>

## Implementation Notes

- Corrigir somente o caminho de gravação em `src/pages/Admin.tsx`; preservar seleção, cálculo de datas, notificações e recarga da lista.
- A função `supabase/functions/admin-users/index.ts` já valida a sessão, confere o perfil administrativo e implementa `update_user_plan` via Service Role.
- A operação de gravação ocorre somente após ação explícita do administrador; não executar alterações em dados durante implementação ou teste.
- Verificar build, lint localizado e fluxo de request/erro no código. Não publicar a função ou migrar banco.
- `src/pages/Admin.tsx`: a gravação agora invoca `admin-users` com `action: "update_user_plan"`; respostas de erro HTTP/da função são mostradas e o sucesso só é exibido quando a função confirma.
- Removido o log de depuração do payload da assinatura; a RLS não foi alterada e nenhuma chamada de gravação real foi feita.
- `npm run build` passou. ESLint com a regra de `any` preexistentes desativada passou; ESLint padrão aponta seis usos de `any` preexistentes e não relacionados neste arquivo. TypeScript reporta erros preexistentes em `ExpenseForm.tsx`, `FinanceContext.tsx`, `GoalsContext.tsx` e `IncomeContext.tsx`, sem erro em `Admin.tsx`.
- Revisão independente confirmou que o payload corresponde ao handler existente e que o caminho servidor valida admin antes de usar Service Role. Não foi possível confirmar publicação/versão ativa da função no Supabase de destino.
- O host Supabase de `.env.local` é `pihpdvtrhmfwpyqjlfup`, mas `supabase/config.toml` declara `uuirvevhvjvnubihnstz`; por isso não publiquei a Edge Function nem executei operações remotas, para evitar direcionar alterações ao projeto errado.
