DROP POLICY IF EXISTS "Public read product photos" ON storage.objects;
CREATE POLICY "Staff read product photos" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'product-photos' AND public.is_staff(auth.uid()));