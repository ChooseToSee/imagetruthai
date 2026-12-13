DROP POLICY IF EXISTS "Users can view their own scans" ON public.scan_history;
CREATE POLICY "Paid users can view their own scans"
ON public.scan_history
FOR SELECT
TO authenticated
USING (
  user_id = (select auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = (select auth.uid())
      AND p.subscription_tier IN ('plus', 'pro')
  )
);

CREATE INDEX IF NOT EXISTS scan_history_user_created_idx
  ON public.scan_history (user_id, created_at DESC);

DROP POLICY IF EXISTS "Users can view their own scan images" ON storage.objects;
CREATE POLICY "Users can view their own scan images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'scan-images'
  AND (storage.foldername(name))[1] = (select auth.uid())::text
);