import { z } from "zod";

export const newPasswordSchema = z.string().min(8, "A senha deve ter ao menos 8 caracteres.").max(72, "A senha deve ter no máximo 72 caracteres.");

export function canResetMemberPassword(actorRole: string, targetRole: string, active: boolean) {
  if (!active) return false;
  if (actorRole === "superadmin") return ["superadmin", "supervisor", "gerente", "member"].includes(targetRole);
  return actorRole === "supervisor" && ["supervisor", "gerente", "member"].includes(targetRole);
}

export function validatePasswords(password: string, confirmation: string) {
  newPasswordSchema.parse(password);
  if (password !== confirmation) throw new Error("As senhas não coincidem.");
}