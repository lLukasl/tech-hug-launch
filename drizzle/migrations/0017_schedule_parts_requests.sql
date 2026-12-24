ALTER TABLE public.part_requests ADD COLUMN data_prevista date;
UPDATE public.part_requests SET data_prevista=(created_at AT TIME ZONE 'America/Sao_Paulo')::date WHERE data_prevista IS NULL;
CREATE INDEX part_requests_loja_schedule_idx ON public.part_requests(loja,data_prevista,id);
CREATE FUNCTION public.set_part_request_schedule() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF TG_OP='INSERT' THEN
 NEW.data_prevista:=coalesce(NEW.data_prevista,(now() AT TIME ZONE 'America/Sao_Paulo')::date);
 NEW.created_at:=now();
 IF NEW.data_prevista<(now() AT TIME ZONE 'America/Sao_Paulo')::date THEN RAISE EXCEPTION 'A programação deve ser para hoje ou uma data futura.'; END IF;
 ELSE
 IF NEW.data_prevista IS DISTINCT FROM OLD.data_prevista THEN RAISE EXCEPTION 'A data programada faz parte do histórico. Cancele e registre outro pedido.'; END IF;
 END IF; RETURN NEW; END $$;
CREATE TRIGGER set_part_request_schedule BEFORE INSERT OR UPDATE ON public.part_requests FOR EACH ROW EXECUTE FUNCTION public.set_part_request_schedule();