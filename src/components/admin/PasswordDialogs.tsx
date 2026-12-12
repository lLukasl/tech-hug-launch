import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { resetMemberPassword } from "@/lib/admin.functions";
import { validatePasswords } from "@/lib/passwords";
import { PasswordFields } from "@/components/PasswordFields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function MemberPasswordDialog({ userId, email, onClose }: { userId: string; email: string | null; onClose: () => void }) {
  const reset = useServerFn(resetMemberPassword);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>Redefinir senha</DialogTitle>
        <DialogDescription className="break-all">Conta: {email}. A nova senha vale imediatamente, sem envio de e-mail; os registros permanecem intactos.</DialogDescription></DialogHeader>
      <form className="space-y-5" onSubmit={async (e) => {
        e.preventDefault();
        try {
          validatePasswords(password, confirmation);
          setBusy(true);
          await reset({ data: { userId, password } });
          setPassword(""); setConfirmation("");
          toast.success("Senha redefinida. Informe a nova senha ao funcionário por um canal privado.");
          onClose();
        } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível redefinir a senha."); }
        finally { setBusy(false); }
      }}>
        <PasswordFields password={password} confirmation={confirmation} onPassword={setPassword} onConfirmation={setConfirmation} disabled={busy} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}Salvar nova senha</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}

export function ForgotPasswordDialog({ initialEmail, onClose }: { initialEmail: string; onClose: () => void }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader><DialogTitle>Recuperar senha</DialogTitle><DialogDescription>Receba um link para criar uma nova senha no e-mail da sua conta.</DialogDescription></DialogHeader>
      {sent ? <div className="space-y-4">
        <p role="status" className="text-sm">Se houver uma conta para esse e-mail, você receberá um link de recuperação. Confira também o spam.</p>
        <Button className="w-full" onClick={onClose}>Voltar para entrar</Button>
      </div> : <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError("");
        try {
          const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
          if (failure) throw new Error(failure.status === 429 ? "Aguarde alguns minutos antes de solicitar outro link." : "Não foi possível enviar o link. Tente novamente mais tarde.");
          setSent(true);
        } catch (failure) { setError(failure instanceof Error ? failure.message : "Não foi possível enviar o link."); }
        finally { setBusy(false); }
      }}>
        <div className="space-y-2"><Label htmlFor="recovery-email">E-mail da conta</Label><Input id="recovery-email" type="email" autoComplete="email" required value={email} disabled={busy} onChange={(e) => setEmail(e.target.value)} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Mail className="mr-2 h-4 w-4" />}Enviar link de recuperação</Button>
      </form>}
    </DialogContent>
  </Dialog>;
}