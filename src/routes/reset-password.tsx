import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { validatePasswords } from "@/lib/passwords";
import { PasswordFields } from "@/components/PasswordFields";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Redefinir senha — Clínica Cell" },
    { name: "description", content: "Recupere com segurança o acesso à sua conta da Clínica Cell." },
    { property: "og:title", content: "Redefinir senha — Clínica Cell" },
    { property: "og:description", content: "Recuperação de acesso da equipe Clínica Cell." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [status, setStatus] = useState<"checking" | "ready" | "invalid" | "done">("checking");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const recovery = hash.get("type") === "recovery" && !!hash.get("access_token") && !hash.has("error");
    if (!recovery) { setStatus("invalid"); return; }
    // The SDK validates and consumes the implicit recovery tokens. Ordinary sessions are not accepted here.
    const verify = async () => {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const { data, error: userError } = await supabase.auth.getUser();
      if (!alive) return;
      window.history.replaceState(null, "", window.location.pathname);
      setStatus(!sessionError && !userError && sessionData.session && data.user ? "ready" : "invalid");
    };
    void verify().catch(() => { if (alive) setStatus("invalid"); });
    return () => { alive = false; };
  }, []);

  return <main className="flex min-h-screen items-center justify-center bg-background px-4 py-8 text-foreground">
    <div className="w-full max-w-sm space-y-5 rounded-lg border border-border bg-card p-6 shadow-card">
      <img src="/clinica-cell-logo.jpeg" alt="Clínica Cell" className="mx-auto h-16 w-16 object-contain" />
      <h1 className="text-center text-2xl font-bold">Redefinir senha</h1>
      {status === "checking" && <Loader2 aria-label="Verificando link" className="mx-auto h-6 w-6 animate-spin" />}
      {status === "invalid" && <><p role="alert" className="text-sm text-muted-foreground">O link é inválido, expirou ou já foi usado. Solicite um novo link em “Esqueci minha senha”.</p><Button asChild className="w-full"><Link to="/admin">Voltar para entrar</Link></Button></>}
      {status === "done" && <><p role="status" className="text-sm">Senha atualizada. Entre novamente com sua nova senha.</p><Button asChild className="w-full"><Link to="/admin">Entrar</Link></Button></>}
      {status === "ready" && <form className="space-y-5" onSubmit={async (e) => {
        e.preventDefault(); setError("");
        try {
          validatePasswords(password, confirmation); setBusy(true);
          const { error: failure } = await supabase.auth.updateUser({ password });
          if (failure) throw new Error("Não foi possível atualizar a senha. Use uma senha diferente ou solicite um novo link.");
          await supabase.auth.signOut();
          setPassword(""); setConfirmation(""); setStatus("done");
        } catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível atualizar a senha."); }
        finally { setBusy(false); }
      }}>
        <PasswordFields password={password} confirmation={confirmation} onPassword={setPassword} onConfirmation={setConfirmation} disabled={busy} />
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}Salvar nova senha</Button>
      </form>}
    </div>
  </main>;
}