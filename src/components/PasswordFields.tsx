import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordFields({ password, confirmation, onPassword, onConfirmation, disabled = false }: {
  password: string; confirmation: string; onPassword: (value: string) => void;
  onConfirmation: (value: string) => void; disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return <div className="space-y-4">
    <div className="space-y-2">
      <Label htmlFor="new-password">Nova senha</Label>
      <div className="relative">
        <Input id="new-password" type={visible ? "text" : "password"} autoComplete="new-password"
          minLength={8} maxLength={72} required disabled={disabled} className="pr-12"
          value={password} onChange={(e) => onPassword(e.target.value)} />
        <Button type="button" size="icon" variant="ghost" className="absolute right-0 top-0"
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"} title={visible ? "Ocultar senha" : "Mostrar senha"}
          onClick={() => setVisible(!visible)}>{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
      </div>
      <p className="text-xs text-muted-foreground">De 8 a 72 caracteres.</p>
    </div>
    <div className="space-y-2">
      <Label htmlFor="confirm-password">Confirmar nova senha</Label>
      <Input id="confirm-password" type={visible ? "text" : "password"} autoComplete="new-password"
        minLength={8} maxLength={72} required disabled={disabled} value={confirmation}
        onChange={(e) => onConfirmation(e.target.value)} />
    </div>
  </div>;
}