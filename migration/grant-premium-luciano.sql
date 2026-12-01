-- Grants the active Premium plan to this existing Auth user.
-- Run once in the SQL Editor of project pihpdvtrhmfwpyqjlfup.
DO $$
DECLARE
  target_user_id UUID;
  premium_plan_id UUID;
BEGIN
  SELECT id
  INTO target_user_id
  FROM auth.users
  WHERE lower(email) = lower('lucianocarvalhoura@gmail.com')
  LIMIT 1;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'No Auth user found for lucianocarvalhoura@gmail.com';
  END IF;

  SELECT id
  INTO premium_plan_id
  FROM public.subscription_plans
  WHERE plan_type = 'premium'
    AND is_active = true
  LIMIT 1;

  IF premium_plan_id IS NULL THEN
    RAISE EXCEPTION 'No active Premium plan found in public.subscription_plans';
  END IF;

  INSERT INTO public.user_subscriptions (
    user_id,
    plan_id,
    billing_cycle,
    status,
    starts_at,
    expires_at
  )
  VALUES (
    target_user_id,
    premium_plan_id,
    'monthly',
    'active',
    now(),
    NULL
  )
  ON CONFLICT (user_id) DO UPDATE
  SET plan_id = EXCLUDED.plan_id,
      billing_cycle = EXCLUDED.billing_cycle,
      status = EXCLUDED.status,
      starts_at = EXCLUDED.starts_at,
      expires_at = EXCLUDED.expires_at,
      updated_at = now();

  RAISE NOTICE 'Premium plan granted to lucianocarvalhoura@gmail.com';
END;
$$;
