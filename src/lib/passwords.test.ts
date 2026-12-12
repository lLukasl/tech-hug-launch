import { describe, expect, it } from "vitest";
import { canResetMemberPassword, validatePasswords } from "./passwords";

describe("redefinição de senhas", () => {
  it("superadmin pode redefinir todos os cargos", () => {
    for (const role of ["superadmin", "supervisor", "gerente", "member"]) expect(canResetMemberPassword("superadmin", role, true)).toBe(true);
  });
  it("supervisor pode redefinir outros supervisores, gerentes e vendedores, mas não superadmin", () => {
    expect(canResetMemberPassword("supervisor", "supervisor", true)).toBe(true);
    expect(canResetMemberPassword("supervisor", "gerente", true)).toBe(true);
    expect(canResetMemberPassword("supervisor", "member", true)).toBe(true);
    expect(canResetMemberPassword("supervisor", "superadmin", true)).toBe(false);
  });
  it("gerentes e vendedores não podem redefinir contas da equipe", () => {
    for (const role of ["gerente", "member"]) expect(canResetMemberPassword(role, "member", true)).toBe(false);
  });
  it("contas inativas não podem redefinir senhas", () => expect(canResetMemberPassword("superadmin", "member", false)).toBe(false));
  it("exige ao menos 8 caracteres", () => {
    expect(() => validatePasswords("1234567", "1234567")).toThrow();
    expect(() => validatePasswords("12345678", "12345678")).not.toThrow();
  });
  it("exige confirmação igual", () => expect(() => validatePasswords("novaSenha123", "outraSenha123")).toThrow("As senhas não coincidem."));
});