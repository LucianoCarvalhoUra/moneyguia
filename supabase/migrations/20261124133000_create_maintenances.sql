CREATE TABLE public.maintenances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('vehicle', 'residential', 'other')),
  maintenance_type TEXT NOT NULL CHECK (maintenance_type IN ('preventive', 'corrective', 'inspection', 'upgrade')),
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  maintenance_date DATE NOT NULL,
  parts_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (parts_cost >= 0 AND parts_cost <> 'NaN'::NUMERIC),
  products_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (products_cost >= 0 AND products_cost <> 'NaN'::NUMERIC),
  services_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (services_cost >= 0 AND services_cost <> 'NaN'::NUMERIC),
  total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  has_warranty BOOLEAN NOT NULL DEFAULT false,
  warranty_months INTEGER CHECK (warranty_months IS NULL OR warranty_months > 0),
  warranty_until DATE,
  provider_name TEXT,
  company_name TEXT,
  provider_contact TEXT,
  is_recurring BOOLEAN NOT NULL DEFAULT false,
  recurrence_interval_days INTEGER CHECK (recurrence_interval_days IS NULL OR recurrence_interval_days > 0),
  next_maintenance_date DATE,
  notify_next BOOLEAN NOT NULL DEFAULT false,
  notify_days_before INTEGER NOT NULL DEFAULT 7 CHECK (notify_days_before >= 0),
  show_on_dashboard BOOLEAN NOT NULL DEFAULT true,
  email_notified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.set_maintenance_totals_and_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.total_cost := COALESCE(NEW.parts_cost, 0) + COALESCE(NEW.products_cost, 0) + COALESCE(NEW.services_cost, 0);
  IF TG_OP = 'UPDATE' AND (
    NEW.next_maintenance_date IS DISTINCT FROM OLD.next_maintenance_date OR
    NEW.notify_days_before IS DISTINCT FROM OLD.notify_days_before OR
    NEW.notify_next IS DISTINCT FROM OLD.notify_next
  ) THEN
    NEW.email_notified_at := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER maintenances_set_totals_and_updated_at
BEFORE INSERT OR UPDATE ON public.maintenances
FOR EACH ROW
EXECUTE FUNCTION public.set_maintenance_totals_and_updated_at();

ALTER TABLE public.maintenances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own maintenances"
ON public.maintenances FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own maintenances"
ON public.maintenances FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own maintenances"
ON public.maintenances FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own maintenances"
ON public.maintenances FOR DELETE TO authenticated
USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.maintenances TO authenticated;

CREATE OR REPLACE FUNCTION public.renew_maintenance(
  p_previous_id UUID,
  p_new_maintenance JSONB
)
RETURNS public.maintenances
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  created_maintenance public.maintenances;
BEGIN
  UPDATE public.maintenances
  SET is_recurring = false,
      next_maintenance_date = NULL,
      notify_next = false,
      show_on_dashboard = false
  WHERE id = p_previous_id
    AND user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Maintenance not found or not owned by the current user';
  END IF;

  INSERT INTO public.maintenances (
    user_id, category, maintenance_type, title, reason, maintenance_date,
    parts_cost, products_cost, services_cost, has_warranty, warranty_months,
    warranty_until, provider_name, company_name, provider_contact, is_recurring,
    recurrence_interval_days, next_maintenance_date, notify_next,
    notify_days_before, show_on_dashboard, notes
  )
  VALUES (
    auth.uid(),
    p_new_maintenance->>'category',
    p_new_maintenance->>'maintenance_type',
    p_new_maintenance->>'title',
    p_new_maintenance->>'reason',
    (p_new_maintenance->>'maintenance_date')::DATE,
    COALESCE(NULLIF(p_new_maintenance->>'parts_cost', '')::NUMERIC, 0),
    COALESCE(NULLIF(p_new_maintenance->>'products_cost', '')::NUMERIC, 0),
    COALESCE(NULLIF(p_new_maintenance->>'services_cost', '')::NUMERIC, 0),
    COALESCE((p_new_maintenance->>'has_warranty')::BOOLEAN, false),
    NULLIF(p_new_maintenance->>'warranty_months', '')::INTEGER,
    NULLIF(p_new_maintenance->>'warranty_until', '')::DATE,
    NULLIF(p_new_maintenance->>'provider_name', ''),
    NULLIF(p_new_maintenance->>'company_name', ''),
    NULLIF(p_new_maintenance->>'provider_contact', ''),
    COALESCE((p_new_maintenance->>'is_recurring')::BOOLEAN, false),
    NULLIF(p_new_maintenance->>'recurrence_interval_days', '')::INTEGER,
    NULLIF(p_new_maintenance->>'next_maintenance_date', '')::DATE,
    COALESCE((p_new_maintenance->>'notify_next')::BOOLEAN, false),
    COALESCE(NULLIF(p_new_maintenance->>'notify_days_before', '')::INTEGER, 7),
    COALESCE((p_new_maintenance->>'show_on_dashboard')::BOOLEAN, true),
    NULLIF(p_new_maintenance->>'notes', '')
  )
  RETURNING * INTO created_maintenance;

  RETURN created_maintenance;
END;
$$;

REVOKE ALL ON FUNCTION public.renew_maintenance(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.renew_maintenance(UUID, JSONB) TO authenticated;

CREATE INDEX maintenances_user_date_idx
ON public.maintenances (user_id, maintenance_date DESC);

CREATE INDEX maintenances_pending_email_idx
ON public.maintenances (next_maintenance_date, user_id)
WHERE is_recurring = true
  AND notify_next = true
  AND email_notified_at IS NULL;
