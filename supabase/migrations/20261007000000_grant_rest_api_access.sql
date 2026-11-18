-- Grant PostgREST privileges while keeping row access governed by RLS policies.
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Ensure the recurrences table exists even if its original migration was skipped.
CREATE TABLE IF NOT EXISTS public.recurrences (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  description TEXT NOT NULL,
  amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
  recurrence_type TEXT NOT NULL CHECK (recurrence_type IN ('daily', 'weekly', 'monthly', 'yearly')),
  start_date TIMESTAMPTZ NOT NULL,
  only_visual BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_recurrences_user_id ON public.recurrences(user_id);
CREATE INDEX IF NOT EXISTS idx_recurrences_start_date ON public.recurrences(start_date);
CREATE INDEX IF NOT EXISTS idx_recurrences_only_visual ON public.recurrences(only_visual);

-- Recurrences had user-scoped policies but RLS was not enabled.
ALTER TABLE public.recurrences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own recurrences" ON public.recurrences;
CREATE POLICY "Users can view their own recurrences"
  ON public.recurrences FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can insert their own recurrences" ON public.recurrences;
CREATE POLICY "Users can insert their own recurrences"
  ON public.recurrences FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update their own recurrences" ON public.recurrences;
CREATE POLICY "Users can update their own recurrences"
  ON public.recurrences FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own recurrences" ON public.recurrences;
CREATE POLICY "Users can delete their own recurrences"
  ON public.recurrences FOR DELETE TO authenticated
  USING (user_id = auth.uid());

DO $$
DECLARE
  table_record RECORD;
BEGIN
  FOR table_record IN
    SELECT schemaname, tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND rowsecurity
  LOOP
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO authenticated',
      table_record.schemaname,
      table_record.tablename
    );
  END LOOP;
END;
$$;

-- Plans and published testimonials have explicit public-read policies.
GRANT SELECT ON TABLE public.subscription_plans TO anon, authenticated;

-- Explicit grants for shared transaction groups used in income/expense pages.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.transaction_groups TO authenticated;

DO $$
BEGIN
  IF to_regclass('public.csat_responses') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT ON TABLE public.csat_responses TO anon, authenticated';
  END IF;
END;
$$;
