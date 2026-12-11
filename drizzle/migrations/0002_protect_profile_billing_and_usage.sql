CREATE OR REPLACE FUNCTION public.restrict_profile_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Definer current_user and shared authenticator session_user are not caller roles.
  IF current_setting('role', true) = 'service_role'
     OR (current_setting('role', true) = 'none' AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.is_pro := false;
    NEW.subscription_tier := 'free';
    NEW.stripe_customer_id := NULL;
    NEW.scans_today := 0;
    NEW.scans_today_reset_at := CURRENT_DATE;
    NEW.created_at := now();
  ELSE
    NEW.is_pro := OLD.is_pro;
    NEW.subscription_tier := OLD.subscription_tier;
    NEW.stripe_customer_id := OLD.stripe_customer_id;
    NEW.scans_today := OLD.scans_today;
    NEW.scans_today_reset_at := OLD.scans_today_reset_at;
    NEW.user_id := OLD.user_id;
    NEW.created_at := OLD.created_at;
    NEW.id := OLD.id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS restrict_profile_update_trigger ON public.profiles;
CREATE TRIGGER restrict_profile_update_trigger BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.restrict_profile_update();
REVOKE INSERT, UPDATE ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE INSERT (id, user_id, display_name, avatar_url, scans_today, scans_today_reset_at, is_pro, created_at, updated_at, subscription_tier, stripe_customer_id),
UPDATE (id, user_id, display_name, avatar_url, scans_today, scans_today_reset_at, is_pro, created_at, updated_at, subscription_tier, stripe_customer_id)
ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT INSERT (user_id, display_name, avatar_url), UPDATE (display_name, avatar_url) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
REVOKE ALL ON FUNCTION public.restrict_profile_update() FROM PUBLIC, anon, authenticated;

CREATE TEMP TABLE profile_protection_check (LIKE public.profiles INCLUDING DEFAULTS) ON COMMIT DROP;
GRANT SELECT, INSERT, UPDATE ON profile_protection_check TO authenticated, service_role;
CREATE TRIGGER profile_protection_check_trigger BEFORE INSERT OR UPDATE ON profile_protection_check
FOR EACH ROW EXECUTE FUNCTION public.restrict_profile_update();
DO $$
DECLARE
  prior_role text := current_setting('role');
  fixture_user uuid := gen_random_uuid();
  row_value record;
BEGIN
  PERFORM set_config('role', 'authenticated', true);
  INSERT INTO profile_protection_check (user_id, display_name, is_pro, subscription_tier, stripe_customer_id, scans_today, scans_today_reset_at)
  VALUES (fixture_user, 'Initial', true, 'pro', 'fake_customer', -10, CURRENT_DATE + 10);
  SELECT * INTO row_value FROM profile_protection_check WHERE user_id = fixture_user;
  IF row_value.is_pro OR row_value.subscription_tier <> 'free' OR row_value.stripe_customer_id IS NOT NULL
     OR row_value.scans_today <> 0 OR row_value.scans_today_reset_at <> CURRENT_DATE THEN
    RAISE EXCEPTION 'Ordinary profile inserts must use free-account defaults';
  END IF;
  PERFORM set_config('role', 'service_role', true);
  UPDATE profile_protection_check SET scans_today = 3 WHERE user_id = fixture_user;
  PERFORM set_config('role', 'authenticated', true);
  UPDATE profile_protection_check SET is_pro = true, subscription_tier = 'pro', stripe_customer_id = 'fake_customer',
    scans_today = 0, scans_today_reset_at = CURRENT_DATE + 10, display_name = 'Updated', avatar_url = 'test-avatar'
  WHERE user_id = fixture_user;
  SELECT * INTO row_value FROM profile_protection_check WHERE user_id = fixture_user;
  IF row_value.is_pro OR row_value.subscription_tier <> 'free' OR row_value.stripe_customer_id IS NOT NULL THEN
    RAISE EXCEPTION 'Ordinary users must not change subscription fields';
  END IF;
  IF row_value.scans_today <> 3 OR row_value.scans_today_reset_at <> CURRENT_DATE THEN
    RAISE EXCEPTION 'Ordinary users must not reset scan usage';
  END IF;
  IF row_value.display_name <> 'Updated' OR row_value.avatar_url <> 'test-avatar' THEN
    RAISE EXCEPTION 'Ordinary users must retain display-name and avatar editing';
  END IF;
  PERFORM set_config('role', 'service_role', true);
  UPDATE profile_protection_check SET is_pro = true, subscription_tier = 'pro', stripe_customer_id = 'trusted_customer',
    scans_today = 4, scans_today_reset_at = CURRENT_DATE + 1 WHERE user_id = fixture_user;
  SELECT * INTO row_value FROM profile_protection_check WHERE user_id = fixture_user;
  IF NOT row_value.is_pro OR row_value.subscription_tier <> 'pro' OR row_value.stripe_customer_id <> 'trusted_customer'
     OR row_value.scans_today <> 4 OR row_value.scans_today_reset_at <> CURRENT_DATE + 1 THEN
    RAISE EXCEPTION 'Trusted servers must retain subscription and usage updates';
  END IF;
  PERFORM set_config('role', prior_role, true);
  IF has_column_privilege('authenticated','public.profiles','subscription_tier','UPDATE')
     OR has_column_privilege('authenticated','public.profiles','scans_today','UPDATE')
     OR has_column_privilege('authenticated','public.profiles','is_pro','INSERT')
     OR has_column_privilege('anon','public.profiles','display_name','UPDATE') THEN
    RAISE EXCEPTION 'Protected profile columns must not have client write grants';
  END IF;
  IF NOT has_column_privilege('authenticated','public.profiles','display_name','UPDATE')
     OR NOT has_column_privilege('authenticated','public.profiles','user_id','INSERT') THEN
    RAISE EXCEPTION 'Safe profile writes must remain permitted';
  END IF;
END;
$$;