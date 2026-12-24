CREATE TABLE public.part_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loja text NOT NULL, descricao text NOT NULL CHECK (char_length(descricao) BETWEEN 2 AND 160), quantidade integer NOT NULL CHECK (quantidade BETWEEN 1 AND 999), status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','enviado','recebido','utilizado','cancelado')), solicitado_por uuid NOT NULL DEFAULT auth.uid(), solicitado_por_email text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), atualizado_por uuid, CHECK (loja IN ('matriz','gama','sudoeste','ponte-alta-norte'))
);
GRANT SELECT, INSERT, UPDATE ON public.part_requests TO authenticated;
GRANT ALL ON public.part_requests TO service_role;
ALTER TABLE public.part_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read authorized parts" ON public.part_requests FOR SELECT TO authenticated USING (public.can_sell_loja((select auth.uid()),loja));
CREATE POLICY "Staff request authorized parts" ON public.part_requests FOR INSERT TO authenticated WITH CHECK (public.can_sell_loja((select auth.uid()),loja) AND solicitado_por=(select auth.uid()) AND status='pendente');
CREATE POLICY "Managers update authorized parts" ON public.part_requests FOR UPDATE TO authenticated USING (public.can_manage_loja((select auth.uid()),loja)) WITH CHECK (public.can_manage_loja((select auth.uid()),loja));
CREATE INDEX part_requests_loja_created_idx ON public.part_requests(loja,created_at DESC,id);
CREATE INDEX part_requests_requester_idx ON public.part_requests(solicitado_por,created_at DESC);
CREATE FUNCTION public.guard_part_request() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF TG_OP='INSERT' THEN
 NEW.solicitado_por_email := coalesce((select email from public.user_roles where user_id=NEW.solicitado_por and active limit 1),'');
 ELSE
 IF NEW.loja IS DISTINCT FROM OLD.loja OR NEW.descricao IS DISTINCT FROM OLD.descricao OR NEW.quantidade IS DISTINCT FROM OLD.quantidade OR NEW.solicitado_por IS DISTINCT FROM OLD.solicitado_por OR NEW.solicitado_por_email IS DISTINCT FROM OLD.solicitado_por_email OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN RAISE EXCEPTION 'Pedido imutável. Cancele e registre a correção.'; END IF;
 NEW.updated_at:=now(); NEW.atualizado_por:=auth.uid();
 END IF; RETURN NEW; END $$;
CREATE TRIGGER guard_part_request BEFORE INSERT OR UPDATE ON public.part_requests FOR EACH ROW EXECUTE FUNCTION public.guard_part_request();
CREATE FUNCTION public.parts_demand(p_days integer DEFAULT 30,p_loja text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$ BEGIN
 IF p_days NOT IN (30,60,90) OR NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'Acesso ou período inválido'; END IF;
 IF p_loja<>'' AND NOT public.can_sell_loja(auth.uid(),p_loja) THEN RAISE EXCEPTION 'Loja não autorizada'; END IF;
 RETURN (SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) FROM (
 SELECT loja, min(descricao) AS descricao, sum(quantidade) AS solicitadas, coalesce(sum(quantidade) FILTER(WHERE status='utilizado'),0) AS utilizadas, count(*) AS pedidos FROM public.part_requests WHERE created_at>=now()-make_interval(days=>p_days) AND status<>'cancelado' AND (p_loja='' OR loja=p_loja) GROUP BY loja, public.dashboard_label(descricao) ORDER BY sum(quantidade) DESC,loja,min(descricao) LIMIT 20
 ) r); END $$;
REVOKE ALL ON FUNCTION public.parts_demand(integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.parts_demand(integer,text) TO authenticated,service_role;