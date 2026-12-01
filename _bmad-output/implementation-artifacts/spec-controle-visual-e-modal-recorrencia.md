---
title: 'Corrigir controle visual e equalizar recorrência'
type: 'bugfix'
created: '2026-11-16'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: 'NO_VCS'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A opção “Apenas controle visual” aparece desabilitada em um dos cenários de cadastro, e as telas de atualização de recorrência para despesas e receitas precisam manter uma apresentação e interação consistentes.

**Approach:** Liberar a opção de controle visual para todos os planos e torná-la consistente nos dois formulários. Compartilhar a interface da escolha de abrangência da recorrência para evitar diferenças visuais entre despesa e receita, mantendo a descrição contextual de pagamento ou recebimento.

**Decisão aprovada:** A marcação “Apenas controle visual” deve estar disponível em todos os planos.

## Boundaries & Constraints

**Always:** Disponibilizar o controle visual para todos os planos, com a mesma apresentação em despesas e receitas; preservar os valores individuais de pagamento/recebimento quando atualizar uma série; manter as quatro opções de abrangência existentes.

**Never:** Alterar a lógica de cálculo, as regras de recorrência ou a estrutura do banco sem necessidade; eliminar o controle de acesso a plano sem decisão explícita.

</frozen-after-approval>

## Code Map

- `src/components/expenses/ExpenseForm.tsx` — exibe o controle visual de despesa, aplica a verificação `hasFeatureAccess('extra_control')` ao salvar e implementa as opções de atualização de recorrência.
- `src/components/income/IncomeForm.tsx` — equivalente para receitas; usa a mesma verificação e contém a segunda cópia da interface de abrangência da recorrência.
- `src/contexts/AuthContext.tsx` — define `extra_control` como disponível apenas nos planos Premium e Controle Total; atualizar a política para refletir a decisão aprovada.
- `src/pages/Planos.tsx` — contém uma mensagem de upgrade específica para `extra_control`, que deve deixar de contradizer o novo acesso.
- `src/components/ui/alert-dialog.tsx` — estilos compartilhados da caixa de diálogo; as duas telas já usam o mesmo componente base, mas repetem a composição do diálogo.
- `src/lib/recurrenceScope.ts` — tipos e rótulos existentes (`single`, `future`, `past`, `all`) para preservar.

## Tasks & Acceptance

**Execution:**
- [x] `src/contexts/AuthContext.tsx`, `src/pages/Planos.tsx`, `src/components/expenses/ExpenseForm.tsx` e `src/components/income/IncomeForm.tsx` — disponibilizar o controle visual em todos os planos, remover a mensagem de bloqueio incompatível e manter a persistência de `exclude_from_calculations`.
- [x] `src/components/RecurrenceScopeDialog.tsx` (novo), `src/components/expenses/ExpenseForm.tsx` e `src/components/income/IncomeForm.tsx` — consolidar a interface de atualização da recorrência, permitindo texto descritivo contextual sem diferenças de estrutura ou estilo.

**Acceptance Criteria:**
- Dado qualquer usuário, quando abrir o cadastro/edição de despesa ou receita, então poderá marcar ou desmarcar “Apenas controle visual” e salvar a mesma escolha.
- Dado qualquer usuário, quando consultar os planos, então não verá uma mensagem dizendo que o controle visual exige um plano pago.
- Dado um lançamento recorrente, quando iniciar sua atualização em despesa ou receita, então verá as mesmas quatro opções, com a descrição apropriada ao tipo de lançamento, e poderá escolher a mesma abrangência.
- Dada uma atualização de série, quando ela for aplicada, então os estados individuais de pagamento ou recebimento permanecerão individuais.

## Implementation Notes

- `extra_control` agora é acessível a todos os planos; despesas e receitas usam o mesmo rótulo e salvam o valor selecionado.
- O diálogo de atualização de recorrência foi extraído para `RecurrenceScopeDialog.tsx`, compartilhando estilos e opções enquanto recebe a descrição apropriada para cada tipo.
- O workspace não tem metadados Git; não foi possível gerar um diff real ou comparar a linha de base.

## Verification

**Commands:**
- `npm run build` — passou; bundle de produção compilado.
- `npx eslint src/components/RecurrenceScopeDialog.tsx` — passou.
- `npx eslint src/components/expenses/ExpenseForm.tsx src/components/income/IncomeForm.tsx src/components/RecurrenceScopeDialog.tsx` — falhou com 61 erros `no-explicit-any` nos dois formulários; sem Git não foi possível comparar com a linha de base.
- `npx eslint src/contexts/AuthContext.tsx src/pages/Planos.tsx src/components/RecurrenceScopeDialog.tsx` — falhou com 5 erros `no-explicit-any` em AuthContext/Planos e 2 avisos; sem Git não foi possível comparar com a linha de base.

**Manual checks:**
- Não executados: abrir os dois formulários e validar visualmente em viewports móvel e desktop.

## Spec Change Log

## Review Triage Log

- **defer** — `ExpenseForm.tsx`: parcelas criadas ao cadastrar ou converter uma despesa em recorrente são inseridas sem `user_id`; o campo é acrescentado apenas ao payload do lançamento único.
- **defer** — `ExpenseForm.tsx`: a primeira parcela marcada como paga recebe a data de vencimento em `expense_date`, não a data efetiva de pagamento.
- **defer** — `IncomeForm.tsx`: editar uma receita não recorrente e ativar parcelamento atualiza somente a linha existente, sem gerar parcelas restantes.
- **defer** — `ExpenseForm.tsx` e `IncomeForm.tsx`: há caminhos de criação/conversão recorrente sem verificação da cota do plano.
- **defer** — `IncomeForm.tsx`: agendamento pode ser salvo com `is_scheduled` ativo e data nula.
- **defer** — `ExpenseForm.tsx` e `IncomeForm.tsx`: recorrências legadas são associadas por descrição/título normalizado, podendo juntar séries distintas.
- **defer** — `ExpenseForm.tsx` e `IncomeForm.tsx`: erros de busca de irmãos e de atualização individual de datas podem ser ignorados e a interface pode informar sucesso parcial.
- **defer** — `AuthContext.tsx`: uma carga de perfil em andamento pode concluir após a troca de usuário e aplicar estado obsoleto.
- **defer** — `AuthContext.tsx`: validade da assinatura considera o status `active`/`trial`, sem comparar `expires_at`.
- **defer** — `Planos.tsx`: o texto sobre relatórios avançados exige Controle Total, embora `AuthContext.tsx` também libere o recurso no Premium.
- **defer** — `Planos.tsx`: o selo anuncia economia de até 20%, mas os preços apresentados representam menos.
- **defer** — `Planos.tsx`: preços exibidos são fixos, enquanto a navegação ao checkout usa os planos carregados do banco.
- **defer** — `Planos.tsx`: falha no carregamento ou ausência do plano não informa o usuário e os botões não concluem ação.
- **defer** — verificações: não há testes do projeto cobrindo a nova disponibilidade do controle visual ou as opções do diálogo compartilhado; build/lint não detectariam uma regressão comportamental.
- **false** — alegação de que o `recurrence_id` legado não chega à ocorrência selecionada: ambas as consultas de irmãos incluem a linha atual, e o `update(...).in('id', matchingIds)` também a atualiza.
- **false** — alegação de texto corrompido em `Planos.tsx`/`RecurrenceScopeDialog.tsx`: busca por sequências de mojibake não encontrou correspondências, e os textos revisados estão decodificados corretamente.
