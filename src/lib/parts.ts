import { z } from "zod";

export const partStatuses = { pendente: "Pendente", enviado: "Enviado ao fornecedor", recebido: "Recebido", utilizado: "Utilizado", cancelado: "Cancelado" } as const;
export const partItemSchema = z.object({ descricao: z.string().trim().min(2).max(160), quantidade: z.number().int().min(1).max(999) });
export type PartDraft = z.infer<typeof partItemSchema>;
export const partDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((date) => {
  const parsed = new Date(`${date}T12:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}, "Data inválida");
export const partsSaveSchema = z.object({ loja: z.enum(["matriz", "gama", "sudoeste", "ponte-alta-norte"]), data_prevista: partDateSchema.optional(), itens: z.array(partItemSchema).min(1).max(50) });
export const partsFilterSchema = z.object({ loja: z.string().max(40).default(""), status: z.string().max(20).default(""), days: z.union([z.literal(30), z.literal(60), z.literal(90)]).default(30), page: z.number().int().min(0).max(10000).default(0), date: partDateSchema.optional(), dateType: z.enum(["solicitada", "programada"]).default("solicitada") });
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

export function partsMessage(loja: string, itens: (PartDraft & { data_prevista?: string | null })[]) {
  return `PEDIDO DE PEÇAS — CLÍNICA CELL\nLoja: ${loja}\n\n${itens.map((i) => `• ${i.quantidade}x ${i.descricao}${i.data_prevista ? ` — programado para ${i.data_prevista.split("-").reverse().join("/")}` : ""}`).join("\n")}`;
}
export function nextPartDay(date: string) {
  const parsed = new Date(`${partDateSchema.parse(date)}T12:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + 1);
  return parsed.toISOString().slice(0, 10);
}
export function partDayRange(date: string) {
  return [`${partDateSchema.parse(date)}T00:00:00-03:00`, `${nextPartDay(date)}T00:00:00-03:00`] as const;
}
export function preventiveQuantity(quantity: number, days: number) {
  return Math.ceil(quantity * 14 / days);
}