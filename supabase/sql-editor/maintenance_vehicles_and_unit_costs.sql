-- SQL completo para execução manual no Editor SQL do Supabase.
-- Não execute se esta migração já estiver aplicada; use o arquivo de migration como fonte de implantação.
CREATE TABLE IF NOT EXISTS public.maintenance_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (BTRIM(name) <> ''),
  plate TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS maintenance_vehicles_user_created_idx
ON public.maintenance_vehicles (user_id, created_at DESC);

ALTER TABLE public.maintenance_vehicles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own maintenance vehicles" ON public.maintenance_vehicles;
CREATE POLICY "Users can view their own maintenance vehicles"
ON public.maintenance_vehicles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert their own maintenance vehicles" ON public.maintenance_vehicles;
CREATE POLICY "Users can insert their own maintenance vehicles"
ON public.maintenance_vehicles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own maintenance vehicles" ON public.maintenance_vehicles;
CREATE POLICY "Users can update their own maintenance vehicles"
ON public.maintenance_vehicles FOR UPDATE TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their own maintenance vehicles" ON public.maintenance_vehicles;
CREATE POLICY "Users can delete their own maintenance vehicles"
ON public.maintenance_vehicles FOR DELETE TO authenticated
USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.maintenance_vehicles TO authenticated;

ALTER TABLE public.maintenances
  ADD COLUMN IF NOT EXISTS vehicle_id UUID
    REFERENCES public.maintenance_vehicles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE INDEX IF NOT EXISTS maintenances_vehicle_id_idx
