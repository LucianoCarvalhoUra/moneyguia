---
title: 'Detalhar custos de manutenção por item'
type: 'feature'
created: '2026-11-24'
status: 'in-review'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '32b961a485234e2cc5893f1f74987abef38c12f7'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O formulário de manutenção aceita somente totais separados de peças, produtos e serviços, sem registrar a descrição e o custo de cada item.

**Approach:** Permitir várias linhas de custo por manutenção, cada uma com descrição e valores independentes para peças, produtos/insumos e mão de obra/serviços. Persistir as linhas e manter os totais agregados existentes, por exemplo: “Óleo do radiador” com R$ 50,00 em produtos e R$ 10,00 em mão de obra; “Filtro de óleo” com R$ 100,00 em produtos e R$ 0,00 em mão de obra.

## Boundaries & Constraints

**Always:** Reutilizar o padrão visual e a máscara BRL; validar descrição e valores; recalcular subtotais e total; preservar RLS e registros existentes; usar migration aditiva, pois a tabela já foi criada no Supabase.

**Never:** Alterar a migration já aplicada, apagar históricos, mudar módulos financeiros ou exigir que linhas de custo tenham lifecycle independente.

## I/O & Edge-Case Matrix

| Cenário | Entrada / Estado | Comportamento esperado | Erro |
|---|---|---|---|
| Vários itens | Descrições e custos em colunas de peças, produtos e serviços | Persistir linhas e somar os totais corretos | Valores inválidos são rejeitados |
| Linha vazia | Nova linha sem descrição nem valores | Ignorar/remover a linha vazia sem alterar totais | N/A |
| Registro legado | Totais existentes sem detalhamento | Exibir valores legados sem perder nem duplicar seus custos ao editar | Informar erro de persistência |

</frozen-after-approval>

## Code Map

- `src/components/maintenance/MaintenanceForm.tsx` — formulário atual, campos agregados, máscara BRL e total calculado; substituir somente a seção de custos.
- `src/types/maintenance.ts` e `src/integrations/supabase/types.ts` — modelo camelCase/snake_case e tipos Supabase; incluir as linhas persistidas.
- `src/contexts/MaintenanceContext.tsx` — operações insert/update/renew; carregar e salvar linhas sem perder os valores ao renovar.
- `supabase/migrations/20261124133000_create_maintenances.sql` — referência da tabela e trigger atual, já aplicada; não editar.
- `supabase/functions/_shared/maintenanceRules.ts` e `tests/maintenanceRules.test.mjs` — cálculo validado de totais e testes focados existentes.
- `src/components/receipts/ReceiptUploader.tsx` — exemplo existente de adicionar, editar e remover linhas dinâmicas.
- `vite.config.ts` e `MoneyGuia.html` — manter o HTML standalone local sincronizado com o build, sem publicar nem fazer push.

## Tasks & Acceptance

**Execução:**
- [x] Criar migration aditiva para adicionar `cost_items JSONB` (array de `{ id, description, parts_cost, products_cost, services_cost }`), calcular os agregados no trigger e persistir as linhas na função transacional de renovação.
- [x] Atualizar tipos, mapeadores e contexto para persistir as linhas em CRUD e renovação.
- [x] Trocar os inputs agregados do formulário por uma tabela editável que permita adicionar/remover linhas com descrição, peças, produtos e mão de obra; apresentar total por linha e geral com máscara BRL.
- [x] Preservar ao editar registros antigos que só possuem totais agregados.
- [x] Adicionar testes para soma por categoria, remoção de linha vazia e preservação dos custos legados; atualizar `MoneyGuia.html` após o build.

**Critérios de aceitação:**
- **Dado** óleo de radiador com R$ 50,00 em produtos e R$ 10,00 em mão de obra e filtro com R$ 100,00 em produtos, **quando** a manutenção é salva e reaberta, **então** as duas linhas permanecem detalhadas e o total é R$ 160,00.
- **Dado** um registro legado sem linhas detalhadas, **quando** é editado, **então** seus custos existentes permanecem representados e não são perdidos nem contados duas vezes.
- **Dada** uma linha totalmente vazia ou dados de custo inválidos, **quando** o usuário salva, **então** linhas vazias não alteram totais, valores inválidos são rejeitados e erros de persistência são mostrados.
- **Dado** o build de produção concluído, **quando** o arquivo standalone local é atualizado, **então** `MoneyGuia.html` contém a mesma versão funcional do formulário.

## Implementation Notes

**Intent gaps:** Nenhuma: o exemplo define a estrutura das linhas e não exige quantidade.

**Irreversibles:** A nova migration altera schema, trigger e função SQL de renovação; ela será entregue como arquivo, mas não será aplicada ao Supabase neste fluxo. Não há exclusão nem backfill de custos existentes.

**Footprint:** Nova migration; tipos Supabase e de domínio; regra/teste de custos; contexto; formulário; artefato standalone `MoneyGuia.html`. O restante da página de listagem e os módulos financeiros não precisam mudar.

## Spec Change Log

## Review Triage Log

## Design Notes

Guardar linhas como JSONB no registro da manutenção, pois são carregadas e atualizadas junto com ele. O tipo da aplicação usa camelCase; a coluna JSONB usa `id`, `description`, `parts_cost`, `products_cost` e `services_cost`. Manter os quatro campos agregados compatíveis: o trigger recalcula os totais quando há linhas; com array vazio, preserva os agregados enviados para compatibilidade com registros e clientes antigos. Não fazer backfill destrutivo: registros antigos permanecem com `cost_items = []` e os valores agregados intactos; ao editar, representá-los numa linha informativa e editável “Custos anteriores sem detalhamento”.

## Verification

**Comandos:**
- `npm run build` — build de produção sem erros.
- `node --experimental-strip-types --test tests/maintenanceRules.test.mjs` — testes focados de custos passam.
