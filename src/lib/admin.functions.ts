import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canResetMemberPassword, newPasswordSchema } from "./passwords";

const credsSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(72),
});

export const resetMemberPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), password: newPasswordSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: actor, error: actorError } = await context.supabase.from("user_roles")
      .select("role, active").eq("user_id", context.userId).maybeSingle();
    if (actorError || !actor?.active || !["superadmin", "supervisor"].includes(actor.role)) throw new Error("Acesso negado.");
    const { data: target, error: targetError } = await context.supabase.from("user_roles")
      .select("role").eq("user_id", data.userId).maybeSingle();
    if (targetError || !target || !canResetMemberPassword(actor.role, target.role, actor.active)) throw new Error("Você não pode redefinir a senha desta conta.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error("Não foi possível redefinir a senha. Use uma senha diferente e tente novamente.");
    return { ok: true };
  });

/** Cria o superadmin inicial. Só funciona enquanto nenhum superadmin existir. */
export const bootstrapSuperadmin = createServerFn({ method: "POST" })
  .inputValidator((d) => credsSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "superadmin");
    if ((count ?? 0) > 0) throw new Error("O superadmin já foi criado.");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });
    if (error || !created.user) throw new Error(error?.message ?? "Erro ao criar conta");
    await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: created.user.id, role: "superadmin", email: data.email });
    return { ok: true };
  });

export const hasSuperadmin = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { count } = await supabaseAdmin
    .from("user_roles")
    .select("id", { count: "exact", head: true })
    .eq("role", "superadmin");
  return { exists: (count ?? 0) > 0 };
});

async function assertManager(context: { supabase: { rpc: (fn: "is_manager", args: { _user_id: string }) => PromiseLike<{ data: unknown }> }; userId: string }) {
  const { data } = await context.supabase.rpc("is_manager", { _user_id: context.userId });
  if (!data) throw new Error("Acesso negado");
}

async function assertGlobal(context: { supabase: { rpc: (fn: "is_global", args: { _user_id: string }) => PromiseLike<{ data: unknown }> }; userId: string }) {
  const { data } = await context.supabase.rpc("is_global", { _user_id: context.userId });
  if (!data) throw new Error("Acesso negado");
}

async function assertSuperadmin(context: { supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "superadmin" }) => PromiseLike<{ data: unknown }> }; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "superadmin",
  });
  if (!data) throw new Error("Acesso negado");
}

export const createMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    credsSchema
      .extend({
        role: z.enum(["member", "gerente", "supervisor"]).default("member"),
        loja: z.string().max(50).nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertGlobal(context);
    if (data.role === "supervisor") await assertSuperadmin(context);
    let loja = data.role === "supervisor" ? null : (data.loja ?? null);
    if (data.role !== "supervisor" && !loja) throw new Error("Escolha a unidade da conta.");
    const { data: isGlobal } = await context.supabase.rpc("is_global", { _user_id: context.userId });
    if (!isGlobal) {
      const { data: own } = await context.supabase.rpc("user_loja", { _user_id: context.userId });
      loja = (own as string | null) ?? null;
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
    });
    if (error || !created.user) throw new Error(error?.message ?? "Erro ao criar conta");
    await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: created.user.id, role: data.role, email: data.email, loja, lojas: loja ? [loja] : [] });
    return { ok: true };
  });

export const setMemberActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertGlobal(context);
    if (data.userId === context.userId)
      throw new Error("Você não pode desativar sua própria conta.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: target } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", data.userId)
      .maybeSingle();
    if (!target || target.role === "superadmin") throw new Error("Conta não pode ser alterada.");
    if (target.role === "supervisor") await assertSuperadmin(context);
    if (target.role === "gerente") await assertGlobal(context);
    await supabaseAdmin
      .from("user_roles")
      .update({ active: data.active })
      .eq("user_id", data.userId);
    await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      ban_duration: data.active ? "none" : "876000h",
    });
    return { ok: true };
  });

async function loadTarget(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  return { supabaseAdmin, target: data };
}

/** Exclui definitivamente a conta. Só superadmin e supervisor. */
export const deleteMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertGlobal(context);
    if (data.userId === context.userId) throw new Error("Você não pode excluir sua própria conta.");
    const { supabaseAdmin, target } = await loadTarget(data.userId);
    if (!target || target.role === "superadmin") throw new Error("Conta não pode ser excluída.");
    if (target.role === "supervisor") await assertSuperadmin(context);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Altera a(s) loja(s) associada(s). Vendedor: 1 loja; gerente: 1 ou mais. Só superadmin e supervisor. */
export const setMemberLoja = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ userId: z.string().uuid(), lojas: z.array(z.string().min(1).max(50)).min(1).max(20) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertGlobal(context);
    const { supabaseAdmin, target } = await loadTarget(data.userId);
    if (!target || target.role === "superadmin" || target.role === "supervisor")
      throw new Error("Essa conta não tem loja associada.");
    const lojas = target.role === "gerente" ? Array.from(new Set(data.lojas)) : [data.lojas[0]];
    const { error } = await supabaseAdmin
      .from("user_roles")
      .update({ loja: lojas[0], lojas })
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
