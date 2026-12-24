import { describe, expect, it } from "vitest";
import { parseParts, partsSaveSchema, partsMessage, preventiveQuantity } from "./parts";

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
});