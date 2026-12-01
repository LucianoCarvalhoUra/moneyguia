-- Read-only check: compare the signed-up Auth user's UUID with data owner UUIDs.
-- Run in the Supabase SQL Editor for project pihpdvtrhmfwpyqjlfup.
WITH target_user AS (
  SELECT id, email
  FROM auth.users
  WHERE lower(email) = lower('lucianocarvalhoura@gmail.com')
  LIMIT 1
), data_owners AS (
  SELECT 'expenses'::text AS table_name, user_id, count(*)::bigint AS records
  FROM public.expenses
  GROUP BY user_id
  UNION ALL
  SELECT 'incomes', user_id, count(*)::bigint
  FROM public.incomes
  GROUP BY user_id
  UNION ALL
  SELECT 'payments', user_id, count(*)::bigint
  FROM public.payments
  GROUP BY user_id
  UNION ALL
  SELECT 'user_subscriptions', user_id, count(*)::bigint
  FROM public.user_subscriptions
  GROUP BY user_id
  UNION ALL
  SELECT 'bank_accounts', user_id, count(*)::bigint
  FROM public.bank_accounts
  GROUP BY user_id
  UNION ALL
  SELECT 'credit_cards', user_id, count(*)::bigint
  FROM public.credit_cards
  GROUP BY user_id
  UNION ALL
  SELECT 'categories', user_id, count(*)::bigint
  FROM public.categories
  GROUP BY user_id
  UNION ALL
  SELECT 'goals', user_id, count(*)::bigint
  FROM public.goals
  GROUP BY user_id
)
SELECT
  target_user.email,
  target_user.id AS current_auth_user_id,
  data_owners.table_name,
  data_owners.user_id AS data_owner_id,
  COALESCE(owner_auth.email, owner_profile.email) AS data_owner_email,
  data_owners.records,
  data_owners.user_id = target_user.id AS belongs_to_current_user
FROM target_user
CROSS JOIN data_owners
LEFT JOIN auth.users AS owner_auth ON owner_auth.id = data_owners.user_id
LEFT JOIN public.profiles AS owner_profile ON owner_profile.user_id = data_owners.user_id
ORDER BY data_owners.table_name, belongs_to_current_user DESC, data_owners.records DESC;
