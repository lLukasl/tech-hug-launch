DROP POLICY IF EXISTS "Public read products" ON public.products;
CREATE POLICY "Public read catalog products" ON public.products FOR SELECT TO anon, authenticated USING (status IN ('disponivel','vendido'));
CREATE POLICY "Staff read all products" ON public.products FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));