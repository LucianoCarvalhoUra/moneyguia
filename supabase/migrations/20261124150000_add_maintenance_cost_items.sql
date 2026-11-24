ALTER TABLE public.maintenances
ADD COLUMN IF NOT EXISTS cost_items JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.set_maintenance_totals_and_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  item JSONB;
  item_count INTEGER;
  parts_total NUMERIC(12, 2) := 0;
  products_total NUMERIC(12, 2) := 0;
  services_total NUMERIC(12, 2) := 0;
  item_description TEXT;
  item_parts NUMERIC;
  item_products NUMERIC;
  item_services NUMERIC;
BEGIN
  NEW.cost_items := COALESCE(NEW.cost_items, '[]'::jsonb);

  IF jsonb_typeof(NEW.cost_items) <> 'array' THEN
    RAISE EXCEPTION 'cost_items must be a JSON array';
  END IF;

  item_count := jsonb_array_length(NEW.cost_items);

  IF item_count > 0 THEN
    FOR item IN SELECT value FROM jsonb_array_elements(NEW.cost_items)
    LOOP
      IF jsonb_typeof(item) <> 'object' THEN
        RAISE EXCEPTION 'Each cost item must be a JSON object';
      END IF;

      item_description := NULLIF(BTRIM(COALESCE(item->>'description', '')), '');
      IF item_description IS NULL THEN
        RAISE EXCEPTION 'Cost item description is required';
      END IF;

      IF NOT (item ? 'parts_cost' AND item ? 'products_cost' AND item ? 'services_cost') THEN
        RAISE EXCEPTION 'Each cost item must contain parts_cost, products_cost and services_cost';
      END IF;

      BEGIN
        item_parts := (item->>'parts_cost')::NUMERIC;
        item_products := (item->>'products_cost')::NUMERIC;
        item_services := (item->>'services_cost')::NUMERIC;
      EXCEPTION WHEN invalid_text_representation THEN
        RAISE EXCEPTION 'Maintenance costs must be valid numbers';
      END;

      IF item_parts IS NULL OR item_products IS NULL OR item_services IS NULL
         OR item_parts < 0 OR item_products < 0 OR item_services < 0
         OR item_parts = 'NaN'::NUMERIC
         OR item_products = 'NaN'::NUMERIC
         OR item_services = 'NaN'::NUMERIC THEN
        RAISE EXCEPTION 'Maintenance costs must be finite, non-negative amounts';
      END IF;

      parts_total := parts_total + item_parts;
      products_total := products_total + item_products;
      services_total := services_total + item_services;
    END LOOP;

    NEW.parts_cost := ROUND(parts_total, 2);
    NEW.products_cost := ROUND(products_total, 2);
    NEW.services_cost := ROUND(services_total, 2);
  END IF;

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

DROP TRIGGER IF EXISTS maintenances_set_totals_and_updated_at ON public.maintenances;
CREATE TRIGGER maintenances_set_totals_and_updated_at
BEFORE INSERT OR UPDATE ON public.maintenances
FOR EACH ROW
EXECUTE FUNCTION public.set_maintenance_totals_and_updated_at();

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
  cost_items JSONB;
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

  cost_items := CASE
    WHEN jsonb_typeof(p_new_maintenance->'cost_items') = 'array'
      THEN p_new_maintenance->'cost_items'
    ELSE '[]'::jsonb
  END;

  INSERT INTO public.maintenances (
    user_id, category, maintenance_type, title, reason, maintenance_date,
    cost_items, parts_cost, products_cost, services_cost, has_warranty,
    warranty_months, warranty_until, provider_name, company_name,
    provider_contact, is_recurring, recurrence_interval_days,
    next_maintenance_date, notify_next, notify_days_before,
    show_on_dashboard, notes
  )
  VALUES (
    auth.uid(),
    p_new_maintenance->>'category',
    p_new_maintenance->>'maintenance_type',
    p_new_maintenance->>'title',
    p_new_maintenance->>'reason',
    (p_new_maintenance->>'maintenance_date')::DATE,
    cost_items,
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
