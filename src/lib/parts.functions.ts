import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { partsFilterSchema, partsSaveSchema, partUpdateSchema, partDayRange } from "./parts";
import { z } from "zod";

export const listPartRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => partsFilterSchema.parse(d))
  .handler(async ({ data, context }) => {
    let query = context.supabase.from("part_requests").select("*", { count: "exact" })
      .order("created_at", { ascending: false }).order("id", { ascending: false });
    if (data.date) {
      if (data.dateType === "programada") query = query.eq("data_prevista", data.date);
      else {
        const [start, end] = partDayRange(data.date);
        query = query.gte("created_at", start).lt("created_at", end);
      }
    } else query = query.gte("created_at", new Date(Date.now() - data.days * 86400000).toISOString());
    if (data.loja) query = query.eq("loja", data.loja);
    if (data.status) query = query.eq("status", data.status);
    const { data: rows, count, error } = await query.range(data.page * 25, data.page * 25 + 24);
    if (error) throw new Error("Não foi possível carregar os pedidos.");
    return { rows: rows ?? [], count: count ?? 0 };
  });

export const savePartRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => partsSaveSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.from("part_requests").insert(data.itens.map((item) => ({ ...item, loja: data.loja, ...(data.data_prevista ? { data_prevista: data.data_prevista } : {}), solicitado_por: context.userId }))).select("id");
    if (error) throw new Error("Não foi possível salvar. Confira a loja e suas permissões.");
    return { ok: true, ids: (rows ?? []).map((row) => row.id) };
  });

export const updatePartRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => partUpdateSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.from("part_requests").update({ status: data.status }).eq("id", data.id).select("id").maybeSingle();
    if (error || !row) throw new Error("Não foi possível alterar. Apenas a gerência da loja pode atualizar pedidos.");
    return { ok: true };
  });

export const getPartsDemand = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => partsFilterSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("parts_demand", { p_days: data.days, p_loja: data.loja });
    if (error) throw new Error("Não foi possível carregar o histórico de peças.");
    return z.array(z.object({ loja: z.string(), descricao: z.string(), solicitadas: z.number(), utilizadas: z.number(), pedidos: z.number() })).parse(result);
  });