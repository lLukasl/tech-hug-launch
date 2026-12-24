import { describe, expect, it } from "vitest";
import { parseParts, partsSaveSchema, partsMessage, preventiveQuantity, partDateSchema, nextPartDay, partDayRange, partsFilterSchema } from "./parts";

describe("pedidos de peças", () => {
  it("separa quantidades ditadas sem dividir os modelos", () => {
    expect(parseParts("Duas telas do iPhone 11 preta, uma bateria do Moto G8 Play e um conector do A10s")).toEqual([
      { quantidade: 2, descricao: "telas do iPhone 11 preta" },
      { quantidade: 1, descricao: "bateria do Moto G8 Play" },
      { quantidade: 1, descricao: "conector do A10s" },
    ]);
  });
  it("aceita digitação por linha e mantém cor e versão", () => {
    expect(parseParts("3x Tela iPhone XR preta\n2 baterias A20")).toEqual([{ quantidade: 3, descricao: "Tela iPhone XR preta" }, { quantidade: 2, descricao: "baterias A20" }]);
  });
  it("exige quantidade positiva e loja real", () => {
    expect(partsSaveSchema.safeParse({ loja: "sudoeste", itens: [{ quantidade: 0, descricao: "Tela" }] }).success).toBe(false);
    expect(partsSaveSchema.safeParse({ loja: "outra", itens: [{ quantidade: 1, descricao: "Tela" }] }).success).toBe(false);
  });
  it("inclui a loja e quantidades na mensagem do fornecedor", () => {
    expect(partsMessage("Gama", [{ descricao: "Bateria A20", quantidade: 2 }])).toBe("PEDIDO DE PEÇAS — CLÍNICA CELL\nLoja: Gama\n\n• 2x Bateria A20");
  });
  it("estima 14 dias com arredondamento para cima sem afirmar estoque atual", () => {
    expect(preventiveQuantity(10, 30)).toBe(5);
    expect(preventiveQuantity(0, 90)).toBe(0);
  });
  it("permite programar para amanhã sem substituir a data real", () => {
    expect(nextPartDay("2026-12-31")).toBe("2027-01-01");
    expect(partsSaveSchema.parse({ loja: "sudoeste", data_prevista: "2026-12-25", created_at: "2026-12-25", itens: [{ quantidade: 1, descricao: "Tela" }] })).not.toHaveProperty("created_at");
  });
  it("consulta o dia inteiro em Brasília sem incluir a meia noite seguinte", () => {
    expect(partDayRange("2026-12-24")).toEqual(["2026-12-24T00:00:00-03:00", "2026-12-25T00:00:00-03:00"]);
    expect(partsFilterSchema.parse({ date: "2026-12-24" }).dateType).toBe("solicitada");
  });
  it("rejeita datas inexistentes e respeita ano bissexto", () => {
    expect(partDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(nextPartDay("2028-02-28")).toBe("2028-02-29");
  });
  it("informa a programação na lista do fornecedor", () => {
    expect(partsMessage("Gama", [{ descricao: "Tela", quantidade: 1, data_prevista: "2026-12-25" }])).toContain("1x Tela — programado para 25/12/2026");
  });
});