# MoneyGuia — código da administração

Este pacote exporta o código existente da tela administrativa e inclui o restante do aplicativo como suporte, para manter autenticação, navegação, estilos e dependências. Não é uma implementação nova nem uma exportação dos usuários cadastrados. O aplicativo online não foi alterado.

## Recursos e arquivos principais

| Recurso | Arquivo | Endereço |
| --- | --- | --- |
| Carregar, buscar e ordenar usuários; detalhes; atribuir planos mensais/anuais; vencimentos; excluir contas | `src/pages/Admin.tsx` | `/admin` |
| Criar, listar, ativar/desativar e excluir cupons | `src/pages/AdminCoupons.tsx` | `/admin/coupons` |
| Criar, ativar/desativar e excluir campanhas; consultar notas e comentários; filtros; indicadores; publicar depoimentos | `src/pages/AdminCsat.tsx` | `/admin/csat` |
| Editar preços mensais/anuais e identificadores externos; modo teste | `src/pages/AdminPrices.tsx` | Não registrado no código atual |
| Sessão e permissões | `src/contexts/AuthContext.tsx`, `src/hooks/useIsAdmin.ts`, `src/hooks/useAdminCheck.ts` | — |
| Navegação e estrutura | `src/App.tsx`, `src/components/layout/` | — |
| Operações administrativas no servidor | `supabase/functions/admin-users/index.ts` | Função `admin-users` |
| Expiração de assinaturas | `supabase/functions/check-subscriptions/index.ts` | Função `check-subscriptions` |

`admin-users` contém ações `list_users`, `update_user_plan` e `delete_user`. A tela atual consulta perfis e assinaturas diretamente e usa a função para excluir contas.

## Executar fora do Lovable

1. Extraia o ZIP.
2. Instale Node.js e execute `npm install`.
3. Copie `.env.example` para `.env` e preencha os valores públicos do seu ambiente. Não use uma chave administrativa no navegador.
4. Execute `npm run dev`.
5. Conecte ao banco com estrutura compatível e publique as funções necessárias no seu ambiente. Variáveis privadas das funções devem ser configuradas no servidor, nunca no `.env` do navegador.

As migrações em `supabase/migrations/` são o histórico original, não um instalador validado para um banco vazio. Algumas incluem dados iniciais de configuração/planos e tarefas que dependem do ambiente anterior. Revise antes de executar; não aplique todas indiscriminadamente. Elas não substituem o pacote de banco local entregue anteriormente.

## Atenção antes de usar em produção

Esta é uma cópia fiel do código atual, com limitações já presentes:

- `AdminRoute` em `src/App.tsx` possui uma verificação de administrador desabilitada para teste. As páginas de cupons e preços não fazem sua própria verificação equivalente. É necessário revisar a proteção no servidor e restaurar a proteção das páginas antes de publicar.
- A criação histórica da tabela de cupons não garante por si só restrição administrativa. Confirme as regras efetivas no banco de destino; não disponibilize alterações de cupons a usuários comuns.
- `profiles.id` e `profiles.user_id` são usados de maneiras diferentes na tela e na função de administração. Se forem diferentes no banco de destino, revise a associação com assinaturas, papéis e exclusão antes de usar.
- A exclusão atual percorre uma lista fixa de tabelas e não verifica todos os erros retornados. Revise dependências e integridade antes de excluir contas reais.
- A tela de preços existe, mas não está ligada a um endereço em `src/App.tsx`; também depende de colunas `external_price_id_monthly` e `external_price_id_yearly` no banco de destino.

## O que foi conferido

A presença dos arquivos administrativos, suas dependências locais e a integridade do ZIP foram conferidas. Não foram realizados login, leitura de usuários, criação de cupons, mudança de planos ou exclusão de contas no ambiente de destino. Não é possível garantir funcionamento sem validar a configuração e as permissões desse ambiente.

Não incluídos: `.git`, `node_modules`, arquivos compilados, `.env` real, senhas, exportações de dados pessoais/financeiros e configurações SMTP armazenadas em JSON.
