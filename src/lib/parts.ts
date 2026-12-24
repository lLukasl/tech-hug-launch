import { z } from "zod";

export const partStatuses = { pendente: "Pendente", enviado: "Enviado ao fornecedor", recebido: "Recebido", utilizado: "Utilizado", cancelado: "Cancelado" } as const;
export const partItemSchema = z.object({ descricao: z.string().trim().min(2).max(160), quantidade: z.number().int().min(1).max(999) });
export type PartDraft = z.infer<typeof partItemSchema>;
export const partsSaveSchema = z.object({ loja: z.enum(["matriz", "gama", "sudoeste", "ponte-alta-norte"]), itens: z.array(partItemSchema).min(1).max(50) });
export const partsFilterSchema = z.object({ loja: z.string().max(40).default(""), status: z.string().max(20).default(""), days: z.union([z.literal(30), z.literal(60), z.literal(90)]).default(30), page: z.number().int().min(0).max(10000).default(0) });
export const partUpdateSchema = z.object({ id: z.string().uuid(), status: z.enum(["pendente", "enviado", "recebido", "utilizado", "cancelado"]) });
const numbers: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const qty = "(?:\\d+|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)";

/** Split only before explicit quantities: model names/numbers remain intact. */
export function parseParts(text: string): PartDraft[] {
  return text.trim().split(new RegExp(`(?:[\\n;,]+|\\s+e\\s+(?=${qty}\\s)|\\.\\s+(?=${qty}\\s))`, "i")).filter(Boolean).map((line) => {
    const match = line.trim().match(new RegExp(`^(${qty})(?=\\s|x\\b)\\s*(?:x\\s*|unidades?\\s+(?:de\\s+)?|peças?\\s+(?:de\\s+)?)?(.*)$`, "i"));
    return { quantidade: match ? numbers[match[1].toLowerCase()] ?? Number(match[1]) : 1, descricao: (match ? match[2] : line).trim() };
  });
}

export function partsMessage(loja: string, itens: PartDraft[]) {
  return `PEDIDO DE PEÇAS — CLÍNICA CELL\nLoja: ${loja}\n\n${itens.map((i) => `• ${i.quantidade}x ${i.descricao}`).join("\n")}`;
}
export function preventiveQuantity(quantity: number, days: number) {
  return Math.ceil(quantity * 14 / days);
}