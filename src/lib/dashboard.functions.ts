import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dashboardAccess, dashboardInput, dashboardResult } from "./dashboard";

export const getManagerDashboard = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => dashboardInput.parse(d))
  .handler(async ({ data, context }) => {
    const { data: role, error: roleError } = await context.supabase.from("user_roles")
      .select("role, active").eq("user_id", context.userId).maybeSingle();
    if (roleError || !role || !dashboardAccess(role.role, role.active)) throw new Error("Acesso negado.");
    const { data: result, error } = await context.supabase.rpc("manager_dashboard", {
      p_start: data.start, p_end: data.end,
      ...(data.loja ? { p_loja: data.loja } : {}),
      ...(data.service ? { p_service: data.service } : {}),
      ...(data.status ? { p_status: data.status } : {}),
    });
    if (error) throw new Error("Não foi possível carregar os indicadores. Confira as lojas permitidas e tente novamente.");
    return dashboardResult.parse(result);
  });