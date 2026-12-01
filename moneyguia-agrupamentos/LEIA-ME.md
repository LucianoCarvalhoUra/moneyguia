# Agrupamentos (Copiar mês anterior / Novo grupo)
- src/components/groups/GroupsPanel.tsx: painel completo (criar grupo, copiar grupos do mês anterior, arrastar itens, excluir, recolher).
- src/pages/Expenses.tsx e Incomes.tsx: exemplos de uso do painel.
- supabase/migrations/...sql: tabela transaction_groups, coluna group_id e regras de acesso.
Dependências: shadcn/ui (card, button, input, badge), lucide-react, sonner, @/integrations/supabase/client, @/contexts/AuthContext.
