---
title: 'Vincular veículos e detalhar custos unitários de manutenção'
type: 'feature'
created: '2026-12-01'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'aec6f6437ae04f2d5174b21aa9e9d01dfae6575b'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** O cadastro de manutenção não vincula o registro a um veículo e a tabela atual de custos registra valores agregados por categoria, sem quantidade e preço unitário por item.

**Approach:** Como o projeto não possui catálogo de veículos, criar uma tabela e interface mínima nas Configurações para cadastrar os veículos do usuário. Permitir selecionar um veículo, persistir `vehicle_id` com FK `ON DELETE SET NULL` e registrar custos como itens com descrição, tipo, quantidade, preço unitário e total calculado. Manter os totais de peças, produtos e serviços sincronizados, salvar os itens em JSONB e exibir erros detalhados ao usuário.

## Boundaries & Constraints

**Always:** Usar migration aditiva, manter dados e colunas de custos existentes compatíveis, calcular valores de forma consistente, aceitar quantidades decimais, respeitar RLS e exibir `error.message` nos erros de gravação. O catálogo de veículos deve ser por usuário; sem veículo cadastrado, o formulário deve continuar utilizável e oferecer atalho às Configurações.

**Never:** Alterar migrations já aplicadas, remover histórico, aplicar migrations remotamente ou ocultar falhas de persistência.

## I/O & Edge-Case Matrix

| Cenário | Entrada / Estado | Comportamento esperado | Erro |
|---|---|---|---|
| Itens com quantidade decimal | Produto com quantidade 3,5 e preço unitário informado | Subtotal é calculado e totais por tipo e geral são persistidos | Quantidade ou preço inválido é rejeitado |
| Veículo cadastrado | Categoria veicular e usuário possui veículos | Select mostra identificação útil e salva a referência | Erro Supabase aparece em toast |
| Sem veículo disponível | Categoria veicular e catálogo vazio | Aviso e atalho para Configurações não impedem o cadastro | Falha ao gravar é exibida com mensagem detalhada |
| Manutenção legada | Registro possui `cost_items` e totais, mas não `items` | Valores existentes são representados sem perda ou duplicidade ao editar | Falha ao carregar/salvar é visível |
| Veículo removido | Manutenção referencia veículo excluído | Manutenção permanece e `vehicle_id` fica nulo |

</frozen-after-approval>

## Code Map

- `src/components/maintenance/MaintenanceForm.tsx` — formulário e submit; substituir a tabela de custos por descrição, tipo, quantidade decimal, preço unitário, subtotal e resumo. A categoria já oferece `vehicle`; não existe fonte de veículos neste formulário.
- `src/contexts/MaintenanceContext.tsx` — CRUD e renovação Supabase; propaga erros com `throw`, enquanto o formulário já os apresenta via toast. Atualizar payload/renewal e preservar mensagens detalhadas.
- `src/pages/Settings.tsx` — página existente de Configurações, com seções de preferências; integrar cadastro/listagem/remoção de veículos sem criar rota nova.
- `src/types/maintenance.ts` — tipos de domínio e mapeadores de/para os nomes snake_case; hoje modela `costItems` com três custos por linha.
- `src/integrations/supabase/types.ts` — tipos gerados da tabela `maintenances`; incluir colunas novas e nullable corretamente.
- `supabase/migrations/20261124133000_create_maintenances.sql` e `20261124150000_add_maintenance_cost_items.sql` — referência do schema/trigger/RPC; ambas são migrations existentes e não devem ser editadas.
- `supabase/functions/_shared/maintenanceRules.ts` e `tests/maintenanceRules.test.mjs` — regras e testes atuais de cálculo, validação e compatibilidade de custos legados.
- `src/components/ui/select.tsx` e `src/components/ui/input.tsx` — controles visuais reutilizáveis existentes.
- `src/pages/Maintenances.tsx` — navegação/listagem da feature; verificar apenas para manter apresentação compatível.

## Tasks & Acceptance

