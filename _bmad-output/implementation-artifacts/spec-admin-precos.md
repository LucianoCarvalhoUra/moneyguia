---
title: 'Disponibilizar gestão de preços no menu Admin'
type: 'feature'
created: '2026-11-09'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'NO_VCS'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A tela `AdminPrices` da pasta `moneyguia-admin-codigo` também existe no app principal, mas não está acessível por uma rota ou aba do menu administrativo.

**Approach:** Conectar a tela existente em `/admin/prices` e adicioná-la às abas de administração, sem substituir a tela Admin atual nem enfraquecer a proteção de acesso.

**Decision:** Tratar `external_price_id_monthly` e `external_price_id_yearly` como colunas existentes fora deste repositório. Atualizar os tipos locais, não criar migração e documentar que o banco de destino precisa conter essas colunas.

</frozen-after-approval>

## Implementation Notes

- `src/App.tsx`: adicionado `/admin/prices` sob a mesma proteção `AdminRoute` das demais rotas administrativas.
- `src/pages/Admin.tsx`: incluída a aba “Gestão de Preços” apontando para a rota nova. Mantida a versão atual da página, que já contém recursos além da cópia de referência.
- Removida a importação duplicada de ícones Lucide já presente em `Admin.tsx`, combinando os símbolos em uma única importação.
- A política existente da tabela `subscription_plans` restringe alterações a administradores; nenhuma migração ou alteração de dados foi feita.
- `src/pages/AdminPrices.tsx`: incluída navegação entre as áreas administrativas, corrigido o estado local para só confirmar o modo teste após salvar com sucesso e removido um cast `any` desnecessário.
- `README.md`: documentado que o banco Supabase de destino precisa conter `external_price_id_monthly` e `external_price_id_yearly`; nenhuma migração foi criada.
- `src/integrations/supabase/types.ts`: adicionados os campos externos nullable em `Row` e opcionais em `Insert` e `Update`.
- O build de produção e o ESLint isolado de `AdminPrices.tsx` passaram. A checagem TypeScript não aponta mais erros nessa tela; ainda há erros em `ExpenseForm.tsx`, `FinanceContext.tsx`, `GoalsContext.tsx` e `IncomeContext.tsx`.
- Revisão final: entrada vazia, não finita ou negativa agora é rejeitada; zero permanece válido para planos gratuitos. A tela só confirma sucesso se uma linha for atualizada.
- A camada `verification-gap` não executou porque o caminho do arquivo de instruções foi enviado com erro de digitação; build, lint, type-check e inspeção direta foram usados para validar a mudança.

## Code Map

- `src/App.tsx` — registra telas administrativas; `/admin/prices` agora está sob `AdminRoute`.
- `src/pages/Admin.tsx` — abas do painel principal; inclui a entrada para gestão de preços.
- `src/pages/AdminPrices.tsx` — tela de valores e IDs externos de preço; seu `update` inclui `external_price_id_monthly` e `external_price_id_yearly`.
- `src/integrations/supabase/types.ts` — `subscription_plans` tipa os dois campos externos nullable em `Row` e opcionais em `Insert` e `Update`.
- `supabase/migrations/` — as migrações atuais não adicionam esses campos; não foi executada nem criada migração.
- `supabase/migrations/20260216013643_ba7ce7de-9c98-4550-ac01-49bac13916d9.sql` — restringe escrita em `subscription_plans` a administradores.

## Tasks & Acceptance

**Execution:**
- [x] Atualizar a definição TypeScript de `subscription_plans` com os dois campos externos opcionais.
- [x] Documentar que o banco de destino já precisa conter as colunas externas; não criar migração.
- [x] Manter `/admin/prices` protegido por `AdminRoute` e navegável pelas abas administrativas.
- [x] Garantir que o modo teste só atualize o estado local após salvar com sucesso.

**Acceptance Criteria:**
- Given um usuário administrador, when abrir Gestão de Preços, then a tela estará acessível e permitirá navegar às demais áreas administrativas.
- Given uma falha ao salvar o modo teste, when a gravação falhar, then o valor exibido permanecerá inalterado e a falha será notificada.
- Given o banco já contém os dois campos externos, when salvar os IDs de gateway, then os valores serão aceitos pelo cliente sem erros de tipagem.

## Verification

**Commands and results:**
- `npm run build` — passou; build de produção concluído.
- `npx eslint src/pages/AdminPrices.tsx` — passou; sem erros de lint.
- `npx tsc --noEmit -p tsconfig.app.json` — não passou por erros existentes em `ExpenseForm.tsx`, `FinanceContext.tsx`, `GoalsContext.tsx` e `IncomeContext.tsx`; não há erros em `AdminPrices.tsx` após atualizar os tipos.
- Conferência direta confirmou a rota protegida, navegação nas abas, validação de preços, retorno sem sucesso quando nenhuma linha foi atualizada e atualização local do modo teste somente após salvar.

## Review Triage Log

- `false` — Recomendação de criar migração rejeitada: a decisão do usuário foi tratar as colunas externas como existentes fora deste repositório, e o README documenta esse pré-requisito; nenhuma migração deve ser adicionada.
- `medium` — A tela aceitava valor vazio/negativo e poderia salvar zero indevidamente; agora valida entradas não vazias, finitas e não negativas, preservando zero para planos gratuitos.
- `medium` — Uma atualização sem erro, mas sem linhas afetadas, poderia mostrar sucesso incorretamente; agora a consulta retorna o ID atualizado e a UI só confirma quando há linha. O relatório Edge Case Hunter repetiu este achado e foi agrupado pela mesma causa.
