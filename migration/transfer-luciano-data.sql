-- Reassign only the legacy rows verified as belonging to this same email.
-- This keeps other users' rows and the current Premium subscription unchanged.
DO $$
DECLARE
  current_user_id UUID;
  legacy_user_id UUID := 'fdf44143-6ac2-4479-bad9-26779914c841';
  verified_profile_user_id UUID;
  table_name TEXT;
  moved_rows BIGINT;
BEGIN
  SELECT id
  INTO current_user_id
  FROM auth.users
  WHERE lower(email) = lower('lucianocarvalhoura@gmail.com')
  LIMIT 1;

  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Current Auth user not found for lucianocarvalhoura@gmail.com';
  END IF;

  IF current_user_id = legacy_user_id THEN
    RAISE NOTICE 'Legacy and current user IDs already match; no transfer needed.';
    RETURN;
  END IF;

  SELECT user_id
  INTO verified_profile_user_id
  FROM public.profiles
  WHERE user_id = legacy_user_id
    AND lower(email) = lower('lucianocarvalhoura@gmail.com')
  LIMIT 1;

  IF verified_profile_user_id IS NULL THEN
    RAISE EXCEPTION 'Legacy UUID is not verified for lucianocarvalhoura@gmail.com; no rows were changed';
  END IF;

  FOREACH table_name IN ARRAY ARRAY[
    'bank_accounts',
    'credit_cards',
    'categories',
    'subcategories',
    'income_categories',
    'income_subcategories',
    'expenses',
    'incomes',
    'goals',
    'goal_contributions',
    'transaction_groups',
    'payments'
  ] LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL THEN
      EXECUTE format(
        'UPDATE public.%I SET user_id = $1 WHERE user_id = $2',
        table_name
      ) USING current_user_id, legacy_user_id;
      GET DIAGNOSTICS moved_rows = ROW_COUNT;
      RAISE NOTICE '%: reassigned % rows', table_name, moved_rows;
    END IF;
  END LOOP;

  -- notification_settings has UNIQUE(user_id). Keep current settings if present;
  -- otherwise move the verified legacy settings to the current account.
  IF to_regclass('public.notification_settings') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.notification_settings WHERE user_id = legacy_user_id) THEN
      IF EXISTS (SELECT 1 FROM public.notification_settings WHERE user_id = current_user_id) THEN
        DELETE FROM public.notification_settings WHERE user_id = legacy_user_id;
        RAISE NOTICE 'notification_settings: kept current account settings';
      ELSE
        UPDATE public.notification_settings
        SET user_id = current_user_id
        WHERE user_id = legacy_user_id;
        GET DIAGNOSTICS moved_rows = ROW_COUNT;
        RAISE NOTICE 'notification_settings: reassigned % rows', moved_rows;
      END IF;
    END IF;
  END IF;

  -- Keep user_subscriptions unchanged: the current account already has its
  -- active Premium subscription. Null-owner payments and other users are untouched.
  RAISE NOTICE 'Transfer complete for lucianocarvalhoura@gmail.com';
END;
$$;
