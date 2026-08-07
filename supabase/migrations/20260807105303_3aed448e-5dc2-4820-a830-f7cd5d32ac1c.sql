-- Tables: restrict to authenticated only
DROP POLICY IF EXISTS "rock_samples open read" ON public.rock_samples;
DROP POLICY IF EXISTS "rock_samples open insert" ON public.rock_samples;
DROP POLICY IF EXISTS "rock_samples open delete" ON public.rock_samples;
DROP POLICY IF EXISTS "cwru_samples open read" ON public.cwru_samples;
DROP POLICY IF EXISTS "cwru_samples open insert" ON public.cwru_samples;
DROP POLICY IF EXISTS "cwru_samples open delete" ON public.cwru_samples;

REVOKE ALL ON public.rock_samples FROM anon;
REVOKE ALL ON public.cwru_samples FROM anon;
GRANT SELECT, INSERT, DELETE ON public.rock_samples TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.cwru_samples TO authenticated;
GRANT ALL ON public.rock_samples TO service_role;
GRANT ALL ON public.cwru_samples TO service_role;

CREATE POLICY "rock_samples authenticated read" ON public.rock_samples
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "rock_samples authenticated insert" ON public.rock_samples
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "rock_samples authenticated delete" ON public.rock_samples
  FOR DELETE TO authenticated USING (true);

CREATE POLICY "cwru_samples authenticated read" ON public.cwru_samples
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "cwru_samples authenticated insert" ON public.cwru_samples
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "cwru_samples authenticated delete" ON public.cwru_samples
  FOR DELETE TO authenticated USING (true);

-- Storage: restrict to authenticated only
DROP POLICY IF EXISTS "rock-images anon read" ON storage.objects;
DROP POLICY IF EXISTS "rock-images anon insert" ON storage.objects;
DROP POLICY IF EXISTS "rock-images anon delete" ON storage.objects;
DROP POLICY IF EXISTS "cwru-signals anon read" ON storage.objects;
DROP POLICY IF EXISTS "cwru-signals anon insert" ON storage.objects;
DROP POLICY IF EXISTS "cwru-signals anon delete" ON storage.objects;

CREATE POLICY "rock-images authenticated read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'rock-images');
CREATE POLICY "rock-images authenticated insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'rock-images' AND owner = auth.uid());
CREATE POLICY "rock-images authenticated delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'rock-images' AND owner = auth.uid());

CREATE POLICY "cwru-signals authenticated read" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'cwru-signals');
CREATE POLICY "cwru-signals authenticated insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'cwru-signals' AND owner = auth.uid());
CREATE POLICY "cwru-signals authenticated delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id = 'cwru-signals' AND owner = auth.uid());