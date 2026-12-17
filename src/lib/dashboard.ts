import { z } from "zod";

export function dashboardAccess(role: string, active: boolean) {
  return active && ["gerente", "supervisor", "superadmin"].includes(role);
}
export const dashboardInput = z.object({
  start: z.string().date(), end: z.string().date(),
  loja: z.string().max(50).nullable(), service: z.string().max(10000).nullable(),
  status: z.enum(["aberta", "em_andamento", "pronta", "entregue", "cancelada"]).nullable(),
}).refine(d => d.end >= d.start && (Date.parse(d.end) - Date.parse(d.start)) / 86400000 <= 366, "Escolha um período de até um ano.");
const quantity = z.object({ name: z.string(), quantity: z.number() });
const value = z.object({ name: z.string(), value: z.number() });
export const dashboardResult = z.object({
  revenue: z.number(), salesCount: z.number(), ordersCount: z.number(), devicesCount: z.number(),
  unclassified: z.number(), serviceOptions: z.array(z.string()), products: z.array(quantity),
  models: z.array(quantity), daily: z.array(value), payments: z.array(value),
  statuses: z.array(quantity), services: z.array(quantity),
});
export type DashboardResult = z.infer<typeof dashboardResult>;