**Execution:**
- [x] Adicionar migration aditiva para tabela de veículos por usuário, `vehicle_id UUID REFERENCES ... ON DELETE SET NULL`, `items JSONB`, RLS/índices, atualização dos totais, compatibilidade da renovação e preservação dos custos legados.
- [x] Integrar cadastro e gerenciamento simples de veículos em `Settings.tsx` e disponibilizar a lista ao formulário de manutenção.
- [x] Atualizar tipos e mapeadores para carregar e persistir itens unitários e vínculo de veículo; manter leitura dos custos legados.
- [x] Atualizar `MaintenanceForm.tsx` para seleção/fallback de veículo e tabela de itens com subtotal e resumo por tipo/total.
- [x] Garantir mensagens detalhadas de falha no fluxo de persistência e adicionar testes focados de cálculo, conversão legada e erros.
- [x] Entregar script SQL executável no Editor SQL com `ADD COLUMN IF NOT EXISTS` para as novas colunas.

**Acceptance Criteria:**
- Dado um item de serviço com quantidade 3,5 e preço unitário de R$ 10,00, quando salvo e reaberto, então subtotal e total de serviços são R$ 35,00.
- Dadas linhas de peças, produtos e serviços, quando a manutenção é salva, então cada subtotal, os agregados da tabela e o total geral correspondem à soma das linhas.
- Dado um usuário com veículos cadastrados, quando seleciona um deles em uma manutenção veicular, então `vehicle_id` é persistido e o formulário continua funcionando para categorias não veiculares.
- Dado um veículo associado a uma manutenção, quando esse veículo é removido, então o registro de manutenção é mantido com `vehicle_id` nulo.
- Dado um erro do Supabase em insert, update, renovação ou carregamento, quando ocorre, então a mensagem detalhada é apresentada via toast e não há sucesso falso.

## Implementation Notes

- Criada a tabela `maintenance_vehicles`, isolada por usuário via RLS, e vínculo nullable `maintenances.vehicle_id` com `ON DELETE SET NULL`.
- A migration aditiva também adiciona `items` JSONB, converte `cost_items` legados em itens unitários, mantém os agregados compatíveis, zera totais ao remover todos os itens e atualiza o trigger/RPC de renovação.
- A trigger valida propriedade do veículo, zera `vehicle_id` em categorias não veiculares e usa os agregados legados como fallback para JSON legado inválido.
- A interface de Configurações cadastra, lista e remove veículos com confirmação; bloqueia mutações durante o carregamento para evitar corridas. Respostas antigas de carregamento são ignoradas.
- O formulário usa descrição, tipo, quantidade decimal, preço unitário e subtotal calculado. O payload persiste `items` e mantém `cost_items` em formato legado para compatibilidade.
- O JSONB `items` usa a chave `item_type` exigida no contrato; os tipos de domínio seguem camelCase e são convertidos nos mapeadores.
- Rótulos da tabela informam valores em R$, tipos de item completos e Total Geral.
- O script completo para uso manual está em `supabase/sql-editor/maintenance_vehicles_and_unit_costs.sql`; ele espelha a migration e é coberto por teste de consistência.
- Testes focados cobrem cálculo decimal/overflow, somas por tipo, conversão legada sem duplicidade, vínculo opcional, payloads de insert/update/renovação e mensagens de erro do Supabase.
- Verificação de banco real não foi possível no ambiente: `psql` e `supabase` CLI não estão disponíveis. Nenhuma migration remota foi aplicada.
- `npx tsc --noEmit -p tsconfig.app.json --pretty false` ainda acusa erros preexistentes em `src/components/dashboard/DashboardAI.tsx:127` e `src/pages/Admin.tsx:183`; nenhum erro de tipos dos arquivos desta implementação permaneceu.
- A revisão encontrou uma lacuna de cobertura específica para o separador decimal brasileiro; `parseMaintenanceQuantity` passou a ser compartilhada pelo formulário e coberta por teste.

## Spec Change Log

## Review Triage Log

