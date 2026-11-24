---
title: 'Módulo integrado de manutenção'
type: 'feature'
created: '2026-11-24'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'fb357b862a6a0bd185f0d0574a1524d0b8f5ecbb'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O MoneyGuia não registra manutenções de veículos, residências e equipamentos nem alerta sobre revisões futuras.

**Approach:** Integrar CRUD, custos, garantia e recorrência ao Supabase e à aplicação; exibir próximas revisões no Dashboard e enviar lembretes pelo SMTP existente.

## Boundaries & Constraints

**Always:** Aplicar RLS por usuário; reutilizar Shadcn/UI, `DateInputBR`, `CalculatorPopover` e SMTP existente; informar erros de persistência e envio.

**Never:** Adicionar outro provedor, expor credenciais no cliente, gerar despesas automaticamente (opcional), apagar dados existentes ou alterar módulos financeiros sem necessidade.

**Decisão do usuário:** “Concluir / Renovar” cria novo registro e preserva o anterior, encerrando seus alertas futuros.

## I/O & Edge-Case Matrix

| Cenário | Entrada / Estado | Comportamento esperado | Erro |
|---|---|---|---|
| Custos | Três valores BRL | Somar automaticamente | Rejeitar valores inválidos |
| Garantia/recorrência | Prazo ou intervalo ativos | Calcular datas; permitir edição | Validar datas e intervalo |
| E-mail | Opt-in e antecedência atingida | Enviar via SMTP; marcar após sucesso | Não marcar em caso de falha |
| Dashboard | Data próxima/vencida e flag ativa | Exibir alerta; dispensar só na sessão | Informar falha de atualização |

</frozen-after-approval>

## Code Map

- `src/components/income/IncomeForm.tsx`, `src/components/expenses/ExpenseForm.tsx`, `src/components/ui/date-input-br.tsx`, `src/components/ui/calculator-popover.tsx` — Dialog, estilos, máscaras, datas ISO e calculadora.
- `src/contexts/IncomeContext.tsx`, `src/types/income.ts`, `src/integrations/supabase/types.ts` — padrão Provider, mapeamento camel/snake e schema.
- `src/App.tsx` — providers sob `AuthProvider` e rotas protegidas.
- `src/components/layout/AppSidebar.tsx`, `src/components/layout/Layout.tsx` — navegação e título; `src/pages/Expenses.tsx` — busca, filtros e cards; `src/pages/Dashboard.tsx` — alertas.
- `supabase/migrations/` — padrão SQL/RLS; `20260117154514_92bd8a4a-8594-49b5-8fed-280d7f4cb4d8.sql` — `pg_cron` + `pg_net`.
- `supabase/functions/check-due-expenses/index.ts` — chama `send-email-smtp` via chave de serviço; `supabase/functions/send-email-smtp/index.ts` — SMTP; `src/components/settings/NotificationAlertsSettings.tsx` — preferências e destino.
- Não alterar `SidebarLeft.tsx` da raiz nem a cópia `moneyguia-admin-codigo/`: a aplicação ativa usa `src/components/layout/AppSidebar.tsx`.

## Tasks & Acceptance

**Execução:**
- [x] `supabase/migrations/*_create_maintenances.sql` — tabela, total automático, timestamps e RLS para CRUD.
- [x] `src/types/maintenance.ts`, `src/integrations/supabase/types.ts`, `src/contexts/MaintenanceContext.tsx`, `src/App.tsx` — tipos/mapeamento, CRUD/totais/seletor e provider.
- [x] `src/components/maintenance/MaintenanceForm.tsx` — identificação, custos, garantia, prestador, recorrência e alertas.
- [x] `src/pages/Maintenances.tsx`, `src/App.tsx`, `src/components/layout/AppSidebar.tsx`, `src/components/layout/Layout.tsx` — gestão, rota e navegação.
- [x] `src/pages/Dashboard.tsx` — alertas, dispensa de sessão e conclusão conforme decisão.
- [x] `supabase/functions/notify-maintenances/index.ts` e instruções SQL — elegibilidade, preferências, SMTP, marcação pós-envio e cron.
- [x] Testar build e lint; validar regras de data, total e janela do Dashboard com testes focados se houver infraestrutura adequada.

**Critérios de aceitação:**
- Dado usuário autenticado, quando usar CRUD, então só acessa os próprios registros e o mapeamento camel/snake mantém os valores.
- Dado custo alterado, quando salvar, então o total exibido e persistido é a soma correta.
- Dado prazo de garantia, quando a data ou prazo mudar, então a data final é recalculada e editável.
- Dada próxima data vencida ou dentro de `max(notify_days_before, 15)`, quando o alerta estiver habilitado, então aparece no seletor e no Dashboard.
- Dado alerta dispensado, quando a sessão seguir aberta, então ele fica oculto sem alterar o cadastro.
- Dado e-mail elegível, quando o cron rodar, então envia item, motivo, data, prestador/contato e custo anterior; só sucesso preenche `email_notified_at`.
- Dado erro de consulta/envio, quando ocorrer, então há log/erro explícito e a linha não é marcada como enviada.

## Implementation Notes

- A renovação usa uma função SQL transacional para criar um novo registro e encerrar alertas do anterior sem apagar o histórico. O envio usa `send-email-smtp` e as preferências SMTP já existentes.
- `email_notified_at` é reiniciado quando a próxima data, antecedência ou opção de notificação muda.
- Custos negativos ou não finitos são rejeitados pelo cálculo e pelo schema; falhas de acesso ao `sessionStorage` são registradas e informadas no Dashboard.
- Build de produção e os quatro testes focados passaram. Os arquivos novos não têm erros de lint (um aviso Fast Refresh no contexto). O lint completo falha com problemas preexistentes; os nove erros do Dashboard também ocorrem no arquivo do commit-base. O `tsc` aponta erros em `DashboardAI.tsx` e `Admin.tsx`.
- Não foi possível executar a migration contra PostgreSQL nem fazer `deno check`, pois esses runtimes não estão disponíveis neste ambiente.

## Spec Change Log

## Review Triage Log

| Veredicto / rota | Evidência |
|---|---|
| medium / patch | O cálculo e a coluna aceitavam custos negativos ou não finitos; o helper agora lança `RangeError`, o schema rejeita valores negativos e `NaN`, e os testes cobrem valores inválidos. |
| medium / patch | Erros de leitura/gravação no `sessionStorage` do Dashboard não eram reportados; ambos os acessos agora registram a exceção e exibem feedback ao usuário. |

## Verification

**Comandos:**
- `npm run build` — compilação de produção sem erros.
- `npm run lint` — falha por erros preexistentes; comparação confirmou que os erros do Dashboard já existem no commit-base.
- `node --experimental-strip-types --test tests/maintenanceRules.test.mjs` — quatro testes passam.
- `node --experimental-strip-types --check supabase/functions/notify-maintenances/index.ts` — sintaxe válida.
