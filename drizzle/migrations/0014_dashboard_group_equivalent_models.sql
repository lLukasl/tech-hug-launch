DO $$
DECLARE definition text;
BEGIN
 definition := pg_get_functiondef('public.manager_dashboard(date,date,text,text,text)'::regprocedure);
 IF position('GROUP BY public.dashboard_label(concat_ws('' '',marca,modelo)),name' IN definition) = 0 THEN RAISE EXCEPTION 'Agrupamento esperado não encontrado'; END IF;
 definition := replace(definition, 'SELECT coalesce(nullif(trim(concat_ws('' '',nullif(trim(marca),''''),nullif(trim(modelo),''''))),''''),''Não informado'') AS name,sum(quantidade)', 'SELECT min(coalesce(nullif(trim(concat_ws('' '',nullif(trim(marca),''''),nullif(trim(modelo),''''))),''''),''Não informado'')) AS name,sum(quantidade)');
 definition := replace(definition, 'GROUP BY public.dashboard_label(concat_ws('' '',marca,modelo)),name', 'GROUP BY public.dashboard_label(concat_ws('' '',nullif(trim(marca),''''),nullif(trim(modelo),'''')))');
 EXECUTE definition;
END $$;