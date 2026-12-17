CREATE OR REPLACE FUNCTION public.dashboard_label(v text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT lower(regexp_replace(trim(coalesce(v,'')), '\s+', ' ', 'g')) $$;
CREATE OR REPLACE FUNCTION public.manager_dashboard(p_start date, p_end date, p_loja text DEFAULT NULL, p_service text DEFAULT NULL, p_status text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND active AND role IN ('gerente','supervisor','superadmin')) THEN RAISE EXCEPTION 'Acesso negado'; END IF;
IF p_end < p_start OR p_end-p_start > 366 THEN RAISE EXCEPTION 'Período inválido'; END IF;
IF p_loja IS NOT NULL AND NOT public.can_manage_loja(auth.uid(),p_loja) THEN RAISE EXCEPTION 'Loja não autorizada'; END IF;
WITH allowed_orders AS MATERIALIZED (
 SELECT o.* FROM public.service_orders o WHERE public.can_manage_loja(auth.uid(),o.loja) AND (p_loja IS NULL OR o.loja=p_loja)
), labels AS MATERIALIZED (
 SELECT o.id, public.dashboard_label(i->>'discriminacao') AS name FROM allowed_orders o CROSS JOIN LATERAL jsonb_array_elements(o.itens) i
 UNION SELECT id, public.dashboard_label(servicos_realizados) FROM allowed_orders WHERE nullif(trim(servicos_realizados),'') IS NOT NULL
), valid_labels AS MATERIALIZED (SELECT DISTINCT id,name FROM labels WHERE name ~ '[[:alpha:]]'),
 orders AS MATERIALIZED (
 SELECT o.* FROM allowed_orders o WHERE o.created_at >= (p_start::timestamp AT TIME ZONE 'America/Sao_Paulo') AND o.created_at < ((p_end+1)::timestamp AT TIME ZONE 'America/Sao_Paulo') AND (p_status IS NULL OR o.status=p_status) AND (p_service IS NULL OR EXISTS(SELECT 1 FROM valid_labels l WHERE l.id=o.id AND l.name=p_service))
), ss AS MATERIALIZED (
 SELECT s.* FROM public.sales s WHERE public.can_manage_loja(auth.uid(),s.loja) AND (p_loja IS NULL OR s.loja=p_loja) AND s.created_at >= (p_start::timestamp AT TIME ZONE 'America/Sao_Paulo') AND s.created_at < ((p_end+1)::timestamp AT TIME ZONE 'America/Sao_Paulo')
), sale_items AS (
 SELECT public.dashboard_label(i->>'descricao') AS name, coalesce((i->>'quantidade')::numeric,1) AS qty FROM ss CROSS JOIN LATERAL jsonb_array_elements(itens) i WHERE coalesce(i->>'tipo','avulsa') <> 'os'
 UNION ALL SELECT public.dashboard_label(descricao),1 FROM ss WHERE jsonb_array_length(itens)=0 AND origem <> 'os'
), top_products AS (SELECT name,sum(qty) AS quantity FROM sale_items WHERE name<>'' GROUP BY name ORDER BY quantity DESC,name LIMIT 5),
 models AS (SELECT coalesce(nullif(trim(concat_ws(' ',nullif(trim(marca),''),nullif(trim(modelo),''))),''),'Não informado') AS name,sum(quantidade) AS quantity FROM orders GROUP BY public.dashboard_label(concat_ws(' ',marca,modelo)),name ORDER BY quantity DESC,name LIMIT 10),
 daily AS (SELECT to_char(d,'DD/MM') AS name,coalesce(sum(s.total),0) AS value FROM generate_series(p_start::timestamp,p_end::timestamp,'1 day') d LEFT JOIN ss s ON (s.created_at AT TIME ZONE 'America/Sao_Paulo')::date=d::date GROUP BY d ORDER BY d),
 payments AS (SELECT i->>'forma' AS name,sum((i->>'valor')::numeric) AS value FROM ss CROSS JOIN LATERAL jsonb_array_elements(pagamentos) i GROUP BY i->>'forma'),
 statuses AS (SELECT status AS name,count(*) AS quantity FROM orders GROUP BY status),
 services AS (SELECT l.name,count(DISTINCT l.id) AS quantity FROM valid_labels l JOIN orders o ON o.id=l.id GROUP BY l.name ORDER BY quantity DESC,l.name LIMIT 10)
SELECT jsonb_build_object('revenue',(SELECT coalesce(sum(total),0) FROM ss),'salesCount',(SELECT count(*) FROM ss),'ordersCount',(SELECT count(*) FROM orders),'devicesCount',(SELECT coalesce(sum(quantidade),0) FROM orders),'unclassified',(SELECT count(*) FROM orders o WHERE NOT EXISTS(SELECT 1 FROM valid_labels l WHERE l.id=o.id)),'serviceOptions',(SELECT coalesce(jsonb_agg(name ORDER BY name),'[]'::jsonb) FROM (SELECT DISTINCT name FROM valid_labels) a),'products',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM top_products t),'models',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM models t),'daily',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM daily t),'payments',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM payments t),'statuses',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM statuses t),'services',(SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM services t)) INTO result;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.manager_dashboard(date,date,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.manager_dashboard(date,date,text,text,text) TO authenticated;
CREATE INDEX IF NOT EXISTS sales_dashboard_loja_created ON public.sales(loja,created_at);
CREATE INDEX IF NOT EXISTS orders_dashboard_loja_created ON public.service_orders(loja,created_at);