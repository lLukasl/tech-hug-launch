import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Loader2, LogOut, Plus, Pencil, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Toaster } from "@/components/ui/sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProductForm } from "@/components/admin/ProductForm";
import { ServiceOrders, OsAudit } from "@/components/admin/ServiceOrders";
import { Sales } from "@/components/admin/Sales";
import { Finance } from "@/components/admin/Finance";
import { Indicators } from "@/components/admin/Indicators";
import { PartsRequests } from "@/components/admin/PartsRequests";
import { units } from "@/lib/units";
import { Docs } from "@/components/admin/Docs";
import { ForgotPasswordDialog, MemberPasswordDialog } from "@/components/admin/PasswordDialogs";
import { canResetMemberPassword } from "@/lib/passwords";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  PHOTO_BUCKET,
  condicaoLabel,
  fetchProducts,
  formatBRL,
  fullName,
  type ProductWithUrls,
} from "@/lib/products";
import {
  bootstrapSuperadmin,
  createMember,
  hasSuperadmin,
  setMemberActive,
  deleteMember,
  setMemberLoja,
} from "@/lib/admin.functions";

const logo = "/clinica-cell-logo.jpeg";

export const Route = createFileRoute("/admin")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { indMonth?: string; indLoja?: string; indService?: string; indStatus?: string; partsLoja?: string; partsDays?: string; partsStatus?: string; partsPage?: string; partsDate?: string; partsDateMode?: string } => ({
    ...(typeof search["partsLoja"] === "string" ? { partsLoja: search["partsLoja"] } : {}),
    ...(typeof search["partsDays"] === "string" ? { partsDays: search["partsDays"] } : {}),
    ...(typeof search["partsStatus"] === "string" ? { partsStatus: search["partsStatus"] } : {}),
    ...(typeof search["partsPage"] === "string" ? { partsPage: search["partsPage"] } : {}),
    ...(typeof search["partsDate"] === "string" ? { partsDate: search["partsDate"] } : {}),
    ...(typeof search["partsDateMode"] === "string" ? { partsDateMode: search["partsDateMode"] } : {}),
    ...(typeof search["indMonth"] === "string" ? { indMonth: search["indMonth"] } : {}),
    ...(typeof search["indLoja"] === "string" ? { indLoja: search["indLoja"] } : {}),
    ...(typeof search["indService"] === "string" ? { indService: search["indService"] } : {}),
    ...(typeof search["indStatus"] === "string" ? { indStatus: search["indStatus"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Área administrativa — Clínica Cell" },
      { name: "description", content: "Gerenciamento do encarte digital da Clínica Cell." },
      { property: "og:title", content: "Área administrativa — Clínica Cell" },
      { property: "og:description", content: "Gerenciamento do encarte digital." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminPage,
});

type Role = "superadmin" | "gerente" | "member" | "supervisor";
type Session = { userId: string; role: Role; email: string; loja: string | null; lojas: string[] };

function AdminPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<"loading" | "out" | Session>("loading");

  const resolve = async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return setState("out");
    const { data: r } = await supabase
      .from("user_roles")
      .select("role, active, loja, lojas")
      .eq("user_id", data.user.id)
      .maybeSingle();
    if (!r || !r.active) {
      await supabase.auth.signOut();
      toast.error("Acesso não autorizado.");
      navigate({ to: "/", replace: true });
      return;
    }
    setState({ userId: data.user.id, role: r.role as Role, email: data.user.email ?? "", loja: r.loja ?? null, lojas: r.lojas ?? [] });
  };

  useEffect(() => {
    resolve();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") resolve();
    });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Toaster />
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Link to="/" className="flex items-center gap-2">
            <img src={logo} alt="Clínica Cell" className="h-auto w-10" />
            <span className="font-display text-lg font-bold">
              Clínica<span className="text-primary">Cell</span>
            </span>
          </Link>
          <span className="text-sm text-muted-foreground">Admin</span>
          {typeof state === "object" && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={async () => {
                await supabase.auth.signOut();
                navigate({ to: "/", replace: true });
              }}
            >
              <LogOut className="mr-2 h-4 w-4" /> Sair
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        {state === "loading" && <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />}
        {state === "out" && <LoginForm />}
        {typeof state === "object" && (
          <Tabs defaultValue="produtos">
            <TabsList className="mb-6 h-auto flex-wrap">
              <TabsTrigger value="produtos">Produtos</TabsTrigger>
              <TabsTrigger value="os">Ordens de Serviço</TabsTrigger>
              <TabsTrigger value="vendas">Vendas</TabsTrigger>
              <TabsTrigger value="pecas">Pedidos de Peças</TabsTrigger>
              {state.role !== "member" && <TabsTrigger value="indicadores">Dashboard</TabsTrigger>}
              {state.role !== "member" && <TabsTrigger value="financeiro">Financeiro</TabsTrigger>}
              {state.role !== "member" && <TabsTrigger value="auditoria">Auditoria</TabsTrigger>}
              <TabsTrigger value="ajuda">Ajuda</TabsTrigger>
            </TabsList>
            <TabsContent value="ajuda">
              <Docs role={state.role} />
            </TabsContent>
            <TabsContent value="pecas">
              <PartsRequests userId={state.userId} isGlobal={state.role === "superadmin" || state.role === "supervisor"} isManager={state.role !== "member"} lojas={Array.from(new Set([...state.lojas, ...(state.loja ? [state.loja] : [])]))} />
            </TabsContent>
            <TabsContent value="produtos">
              <Dashboard role={state.role} userId={state.userId} />
            </TabsContent>
            <TabsContent value="os">
              <ServiceOrders
                userId={state.userId}
                email={state.email}
                userLoja={state.loja} userLojas={state.lojas}
                isGlobal={state.role === "superadmin" || state.role === "supervisor"}
                isManager={state.role !== "member"}
              />
            </TabsContent>
            <TabsContent value="vendas">
              <Sales
                userId={state.userId}
                email={state.email}
                isManager={state.role !== "member"}
                isGlobal={state.role === "superadmin" || state.role === "supervisor"}
                userLoja={state.loja} userLojas={state.lojas}
              />
            </TabsContent>
            {state.role !== "member" && <TabsContent value="indicadores">
              <Indicators userId={state.userId} isGlobal={state.role === "superadmin" || state.role === "supervisor"} lojas={Array.from(new Set([...state.lojas, ...(state.loja ? [state.loja] : [])]))} />
            </TabsContent>}
            {state.role !== "member" && (
              <TabsContent value="financeiro">
                <Finance
                  userId={state.userId}
                  email={state.email}
                  isManager
                  isGlobal={state.role === "superadmin" || state.role === "supervisor"}
                  userLoja={state.loja} userLojas={state.lojas}
                />
              </TabsContent>
            )}
            {state.role !== "member" && (
              <TabsContent value="auditoria">
                <OsAudit userLoja={state.loja} userLojas={state.lojas} isGlobal={state.role === "superadmin" || state.role === "supervisor"} />
              </TabsContent>
            )}
          </Tabs>
        )}
      </main>
    </div>
  );
}

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const checkSuper = useServerFn(hasSuperadmin);
  const bootstrap = useServerFn(bootstrapSuperadmin);
  const { data: sa } = useQuery({ queryKey: ["has-superadmin"], queryFn: () => checkSuper() });
  const isSetup = sa ? !sa.exists : false;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (isSetup) {
        if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres.");
        await bootstrap({ data: { email, password } });
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error("E-mail ou senha inválidos.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao entrar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-sm rounded-2xl border border-border bg-card p-6 shadow-card">
      <h1 className="text-2xl font-bold">{isSetup ? "Criar conta do superadmin" : "Entrar"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {isSetup
          ? "Primeiro acesso: defina o e-mail e a senha do administrador principal."
          : "Acesso restrito à equipe Clínica Cell."}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Senha</Label>
          <Input
            id="password"
            type="password"
            autoComplete={isSetup ? "new-password" : "current-password"}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {isSetup ? "Criar e entrar" : "Entrar"}
        </Button>
        {!isSetup && <Button type="button" variant="link" className="w-full" disabled={busy} onClick={() => setForgot(true)}>Esqueci minha senha</Button>}
      </form>
      {forgot && <ForgotPasswordDialog initialEmail={email} onClose={() => setForgot(false)} />}
    </div>
  );
}

function Dashboard({ role, userId }: { role: Role; userId: string }) {
  const qc = useQueryClient();
  const { data: products, isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: fetchProducts,
  });
  const [editing, setEditing] = useState<ProductWithUrls | "new" | null>(null);
  const [deleting, setDeleting] = useState<ProductWithUrls | null>(null);
  const [showTeam, setShowTeam] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["products"] });

  const toggleSold = async (p: ProductWithUrls) => {
    const status = p.status === "vendido" ? "disponivel" : "vendido";
    const { error } = await supabase.from("products").update({ status }).eq("id", p.id);
    if (error) return toast.error(error.message);
    refresh();
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("products").delete().eq("id", deleting.id);
    if (error) return toast.error(error.message);
    if (deleting.fotos.length) await supabase.storage.from(PHOTO_BUCKET).remove(deleting.fotos);
    toast.success("Produto excluído.");
    setDeleting(null);
    refresh();
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Produtos do encarte</h1>
        <div className="ml-auto flex gap-2">
          {(role === "superadmin" || role === "supervisor") && (
            <Button variant="outline" onClick={() => setShowTeam(true)}>
              <Users className="mr-2 h-4 w-4" /> Equipe
            </Button>
          )}
          <Button onClick={() => setEditing("new")}>
            <Plus className="mr-2 h-4 w-4" /> Novo Produto
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin text-primary" />
      ) : !products?.length ? (
        <p className="mt-10 text-center text-muted-foreground">Nenhum produto cadastrado ainda.</p>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((p) => (
            <li
              key={p.id}
              className="flex gap-3 rounded-xl border border-border bg-card p-3 shadow-card"
            >
              <div className="aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                {p.fotoUrls[0] && (
                  <img src={p.fotoUrls[0]} alt="" className="h-full w-full object-cover" />
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate font-semibold">{fullName(p)}</p>
                <p className="text-sm text-muted-foreground">
                  {formatBRL(p.preco)}
                  {p.condicao && ` · ${condicaoLabel[p.condicao]}`}
                </p>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <Switch checked={p.status === "vendido"} onCheckedChange={() => toggleSold(p)} />
                  {p.status === "vendido" ? "Vendido" : "Disponível"}
                </label>
                <div className="mt-auto flex gap-1 pt-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(p)}>
                    <Pencil className="mr-1 h-4 w-4" /> Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setDeleting(p)}
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Excluir
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "Novo Produto" : "Editar produto"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <ProductForm
              initial={editing === "new" ? undefined : editing}
              onDone={() => {
                setEditing(null);
                refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir produto</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {(role === "superadmin" || role === "supervisor") && (
        <Dialog open={showTeam} onOpenChange={setShowTeam}>
          <DialogContent className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Equipe</DialogTitle>
            </DialogHeader>
            <TeamManager selfId={userId} isSuper={role === "superadmin"} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

const ROLE_LABEL: Record<string, string> = {
  superadmin: "Superadmin",
  supervisor: "Supervisor Geral",
  gerente: "Gerente",
  member: "Vendedor",
};

function TeamManager({ selfId, isSuper }: { selfId: string; isSuper: boolean }) {
  const qc = useQueryClient();
  const create = useServerFn(createMember);
  const setActive = useServerFn(setMemberActive);
  const remove = useServerFn(deleteMember);
  const changeLoja = useServerFn(setMemberLoja);
  const [removing, setRemoving] = useState<{ user_id: string; email: string | null } | null>(null);
  const [resetting, setResetting] = useState<{ user_id: string; email: string | null } | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newRole, setNewRole] = useState<"member" | "gerente" | "supervisor">("member");
  const [newLoja, setNewLoja] = useState(units[0].id);
  const [busy, setBusy] = useState(false);
  const { data: members } = useQuery({
    queryKey: ["members"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("user_id, email, role, active, loja, lojas")
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await create({
        data: { email, password, role: newRole, loja: newRole === "supervisor" ? null : newLoja },
      });
      toast.success("Conta criada.");
      setEmail("");
      setPassword("");
      qc.invalidateQueries({ queryKey: ["members"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao criar conta.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <ul className="space-y-2">
        {members?.map((m) => (
          <li
            key={m.user_id}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{m.email}</p>
              <p className="text-xs text-muted-foreground">
                {ROLE_LABEL[m.role] ?? m.role}
                {(m.lojas?.length ? m.lojas : m.loja ? [m.loja] : []).map((l) => ` · ${units.find((u) => u.id === l)?.shortName ?? l}`).join("")}
              </p>
            </div>
            {canResetMemberPassword(isSuper ? "superadmin" : "supervisor", m.role, true) && (
              <Button size="icon" variant="ghost" aria-label={`Redefinir senha de ${m.email ?? "membro"}`} title="Redefinir senha"
                onClick={() => setResetting({ user_id: m.user_id, email: m.email })}>
                <KeyRound className="h-4 w-4" />
              </Button>
            )}
            {m.user_id !== selfId && m.role !== "superadmin" && (isSuper || m.role !== "supervisor") && (
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {m.role === "member" && (
                  <select
                    aria-label="Loja associada"
                    className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                    value={m.loja ?? ""}
                    onChange={async (e) => {
                      try {
                        await changeLoja({ data: { userId: m.user_id, lojas: [e.target.value] } });
                        toast.success("Loja atualizada.");
                        qc.invalidateQueries({ queryKey: ["members"] });
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Erro.");
                      }
                    }}
                  >
                    {!m.loja && <option value="">Sem loja</option>}
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>{u.shortName}</option>
                    ))}
                  </select>
                )}
                {m.role === "gerente" && (
                  <div className="flex flex-wrap gap-2" aria-label="Lojas do gerente">
                    {units.map((u) => {
                      const current = m.lojas?.length ? m.lojas : m.loja ? [m.loja] : [];
                      const on = current.includes(u.id);
                      return (
                        <label key={u.id} className="flex items-center gap-1 rounded-md border border-input px-2 py-1 text-xs">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={async () => {
                              const next = on ? current.filter((x) => x !== u.id) : [...current, u.id];
                              if (!next.length) return toast.error("O gerente precisa de pelo menos uma loja.");
                              try {
                                await changeLoja({ data: { userId: m.user_id, lojas: next } });
                                toast.success("Lojas atualizadas.");
                                qc.invalidateQueries({ queryKey: ["members"] });
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Erro.");
                              }
                            }}
                          />
                          {u.shortName}
                        </label>
                      );
                    })}
                  </div>
                )}
                <label className="flex items-center gap-2 text-xs">
                  <Switch
                    checked={m.active}
                    onCheckedChange={async (v) => {
                      try {
                        await setActive({ data: { userId: m.user_id, active: v } });
                        qc.invalidateQueries({ queryKey: ["members"] });
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Erro.");
                      }
                    }}
                  />
                  {m.active ? "Ativo" : "Desativado"}
                </label>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Excluir membro"
                  onClick={() => setRemoving({ user_id: m.user_id, email: m.email })}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {resetting && <MemberPasswordDialog userId={resetting.user_id} email={resetting.email} onClose={() => setResetting(null)} />}
      <form onSubmit={add} className="space-y-3 border-t border-border pt-4">
        <p className="text-sm font-semibold">Adicionar conta</p>
        {isSuper && (
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as "member" | "gerente" | "supervisor")}
          >
            <option value="member">Vendedor</option>
            <option value="gerente">Gerente</option>
            <option value="supervisor">Supervisor Geral (acesso a todas as lojas)</option>
          </select>
        )}
        {newRole !== "supervisor" && (
          <select
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            value={newLoja}
            onChange={(e) => setNewLoja(e.target.value)}
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
        )}
        <Input
          type="email"
          placeholder="E-mail"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          type="password"
          placeholder="Senha (mín. 8 caracteres)"
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" disabled={busy} className="w-full">
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Criar conta
        </Button>
      </form>
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir membro</AlertDialogTitle>
            <AlertDialogDescription>
              A conta {removing?.email} será excluída e perderá o acesso. As vendas e ordens já registradas continuam no histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!removing) return;
                try {
                  await remove({ data: { userId: removing.user_id } });
                  toast.success("Membro excluído.");
                  qc.invalidateQueries({ queryKey: ["members"] });
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Erro ao excluir.");
                } finally {
                  setRemoving(null);
                }
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir membro</AlertDialogTitle>
            <AlertDialogDescription>
              A conta {removing?.email} será excluída e perderá o acesso. As vendas e ordens já registradas continuam no histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!removing) return;
                try {
                  await remove({ data: { userId: removing.user_id } });
                  toast.success("Membro excluído.");
                  qc.invalidateQueries({ queryKey: ["members"] });
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Erro ao excluir.");
                } finally {
                  setRemoving(null);
                }
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