ON public.maintenances (vehicle_id)
WHERE vehicle_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.maintenance_items_from_legacy(
  p_cost_items JSONB,
  p_parts_cost NUMERIC,
  p_products_cost NUMERIC,
  p_services_cost NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  converted_items JSONB;
  has_invalid_legacy_items BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(COALESCE(p_cost_items, '[]'::jsonb)) = 'array'
        THEN COALESCE(p_cost_items, '[]'::jsonb)
        ELSE '[]'::jsonb
      END
    ) AS legacy(value)
    WHERE jsonb_typeof(legacy.value) <> 'object'
      OR COALESCE(legacy.value->>'parts_cost', '') !~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
      OR COALESCE(legacy.value->>'products_cost', '') !~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
      OR COALESCE(legacy.value->>'services_cost', '') !~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$'
  )
  INTO has_invalid_legacy_items;

  IF NOT has_invalid_legacy_items THEN
    SELECT jsonb_agg(
    jsonb_build_object(
      'id', COALESCE(NULLIF(legacy.value->>'id', ''), 'legacy-' || legacy.ordinality) || '-' || item_type,
      'description', COALESCE(NULLIF(BTRIM(legacy.value->>'description'), ''), 'Custos anteriores sem detalhamento'),
      'item_type', item_type,
      'quantity', 1,
      'unit_price', ROUND(item_cost, 2),
      'total_price', ROUND(item_cost, 2)
    )
    ORDER BY legacy.ordinality, type_order
  )
  INTO converted_items
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(COALESCE(p_cost_items, '[]'::jsonb)) = 'array'
      THEN COALESCE(p_cost_items, '[]'::jsonb)
      ELSE '[]'::jsonb
    END
  ) WITH ORDINALITY AS legacy(value, ordinality)
  CROSS JOIN LATERAL (
    VALUES
      (1, 'parts', CASE WHEN (legacy.value->>'parts_cost') ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$' THEN (legacy.value->>'parts_cost')::NUMERIC ELSE 0 END),
      (2, 'products', CASE WHEN (legacy.value->>'products_cost') ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$' THEN (legacy.value->>'products_cost')::NUMERIC ELSE 0 END),
      (3, 'services', CASE WHEN (legacy.value->>'services_cost') ~ '^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$' THEN (legacy.value->>'services_cost')::NUMERIC ELSE 0 END)
  ) AS legacy_costs(type_order, item_type, item_cost)
  WHERE jsonb_typeof(legacy.value) = 'object'
    AND item_cost > 0
    AND item_cost <> 'NaN'::NUMERIC;
  END IF;

  IF COALESCE(jsonb_array_length(converted_items), 0) > 0 THEN
    RETURN converted_items;
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'id', 'legacy-' || item_type,
      'description', 'Custos anteriores sem detalhamento',
      'item_type', item_type,
      'quantity', 1,
      'unit_price', ROUND(item_cost, 2),
      'total_price', ROUND(item_cost, 2)
    )
    ORDER BY type_order
  )
  INTO converted_items
  FROM (
    VALUES
      (1, 'parts', COALESCE(p_parts_cost, 0)),
      (2, 'products', COALESCE(p_products_cost, 0)),
      (3, 'services', COALESCE(p_services_cost, 0))
  ) AS totals(type_order, item_type, item_cost)
  WHERE item_cost > 0
    AND item_cost <> 'NaN'::NUMERIC;

  RETURN COALESCE(converted_items, '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_maintenance_totals_and_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  item JSONB;
  legacy_source BOOLEAN := false;
  item_count INTEGER;
  item_id TEXT;
  item_description TEXT;
  item_type TEXT;
  item_quantity NUMERIC;
  item_unit_price NUMERIC;
  item_total NUMERIC;
  parts_total NUMERIC(12, 2) := 0;
  products_total NUMERIC(12, 2) := 0;
  services_total NUMERIC(12, 2) := 0;
  normalized_items JSONB := '[]'::jsonb;
  normalized_cost_items JSONB := '[]'::jsonb;
BEGIN
  NEW.items := COALESCE(NEW.items, '[]'::jsonb);
  NEW.cost_items := COALESCE(NEW.cost_items, '[]'::jsonb);

  IF jsonb_typeof(NEW.items) <> 'array' THEN
    RAISE EXCEPTION 'items must be a JSON array';
  END IF;
  IF jsonb_typeof(NEW.cost_items) <> 'array' THEN
    RAISE EXCEPTION 'cost_items must be a JSON array';
  END IF;

  IF NEW.category <> 'vehicle' THEN
    NEW.vehicle_id := NULL;
  END IF;

  IF NEW.vehicle_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.maintenance_vehicles vehicle
    WHERE vehicle.id = NEW.vehicle_id
      AND vehicle.user_id = NEW.user_id
  ) THEN
    RAISE EXCEPTION 'Vehicle not found or not owned by the current user';
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.items IS NOT DISTINCT FROM OLD.items
     AND NEW.cost_items IS DISTINCT FROM OLD.cost_items THEN
    legacy_source := true;
  ELSIF jsonb_array_length(NEW.items) = 0
     AND jsonb_array_length(NEW.cost_items) > 0 THEN
    legacy_source := true;
  END IF;

  IF legacy_source THEN
    NEW.items := public.maintenance_items_from_legacy(
      NEW.cost_items,
      NEW.parts_cost,
      NEW.products_cost,
      NEW.services_cost
    );
  END IF;

  item_count := jsonb_array_length(NEW.items);
  IF item_count > 0 THEN
    FOR item IN SELECT value FROM jsonb_array_elements(NEW.items)
    LOOP
      IF jsonb_typeof(item) <> 'object' THEN
        RAISE EXCEPTION 'Each maintenance item must be a JSON object';
      END IF;

      item_description := NULLIF(BTRIM(COALESCE(item->>'description', '')), '');
      item_type := item->>'item_type';
      IF item_description IS NULL THEN
        RAISE EXCEPTION 'Maintenance item description is required';
      END IF;
      IF item_type IS NULL OR item_type NOT IN ('parts', 'products', 'services') THEN
        RAISE EXCEPTION 'Maintenance item type is invalid';
      END IF;
      IF NOT (item ? 'quantity' AND item ? 'unit_price') THEN
        RAISE EXCEPTION 'Each maintenance item must contain quantity and unit_price';
      END IF;

      BEGIN
        item_quantity := (item->>'quantity')::NUMERIC;
        item_unit_price := ROUND((item->>'unit_price')::NUMERIC, 2);
      EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
        RAISE EXCEPTION 'Maintenance item quantity and unit price must be valid numbers';
      END;

      IF item_quantity IS NULL OR item_unit_price IS NULL
         OR item_quantity <= 0 OR item_unit_price < 0
         OR item_quantity::TEXT IN ('NaN', 'Infinity', '-Infinity')
         OR item_unit_price::TEXT IN ('NaN', 'Infinity', '-Infinity') THEN
        RAISE EXCEPTION 'Maintenance item quantity and unit price must be valid non-negative amounts';
      END IF;

      item_total := ROUND(item_quantity * item_unit_price, 2);
      item_id := COALESCE(NULLIF(item->>'id', ''), gen_random_uuid()::TEXT);
      normalized_items := normalized_items || jsonb_build_array(jsonb_build_object(
        'id', item_id,
        'description', item_description,
        'item_type', item_type,
        'quantity', item_quantity,
        'unit_price', item_unit_price,
        'total_price', item_total
      ));
      normalized_cost_items := normalized_cost_items || jsonb_build_array(jsonb_build_object(
        'id', item_id,
        'description', item_description,
        'parts_cost', CASE WHEN item_type = 'parts' THEN item_total ELSE 0 END,
        'products_cost', CASE WHEN item_type = 'products' THEN item_total ELSE 0 END,
        'services_cost', CASE WHEN item_type = 'services' THEN item_total ELSE 0 END
      ));

      CASE item_type
        WHEN 'parts' THEN parts_total := parts_total + item_total;
        WHEN 'products' THEN products_total := products_total + item_total;
        WHEN 'services' THEN services_total := services_total + item_total;
      END CASE;
    END LOOP;

    NEW.items := normalized_items;
    NEW.cost_items := normalized_cost_items;
    NEW.parts_cost := ROUND(parts_total, 2);
    NEW.products_cost := ROUND(products_total, 2);
    NEW.services_cost := ROUND(services_total, 2);
  ELSIF legacy_source THEN
    NEW.parts_cost := 0;
    NEW.products_cost := 0;
    NEW.services_cost := 0;
  ELSIF TG_OP = 'UPDATE' AND NEW.items IS DISTINCT FROM OLD.items THEN
    NEW.parts_cost := 0;
    NEW.products_cost := 0;
    NEW.services_cost := 0;
  END IF;

  NEW.total_cost := COALESCE(NEW.parts_cost, 0)
    + COALESCE(NEW.products_cost, 0)
    + COALESCE(NEW.services_cost, 0);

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

UPDATE public.maintenances
SET items = public.maintenance_items_from_legacy(
  cost_items,
  parts_cost,
  products_cost,
  services_cost
)
WHERE items IS NULL OR items = '[]'::jsonb;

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
  items JSONB;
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

  items := CASE
    WHEN jsonb_typeof(p_new_maintenance->'items') = 'array'
      THEN p_new_maintenance->'items'
    ELSE '[]'::jsonb
  END;
  cost_items := CASE
    WHEN jsonb_typeof(p_new_maintenance->'cost_items') = 'array'
      THEN p_new_maintenance->'cost_items'
    ELSE '[]'::jsonb
  END;

  INSERT INTO public.maintenances (
    user_id, category, maintenance_type, title, reason, maintenance_date,
    vehicle_id, items, cost_items, parts_cost, products_cost, services_cost,
    has_warranty, warranty_months, warranty_until, provider_name, company_name,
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
    NULLIF(p_new_maintenance->>'vehicle_id', '')::UUID,
    items,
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

REVOKE ALL ON FUNCTION public.renew_maintenance(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.renew_maintenance(UUID, JSONB) TO authenticated;
