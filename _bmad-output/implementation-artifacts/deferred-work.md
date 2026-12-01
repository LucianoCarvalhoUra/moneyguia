- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Incluir `user_id` nas parcelas criadas ao cadastrar ou converter uma despesa em recorrente.
  evidence: `ExpenseForm.tsx` constrói `newExpenses` e `futureExpenses` com `...payload`, sem o `user_id` que é acrescentado apenas a `insertPayload`.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Preservar a data efetiva de pagamento na primeira parcela de uma despesa parcelada.
  evidence: O ramo de criação atribui `expense_date` pela data de vencimento a todas as parcelas, inclusive a primeira quando já está paga.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Gerar as parcelas restantes ao converter uma receita existente em recorrente.
  evidence: `IncomeForm.tsx` atualiza a receita existente sem criar as parcelas quando ela não era recorrente.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Aplicar a cota de recorrências à criação de receitas e à conversão de despesas existentes.
  evidence: `IncomeForm.tsx` não verifica a cota no envio; `ExpenseForm.tsx` verifica apenas quando `!expense`.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Exigir data ao agendar uma receita.
  evidence: `IncomeForm.tsx` valida a data de agendamento apenas no formulário de despesa, embora possa enviar `is_scheduled` com `scheduled_date` nulo.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Evitar agrupar séries legadas distintas apenas por título ou descrição coincidente.
  evidence: Os dois formulários selecionam irmãos recorrentes pelo texto normalizado, sem confirmar que pertencem à mesma série.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Tratar falhas nas consultas de irmãos e nas atualizações de datas de cada parcela.
  evidence: Os formulários ignoram erros em consultas de irmãos legados e não verificam os erros retornados pelas atualizações individuais feitas em `Promise.all`.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Descartar respostas de perfil obsoletas após uma troca de usuário.
  evidence: Uma carga em andamento impede iniciar a carga do usuário seguinte, mas pode aplicar ao contexto os dados do usuário anterior ao concluir.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Considerar `expires_at` ao determinar validade e acesso da assinatura.
  evidence: A validade derivada no contexto depende somente de `active` ou `trial`, mesmo com `subscriptionEndDate` preenchido.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Corrigir o texto que informa o plano exigido para relatórios avançados.
  evidence: `Planos.tsx` informa que o recurso exige Controle Total, enquanto `AuthContext.tsx` também o libera no plano Premium.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Ajustar o percentual anunciado para o desconto anual.
  evidence: Os preços exibidos de R$ 29 para R$ 24 e de R$ 59 para R$ 49 correspondem a descontos inferiores a 20%.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Usar a mesma fonte de preços na página de planos e no checkout.
  evidence: `Planos.tsx` exibe preços fixos, mas direciona o checkout a planos carregados da tabela `subscription_plans`.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Informar indisponibilidade quando planos não puderem ser carregados ou selecionados.
  evidence: O carregamento ignora o erro do Supabase e `handleSubscribe` retorna sem feedback quando não encontra o plano.
- source_spec: `spec-controle-visual-e-modal-recorrencia.md`
  summary: Adicionar cobertura automatizada para acesso ao controle visual e seleção do escopo de recorrência.
  evidence: Não há testes do projeto que referenciem `hasFeatureAccess`, `exclude_from_calculations` ou `RecurrenceScopeDialog`, e não há runner de testes configurado no `package.json`.
- source_spec: `spec-pwa-ios-rede-local.md`
  summary: Corrigir o título exibido na rota administrativa de CSAT.
  evidence: `Layout.tsx` procura `/admin` antes de `/admin/csat`, então a rota mais específica recebe o título genérico de Admin.
- source_spec: `spec-pwa-ios-rede-local.md`
  summary: Impedir que o modal LGPD seja fechado sem registrar o aceite ou encerrar a sessão.
  evidence: O botão Fechar chama `onAccept()` diretamente, e o callback do Layout oculta o modal mesmo sem `lgpd_accepted_at`.
- source_spec: `spec-pwa-ios-rede-local.md`
  summary: Corrigir as dimensões declaradas para a imagem Open Graph.
  evidence: `index.html` declara `1200x630`, mas `public/og-image.png` mede `1024x1024`.
- source_spec: `spec-migrate-gemini-ai.md`
  summary: Exigir confirmação explícita no servidor antes de executar exclusões solicitadas ao chat financeiro.
  evidence: `financial-chat/index.ts` executa `delete_expense` e `delete_income` com base em chamadas da IA; a exigência de confirmação aparece apenas no prompt e esse comportamento já existia no commit-base.
- source_spec: `spec-migrate-gemini-ai.md`
  summary: Informar falha quando uma exclusão não encontra a despesa ou receita solicitada.
  evidence: `financial-chat/index.ts` ignora o erro da consulta `.single()` e retorna sucesso quando a exclusão filtrada não encontra registro; o comportamento já existia no commit-base.
- source_spec: `C:\Users\lucia\OneDrive\Documentos\_ProjetoLovable\MoneyGuia_Local\moneyguia-codigo-fonte\_bmad-output\implementation-artifacts\spec-vinculo-veiculos-custos-unitarios-manutencao.md`
  summary: Validar a migration de veículos/itens e seus fluxos de RLS, FK, backfill, trigger e renovação em PostgreSQL/Supabase descartável.
  evidence: O ambiente não oferece psql nem Supabase CLI, a suíte disponível cobre cálculos/mapeadores e verifica a estrutura SQL, e a especificação proíbe aplicar migrations remotamente; somente execução em banco local descartável pode confirmar o comportamento real.
