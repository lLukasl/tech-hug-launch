import { describe, expect, it } from "vitest";
import { dashboardAccess, dashboardInput } from "./dashboard";

describe("acesso aos dashboards", () => {
  it("libera apenas gerentes, supervisão e Superadmin ativos", () => {
    for (const role of ["gerente", "supervisor", "superadmin"]) expect(dashboardAccess(role, true)).toBe(true);
    expect(dashboardAccess("member", true)).toBe(false);
    expect(dashboardAccess("supervisor", false)).toBe(false);
  });
  it("aceita qualquer serviço registrado, não uma lista fixa", () => {
    const result = dashboardInput.parse({ start: "2026-12-01", end: "2026-12-31", loja: null, service: "display oled e bateria", status: null });
    expect(result.service).toBe("display oled e bateria");
  });
  it("rejeita datas inexistentes e intervalo invertido", () => {
    const input = { start: "2026-12-01", end: "2026-11-01", loja: null, service: null, status: null };
    expect(dashboardInput.safeParse(input).success).toBe(false);
    expect(dashboardInput.safeParse({ ...input, end: "2026-02-30" }).success).toBe(false);
  });
});