import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getManagerDashboard } from "@/lib/dashboard.functions";
import { monthRange, todaySP, FORMAS } from "@/lib/finance";
import { OS_STATUS } from "@/lib/service-orders";
import { formatBRL } from "@/lib/products";
import { units } from "@/lib/units";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

const api = getRouteApi("/admin");
const selectClass = "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm";

export function Indicators({ userId, isGlobal, lojas }: { userId: string; isGlobal: boolean; lojas: string[] }) {
  const search = api.useSearch();
  const navigate = api.useNavigate();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(search.indMonth ?? "") ? search.indMonth! : todaySP().slice(0, 7);
  const [start, end] = monthRange(month);
  const loja = search.indLoja || null;
  const service = search.indService || null;
  const status = OS_STATUS.find(s => s.value === search.indStatus)?.value ?? null;
  const fetchDashboard = useServerFn(getManagerDashboard);
  const query = useQuery({ queryKey: ["manager-dashboard", userId, start, end, loja, service, status],
    queryFn: () => fetchDashboard({ data: { start, end, loja, service, status } }), staleTime: 0 });
  const update = (patch: Partial<typeof search>) => navigate({ search: prev => ({ ...prev, ...patch }), replace: true });
  const data = query.data;
  return <section className="space-y-6">
    <div><h1 className="text-2xl font-bold">Dashboard</h1><p className="text-sm text-muted-foreground">Vendas e manutenção em uma visão. Dados das lojas que você pode gerenciar.</p></div>
    <Card><CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
      <div className="min-w-0 space-y-2"><Label htmlFor="ind-month">Mês de referência</Label><Input id="ind-month" type="month" value={month} onChange={e => update({ indMonth: e.target.value })} /></div>
      <div className="min-w-0 space-y-2"><Label htmlFor="ind-loja">Unidade</Label><select id="ind-loja" className={selectClass} value={loja ?? ""} onChange={e => update({ indLoja: e.target.value, indService: undefined })}><option value="">{isGlobal ? "Todas as unidades" : "Minhas unidades"}</option>{units.filter(u => isGlobal || lojas.includes(u.id)).map(u => <option key={u.id} value={u.id}>{u.shortName}</option>)}</select></div>
      <div className="min-w-0 space-y-2"><Label htmlFor="ind-service">Serviço registrado (OS)</Label><select id="ind-service" className={selectClass} value={service ?? ""} onChange={e => update({ indService: e.target.value })}><option value="">Todos os serviços</option>{service && !data?.serviceOptions.includes(service) && <option value={service}>{service}</option>}{data?.serviceOptions.map(s => <option key={s} value={s}>{s}</option>)}</select></div>
      <div className="min-w-0 space-y-2"><Label htmlFor="ind-status">Status da OS</Label><select id="ind-status" className={selectClass} value={status ?? ""} onChange={e => update({ indStatus: e.target.value })}><option value="">Todos os status</option>{OS_STATUS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
    </CardContent></Card>
    <p className="text-xs text-muted-foreground">O mês considera o horário de Brasília. Serviço e status filtram somente a manutenção, pela data de entrada da OS.</p>
    {query.isPending && <p role="status">Carregando indicadores…</p>}
    {query.isError && <div role="alert" className="rounded-lg border border-destructive p-4"><p>{query.error.message}</p><Button variant="outline" className="mt-3" onClick={() => query.refetch()}>Tentar novamente</Button></div>}
    {data && <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric name="Faturamento" value={formatBRL(data.revenue)} green />
        <Metric name="Vendas realizadas" value={String(data.salesCount)} />
        <Metric name="Ticket médio" value={formatBRL(data.salesCount ? data.revenue / data.salesCount : 0)} />
        <Metric name="Aparelhos recebidos" value={String(data.devicesCount)} />
      </div>
      <Card><CardHeader><CardTitle>Evolução diária das vendas</CardTitle></CardHeader><CardContent>
        {!data.salesCount ? <p className="text-muted-foreground">Nenhuma venda neste período.</p> : <div className="h-64 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.daily} margin={{ left: 0, right: 12 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis width={65} tick={{ fontSize: 11 }} /><Tooltip formatter={v => formatBRL(Number(v))} /><Line type="monotone" dataKey="value" name="Faturamento" stroke="var(--cta)" strokeWidth={3} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>}
        <details className="mt-3 text-sm"><summary className="cursor-pointer">Ver valores por dia</summary><ul className="mt-2 grid gap-1 sm:grid-cols-3">{data.daily.map(d => <li key={d.name}>{d.name}: {formatBRL(d.value)}</li>)}</ul></details>
      </CardContent></Card>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <Ranking title="5 produtos mais vendidos do mês" rows={data.products} note="Ranking por unidades vendidas, incluindo itens avulsos. Serviços de OS não entram. Nomes iguais são agrupados; descrições diferentes permanecem separadas." />
        <Card className="min-w-0"><CardHeader><CardTitle>Vendas por pagamento</CardTitle></CardHeader><CardContent><ValueBars rows={data.payments.map(p => ({ name: FORMAS.find(f => f.value === p.name)?.label ?? p.name, value: p.value }))} /></CardContent></Card>
        <Ranking title="Aparelhos com mais manutenção" rows={data.models} note={`${data.ordersCount} OS no período selecionado. Contagem por aparelhos recebidos; não significa taxa de defeito do modelo.`} />
        <Ranking title="Serviços mais registrados" rows={data.services} note="Contagem de OS por serviço: uma ordem com vários serviços pode aparecer em mais de um grupo." />
      </div>
      <Card><CardHeader><CardTitle>Ordens por status</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-3">{OS_STATUS.map(s => <div key={s.value} className="rounded-lg bg-muted px-4 py-3 text-sm">{s.label}: <strong>{data.statuses.find(x => x.name === s.value)?.quantity ?? 0}</strong></div>)}</CardContent></Card>
      <p className="text-xs text-muted-foreground">Os filtros vêm das descrições dos itens e dos serviços realizados em todo o histórico das suas lojas. Espaços e maiúsculas são padronizados. {data.unclassified} OS do período sem descrição de serviço utilizável; registros como “01” não viram filtros. Canceladas entram apenas quando incluídas no status selecionado.</p>
    </>}
  </section>;
}
function Metric({ name, value, green = false }: { name: string; value: string; green?: boolean }) {
  return <Card className={green ? "bg-cta text-cta-foreground" : ""}><CardContent className="pt-5"><p className="text-sm">{name}</p><p className="mt-2 text-2xl font-bold">{value}</p></CardContent></Card>;
}
function Ranking({ title, rows, note }: { title: string; rows: { name: string; quantity: number }[]; note: string }) {
  return <Card className="min-w-0"><CardHeader><CardTitle>{title}</CardTitle></CardHeader><CardContent><ValueBars rows={rows.map(r => ({ name: r.name, value: r.quantity }))} money={false} /><p className="mt-4 text-xs text-muted-foreground">{note}</p></CardContent></Card>;
}
function ValueBars({ rows, money = true }: { rows: { name: string; value: number }[]; money?: boolean }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nenhum registro para os filtros selecionados.</p>;
  return <><div className="min-w-0" style={{ height: Math.max(180, rows.length * 38) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} layout="vertical" margin={{ left: 0, right: 12 }}><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 10 }} tickFormatter={v => String(v).length > 17 ? `${String(v).slice(0, 16)}…` : String(v)} /><Tooltip formatter={v => money ? formatBRL(Number(v)) : Number(v)} /><Bar dataKey="value" name={money ? "Valor" : "Quantidade"} fill="var(--primary)" radius={[0, 4, 4, 0]} isAnimationActive={false} /></BarChart></ResponsiveContainer></div><ol className="space-y-2 text-sm">{rows.map((r, i) => <li key={r.name} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-b border-border pb-2"><span className="break-words">{i + 1}. {r.name}</span><strong>{money ? formatBRL(r.value) : r.value}</strong></li>)}</ol></>;
}