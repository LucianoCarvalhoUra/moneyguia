-- Grant Admin access to this Auth user and prevent self-promotion through the app.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.is_admin(check_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(bool_or(p.is_admin), false)
  FROM public.profiles AS p
  WHERE p.id = check_user_id OR p.user_id = check_user_id;
$$;

CREATE OR REPLACE FUNCTION public.has_role(check_user_id UUID, required_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin(check_user_id)
    OR required_role IN ('user', 'viewer');
$$;

CREATE OR REPLACE FUNCTION public.prevent_authenticated_admin_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() = 'authenticated' AND NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    RAISE EXCEPTION 'Only a trusted administrator can change is_admin';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profiles_admin_flag ON public.profiles;
CREATE TRIGGER protect_profiles_admin_flag
  BEFORE UPDATE OF is_admin ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_authenticated_admin_change();

DO $$
DECLARE
  target_user_id UUID;
  updated_rows BIGINT;
BEGIN
  SELECT id INTO target_user_id
  FROM auth.users
  WHERE lower(email) = lower('lucianocarvalhoura@gmail.com')
  LIMIT 1;

  IF target_user_id IS NULL THEN
    RAISE EXCEPTION 'Auth user lucianocarvalhoura@gmail.com was not found';
  END IF;

  UPDATE public.profiles
  SET is_admin = true
  WHERE user_id = target_user_id;
  GET DIAGNOSTICS updated_rows = ROW_COUNT;

  IF updated_rows = 0 THEN
    UPDATE public.profiles
    SET is_admin = true
    WHERE id = target_user_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
  END IF;

  IF updated_rows = 0 THEN
    RAISE EXCEPTION 'Profile for lucianocarvalhoura@gmail.com was not found';
  END IF;

  RAISE NOTICE 'Admin access granted to lucianocarvalhoura@gmail.com';
END;
$$;