- `medium` — Patch aplicado: limpar `items` por update parcial agora zera os custos legados na mapper e no trigger; teste verifica o payload e o ramo da trigger.
- `medium` — Patch aplicado: a trigger elimina vínculos de veículo em categorias não veiculares, inclusive updates de clientes antigos.
- `maybe-false` (médio; defer) — Não foi possível executar migration, trigger, RPC, RLS ou FK em PostgreSQL/Supabase local; CLI ausente e migration remota proibida. Registrar em `deferred-work.md` para validar em banco descartável.
- `medium` — Mesmo problema de totais ao remover todos os itens, encontrado pelo blind hunter; corrigido junto ao primeiro finding.
- `medium` — Patch aplicado: remoção de veículo pede confirmação, evita cliques duplicados e bloqueia cadastro/remoção durante carregamento.
- `low` (rejeitado) — O veículo não aparece no cartão de listagem, mas continua visível ao reabrir o formulário; nenhum critério exige resumo de veículo no cartão.
- `low` (rejeitado) — A busca não inclui nome/placa e não há filtro por veículo; esses comportamentos não estão nos critérios e os filtros de categoria existentes permanecem.
- `low` (rejeitado) — O cartão lista apenas o total, mas o detalhamento é exibido no formulário ao editar, conforme o escopo do critério.
- `low` (rejeitado) — Não há filtro de lista por veículo; associação e seleção não dependem desse filtro.
- `medium` — Patch aplicado: teste de update parcial vazio confirma que todos os agregados enviados são zero.
- `maybe-false` (médio; defer) — Fluxos reais de cadastro/remoção e efeito RLS/FK não têm cobertura de banco; agrupado com a validação de migration pendente em `deferred-work.md`.
- `medium` — Patch aplicado: teste do payload compartilhado de renovação agora verifica `vehicle_id`, `items`, `cost_items` e totais.
- `maybe-false` (médio; defer) — A trigger/RPC/FK não foi executada contra banco real; mesma lacuna de integração deferida acima.
- `medium` — Mesmo finding de totais stale ao remover itens, encontrado pelo edge hunter; corrigido e coberto pelo teste de update parcial.
- `medium` — Patch aplicado: subtotal e total agregado rejeitam overflow não finito antes da gravação; teste cobre o limite.
- `medium` — Patch aplicado: conversão legado evita casts de texto inválido e recorre aos agregados existentes, prevenindo falha de migration.
- `medium` — Patch aplicado: geração de requisição impede resposta antiga de sobrescrever catálogo atual; operações ficam indisponíveis enquanto carrega.
- `medium` — Patch aplicado: conversão legada agora verifica que o payload de `items` e o legado `cost_items` são persistidos juntos.
- `maybe-false` (médio; defer) — Verificação por regex e build não substituem execução de migration; mesma validação PostgreSQL/Supabase pendente em `deferred-work.md`.
- `patch` — Cobertura adicionada para quantidade decimal brasileira: o formulário compartilha `parseMaintenanceQuantity` e o teste verifica `3,5` -> `3.5` -> R$35,00.
- `false` — Exclusões em `.lovable/` e README modificadas já existiam no worktree e não foram causadas pela implementação desta especificação; não há relação com os arquivos da feature.
- `false` — Edição, duplicidade de placa, unidade de medida e validação da próxima data não estão nos critérios congelados nem no Intent; não foram assumidas como requisitos.
- `defer` (médio; talvez-falso) — Execução real da migration/FK/RLS/trigger/RPC ainda não foi possível; a validação exige PostgreSQL/Supabase descartável e já consta em `deferred-work.md`.
- `medium` — Patch aplicado: IDs gerados ao converter custos legados agora recebem sufixo do tipo do item, evitando IDs/keys duplicados quando uma linha antiga possui mais de uma categoria de custo.
- `medium` — Patch aplicado: backfill de `items` foi movido para depois da instalação do trigger novo, evitando que o trigger legado rejeite registros inválidos antes da conversão segura para agregados.
- `medium` — Patch aplicado: JSONB passou a persistir e carregar a chave `item_type` exatamente como definida no contrato; teste de round-trip cobre o formato.
- `medium` — Patch aplicado: cabeçalhos agora incluem “Tipo do item”, unidade monetária e “Total Geral” conforme a interface solicitada.

## Design Notes

A tabela `maintenances` já possui `cost_items` JSONB e um trigger que calcula totais com base em `parts_cost`, `products_cost` e `services_cost`. A implementação deve usar a nova estrutura `items` solicitada sem editar migrations existentes; a migration nova pode atualizar trigger e RPC. Converter linhas antigas sem perda: cada categoria com valor positivo vira item com a mesma descrição, `quantity: 1`, `unit_price` e `total_price` iguais ao valor legado. A pedido do usuário, criar catálogo mínimo de veículos por usuário nas Configurações; a FK de manutenção referencia essa tabela e usa `ON DELETE SET NULL`.

## Verification

**Commands:**
- `node --experimental-strip-types --test tests/maintenanceRules.test.mjs` — regras e casos novos passam.
- `npm run build` — build TypeScript/Vite passa.
- `npx eslint src/components/maintenance/MaintenanceForm.tsx src/contexts/MaintenanceContext.tsx src/types/maintenance.ts src/integrations/supabase/types.ts` — lint nos arquivos alterados passa.
