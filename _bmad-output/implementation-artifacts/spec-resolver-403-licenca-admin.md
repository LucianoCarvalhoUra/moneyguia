---
title: 'Resolver erro 403 ao alterar licença no Admin'
type: 'bugfix'
created: '2026-11-09'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'NO_VCS'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A alteração manual de licença no painel Admin continua falhando com HTTP 403, mesmo após atualizar o HTML standalone para invocar a função administrativa.

**Approach:** Identificar e corrigir a causa efetiva no caminho entre o HTML, o projeto Supabase ativo e a função `admin-users`, preservando a autorização de administrador e as políticas RLS. O projeto de destino confirmado é `pihpdvtrhmfwpyqjlfup`; a usuária autorizou publicar `admin-users` somente nesse projeto caso a análise confirme que é necessário.

## Boundaries & Constraints

**Always:** A gravação de licença deve ocorrer apenas após autenticação e autorização explícita de administrador; expor ao usuário a resposta útil de falha.

**Never:** Não enfraquecer RLS, não usar Service Role no navegador e não alterar dados de produção durante testes. Não publicar em `uuirvevhvjvnubihnstz`.

## I/O & Edge-Case Matrix

| Cenário | Estado | Comportamento esperado | Tratamento |
|----------|--------|------------------------|------------|
| Administrador autorizado | `admin-users` atualizado no projeto usado pelo HTML | Licença salva e lista recarregada | Confirmar sucesso apenas após resposta positiva |
| Sem privilégio de admin | Função retorna 403 | Licença não é alterada | Exibir motivo de acesso negado |
| Função ausente/desatualizada ou projeto divergente | Invocação falha | Licença não é alterada | Exibir falha específica e indicar projeto/função |

</frozen-after-approval>

## Code Map

- `src/pages/Admin.tsx` — `handleSaveSubscription` invoca `admin-users` com `action: "update_user_plan"` e mostra resposta de erro.
- `supabase/functions/admin-users/index.ts` — valida sessão e `profiles.is_admin`; grava assinatura com Service Role após autorização.
- `.env.local` — define o URL Supabase consumido no build local (não compartilhar valores secretos).
- `supabase/config.toml` — declara projeto CLI, atualmente diferente do URL local.
- `MoneyGuia.html` — bundle standalone regenerado; deve usar a mesma função/projeto da versão aprovada.

## Tasks & Acceptance

**Execution:**
- [x] Confirmar o projeto Supabase pretendido e comparar com o endpoint usado pelo HTML.
- [ ] Verificar a resposta/log da função no projeto confirmado e corrigir apenas a causa identificada, sem ampliar permissões RLS.
- [ ] Se necessária publicação remota, publicar `admin-users` somente no projeto confirmado e após autorização explícita.
- [x] Regenerar `MoneyGuia.html` se o código cliente ou configuração local mudar.

**Acceptance Criteria:**
- Dado o projeto de destino confirmado e um administrador autorizado, quando ele altera a licença, então a função retorna sucesso e a licença aparece atualizada.
- Dado um usuário sem privilégio administrativo, quando tenta alterar uma licença, então recebe 403 e nenhum dado é alterado.
- Dada uma falha de configuração ou publicação, quando a invocação falha, então a interface mostra informação diagnóstica útil sem expor chaves.

## Implementation Notes

- A configuração embutida no `MoneyGuia.html` e no `dist/index.html` aponta para `pihpdvtrhmfwpyqjlfup`; os dois arquivos estavam idênticos antes da alteração local. Ambos já continham `update_user_plan` e não continham o upsert direto ou o log antigo.
- A implementação local da tela já invoca `admin-users`, exige resposta positiva antes de confirmar sucesso, e a Edge Function local autentica o chamador, exige `profiles.is_admin` e só então grava a assinatura com Service Role. Nenhuma política RLS foi alterada.
- `supabase/config.toml` agora aponta para `pihpdvtrhmfwpyqjlfup`, alinhado ao URL do HTML e do `.env.local`; nenhuma operação remota foi realizada.
- A tela agora acrescenta status HTTP, função e referência do projeto em erros de invocação, com orientações específicas para 403/404 e ocultação de formatos comuns de credenciais.
- `MoneyGuia.html` foi reconstruído e sincronizado de `dist/index.html`; a verificação confirmou que contêm a referência do projeto e a ação `update_user_plan`, sem upsert direto em `user_subscriptions`.
- A causa do 403 implantado permanece indeterminada: a função publicada e seus logs não foram consultados. Esta etapa não executou operações remotas, então `admin-users` não foi publicada e os cenários de integração ainda precisam ser confirmados no projeto de destino.

## Spec Change Log

## Review Triage Log

## Verification

**Commands:**
- `npx eslint src/pages/Admin.tsx --rule "@typescript-eslint/no-explicit-any: off"` — passou.
- `npm run build` — passou; standalone foi sincronizado após o build.

**Manual checks:**
- SHA-256 de `MoneyGuia.html` e `dist/index.html` coincide; o standalone contém orientação para 403/404, `update_user_plan` e referência do projeto confirmado, sem upsert direto.
- Não foi consultada a Edge Function implantada nem feita alteração de licença. Os cenários de produção e o teste da matriz contra uma função implantada permanecem pendentes.
