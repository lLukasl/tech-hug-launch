import { useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Square, Plus, Trash2, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { units } from "@/lib/units";
import { todaySP } from "@/lib/finance";
import { parseParts, partsMessage, partStatuses, partsSaveSchema, preventiveQuantity, partDateSchema, nextPartDay, type PartDraft } from "@/lib/parts";
import { listPartRequests, savePartRequests, updatePartRequest, getPartsDemand } from "@/lib/parts.functions";
import { usePartsVoice } from "@/hooks/use-parts-voice";

const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
export function PartsRequests({ userId, isGlobal, isManager, lojas }: { userId: string; isGlobal: boolean; isManager: boolean; lojas: string[] }) {
  const allowed = units.filter((u) => isGlobal || lojas.includes(u.id));
  const search = useSearch({ from: "/admin" });
  const navigate = useNavigate({ from: "/admin" });
  const filterLoja = search.partsLoja && allowed.some((u) => u.id === search.partsLoja) ? search.partsLoja : allowed.length === 1 ? allowed[0].id : "";
  const days: 30 | 60 | 90 = search.partsDays === "60" ? 60 : search.partsDays === "90" ? 90 : 30;
  const status = search.partsStatus && search.partsStatus in partStatuses ? search.partsStatus : "";
  const page = Math.max(0, Math.min(10000, Number(search.partsPage) || 0));
  const [loja, setLoja] = useState(allowed[0]?.id ?? "");
  const [schedule, setSchedule] = useState(todaySP());
  const dateMode = search.partsDateMode === "solicitada" || search.partsDateMode === "programada" ? search.partsDateMode : "periodo";
  const filterDate = partDateSchema.safeParse(search.partsDate).success ? search.partsDate! : todaySP();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<PartDraft[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [supplier, setSupplier] = useState("");
  function organize(value: string) {
    const parsed = parseParts(value);
    if (parsed.length > 50) { toast.error("Divida a lista em até 50 itens por pedido."); setDraft([]); return; }
    setDraft(parsed);
  }
  const voice = usePartsVoice((transcript) => {
    const combined = text ? `${text}\n${transcript}` : transcript;
    setText(combined);
    organize(combined);
  });
  const list = useServerFn(listPartRequests);
  const demand = useServerFn(getPartsDemand);
  const save = useServerFn(savePartRequests);
  const update = useServerFn(updatePartRequest);
  const client = useQueryClient();
  const filters = { loja: filterLoja, status, days, page, ...(dateMode !== "periodo" ? { date: filterDate, dateType: dateMode } : {}) };
  const query = useQuery({ queryKey: ["part-requests", userId, filters], queryFn: () => list({ data: filters }) });
  const ranking = useQuery({ queryKey: ["parts-demand", userId, filterLoja, days], queryFn: () => demand({ data: filters }) });
  const refresh = () => { client.invalidateQueries({ queryKey: ["part-requests"] }); client.invalidateQueries({ queryKey: ["parts-demand"] }); setSelected([]); };
  const saving = useMutation({ mutationFn: save, onSuccess: () => { refresh(); setDraft([]); setText(""); toast.success("Peças adicionadas ao pedido."); }, onError: (e) => toast.error(e.message) });
  const updating = useMutation({ mutationFn: update, onSuccess: () => { refresh(); toast.success("Status atualizado."); }, onError: (e) => toast.error(e.message) });
  function filter(key: "partsLoja" | "partsDays" | "partsStatus" | "partsPage" | "partsDateMode" | "partsDate", value: string) {
    setSelected([]);
    navigate({ search: (prev) => ({ ...prev, [key]: value || undefined, ...(key !== "partsPage" ? { partsPage: undefined } : {}) }), replace: true });
  }
  function message() {
    const items = (query.data?.rows ?? []).filter((r) => selected.includes(r.id));
    if (!items.length) { toast.error("Selecione os itens do pedido."); return null; }
    if (new Set(items.map((i) => i.loja)).size !== 1) { toast.error("Envie um pedido por loja. Use o filtro de loja."); return null; }
    return partsMessage(units.find((u) => u.id === items[0].loja)?.shortName ?? items[0].loja, items);
  }
  function whatsapp() {
    const msg = message();
    if (!msg) return;
    const phone = supplier.replace(/\D/g, "");
    if (phone && !/^(\d{10,11}|55\d{10,11})$/.test(phone)) { toast.error("Informe o telefone com DDD ou deixe vazio para escolher o fornecedor no WhatsApp."); return; }
    window.open(phone ? `https://wa.me/${phone.startsWith("55") && phone.length > 11 ? phone : `55${phone}`}?text=${encodeURIComponent(msg)}` : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }
  if (!allowed.length) return <p className="rounded-lg border p-6">Sua conta ainda não tem loja associada. Peça à supervisão para vincular uma loja.</p>;
  return <div className="space-y-6">
    <div><h2 className="text-2xl font-bold">Pedidos de Peças</h2><p className="text-sm text-muted-foreground">Dite, revise e envie ao fornecedor. Cada pedido pertence a uma loja.</p></div>
    <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6" aria-label="Novo pedido de peças">
      <h3 className="font-semibold">Solicitar peças</h3>
      <div className="max-w-sm space-y-2"><Label htmlFor="parts-store">Loja do pedido</Label><select id="parts-store" className={selectClass} value={loja} onChange={(e) => setLoja(e.target.value)}>{allowed.map((u) => <option key={u.id} value={u.id}>{u.shortName}</option>)}</select></div>
      <div className="space-y-2"><Label htmlFor="parts-schedule">Programar pedido para</Label><div className="flex flex-wrap gap-2"><Input id="parts-schedule" type="date" min={todaySP()} value={schedule} className="max-w-xs" onChange={(e) => setSchedule(e.target.value)} /><Button variant="outline" onClick={() => setSchedule(todaySP())}>Hoje</Button><Button variant="outline" onClick={() => setSchedule(nextPartDay(todaySP()))}>Amanhã</Button></div><p className="text-xs text-muted-foreground">Pode registrar no fim do expediente e programar para o próximo dia. A data real da solicitação fica preservada.</p></div>
      <div className="space-y-2"><Label htmlFor="parts-text">Fale ou digite as peças</Label><Textarea id="parts-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={8000} placeholder="Duas telas iPhone 11, uma bateria Moto G8 e um conector A10s" /></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!voice.supported || saving.isPending} onClick={voice.listening ? voice.stop : voice.start}>{voice.listening ? <Square className="mr-2 h-4 w-4" /> : <Mic className="mr-2 h-4 w-4" />}{voice.listening ? "Parar gravação" : "Ditar peças"}</Button><Button variant="secondary" disabled={!text.trim() || voice.listening || saving.isPending} onClick={() => organize(text)}>Organizar lista para revisar</Button></div>
      <p className="text-xs text-muted-foreground">Após 2 segundos de pausa, a fala vira uma lista para revisar. Nada é salvo automaticamente. Use Chrome ou Safari com internet e microfone permitido; você sempre pode digitar.</p>
      {!voice.supported && <p className="text-sm text-muted-foreground">Este navegador não oferece reconhecimento de voz. Abra no Chrome ou Safari atualizado ou digite as peças.</p>}
      {voice.listening && <div role="status" className="text-primary"><p>Ouvindo… fale as quantidades e os modelos. Pause por 2 segundos para organizar.</p>{voice.preview && <p className="mt-1 break-words text-sm">{voice.preview}</p>}</div>}{voice.error && <p role="alert" className="text-destructive">{voice.error}</p>}
      {draft.length > 0 && <div className="space-y-3"><h4 className="font-medium">Revise os itens — {units.find((u) => u.id === loja)?.shortName}</h4>{draft.map((item, index) => <div key={index} className="grid grid-cols-[64px_minmax(0,1fr)_40px] gap-2"><Input type="number" min={1} max={999} aria-label={`Quantidade do item ${index + 1}`} value={item.quantidade} onChange={(e) => setDraft((prev) => prev.map((i, n) => n === index ? { ...i, quantidade: Number(e.target.value) } : i))} /><Input aria-label={`Peça e modelo do item ${index + 1}`} maxLength={160} value={item.descricao} onChange={(e) => setDraft((prev) => prev.map((i, n) => n === index ? { ...i, descricao: e.target.value } : i))} /><Button variant="ghost" size="icon" aria-label={`Remover item ${index + 1}`} onClick={() => setDraft((prev) => prev.filter((_, n) => n !== index))}><Trash2 className="h-4 w-4" /></Button></div>)}<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={draft.length >= 50} onClick={() => setDraft((prev) => [...prev, { quantidade: 1, descricao: "" }])}><Plus className="mr-2 h-4 w-4" />Adicionar item</Button><Button disabled={saving.isPending || voice.listening || !partsSaveSchema.safeParse({ loja, data_prevista: schedule, itens: draft }).success || schedule < todaySP()} onClick={() => saving.mutate({ data: { loja, data_prevista: schedule, itens: draft } })}>{saving.isPending ? "Salvando…" : "Salvar pedido"}</Button></div></div>}
    </section>
    <section className="space-y-4" aria-label="Histórico de pedidos">
      <h3 className="text-lg font-semibold">Histórico por loja</h3>
      <div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="parts-date-mode">Consultar histórico por</Label><select id="parts-date-mode" className={selectClass} value={dateMode} onChange={(e) => filter("partsDateMode", e.target.value)}><option value="periodo">Período de solicitações</option><option value="solicitada">Solicitadas no dia</option><option value="programada">Programadas para o dia</option></select></div>{dateMode !== "periodo" && <div><Label htmlFor="parts-history-date">Dia da consulta</Label><Input id="parts-history-date" type="date" value={filterDate} onChange={(e) => filter("partsDate", e.target.value)} /><Button variant="ghost" size="sm" onClick={() => filter("partsDate", todaySP())}>Consultar hoje</Button>{dateMode === "programada" && <Button variant="ghost" size="sm" onClick={() => filter("partsDate", nextPartDay(todaySP()))}>Consultar amanhã</Button>}</div>}</div>
      {dateMode !== "periodo" && <p className="text-sm text-muted-foreground">{dateMode === "solicitada" ? "Mostra quando as peças foram realmente solicitadas, mesmo que programadas para outro dia." : "Mostra os pedidos destinados ao dia escolhido, independentemente de quando foram solicitados."}</p>}
      <div className="grid gap-3 sm:grid-cols-3"><div><Label htmlFor="parts-filter-store">Filtrar loja</Label><select id="parts-filter-store" className={selectClass} value={filterLoja} onChange={(e) => filter("partsLoja", e.target.value)}>{allowed.length > 1 && <option value="">Todas as lojas autorizadas</option>}{allowed.map((u) => <option key={u.id} value={u.id}>{u.shortName}</option>)}</select></div><div><Label htmlFor="parts-days">{dateMode === "periodo" ? "Período" : "Período do ranking"}</Label><select id="parts-days" className={selectClass} value={days} onChange={(e) => filter("partsDays", e.target.value)}>{[30, 60, 90].map((d) => <option key={d} value={d}>Últimos {d} dias</option>)}</select></div><div><Label htmlFor="parts-status">Status dos pedidos</Label><select id="parts-status" className={selectClass} value={status} onChange={(e) => filter("partsStatus", e.target.value)}><option value="">Todos os status</option>{Object.entries(partStatuses).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></div></div>
      {query.isPending ? <p role="status">Carregando pedidos…</p> : query.isError ? <p role="alert">{query.error.message} <Button variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button></p> : <>
        <div className="space-y-2">{query.data.rows.length === 0 && <p className="rounded-lg border p-6 text-muted-foreground">Nenhum pedido neste período.</p>}{query.data.rows.map((r) => <article key={r.id} className="grid grid-cols-[24px_minmax(0,1fr)] gap-3 rounded-lg border p-4"><Checkbox aria-label={`Selecionar ${r.descricao}`} checked={selected.includes(r.id)} onCheckedChange={(v) => setSelected((prev) => v ? [...prev, r.id] : prev.filter((id) => id !== r.id))} /><div className="min-w-0 space-y-2"><p className="break-words font-semibold">{r.quantidade}x {r.descricao}</p><p className="break-words text-xs text-muted-foreground">{units.find((u) => u.id === r.loja)?.shortName} · Solicitado em {new Date(r.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {r.solicitado_por_email || "Funcionário"}</p>{r.data_prevista && <p className="text-sm font-medium text-primary">Programado para {r.data_prevista.split("-").reverse().join("/")}</p>}{isManager ? <select aria-label={`Status de ${r.descricao}`} className={`${selectClass} sm:max-w-xs`} disabled={updating.isPending} value={r.status} onChange={(e) => { const next = e.target.value as keyof typeof partStatuses; if ((next === "cancelado" || next === "utilizado") && !window.confirm(next === "cancelado" ? "Cancelar este pedido? Ele continuará no histórico." : "Toda a quantidade deste pedido já foi utilizada?")) return; updating.mutate({ data: { id: r.id, status: next } }); }}>{Object.entries(partStatuses).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select> : <p className="text-sm text-primary">{partStatuses[r.status as keyof typeof partStatuses]}</p>}</div></article>)}</div>
        <div className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={page === 0} onClick={() => filter("partsPage", String(page - 1))}>Anterior</Button><span className="text-sm">Página {page + 1} · {query.data.count} itens</span><Button variant="outline" disabled={(page + 1) * 25 >= query.data.count} onClick={() => filter("partsPage", String(page + 1))}>Próxima</Button></div>
        <div className="space-y-3 rounded-xl border bg-card p-4"><p className="text-sm">Selecione os itens desta página de uma mesma loja para montar a lista do fornecedor. Copiar ou abrir o WhatsApp não altera o status.</p><div className="max-w-sm"><Label htmlFor="parts-supplier">WhatsApp do fornecedor (opcional, com DDD)</Label><Input id="parts-supplier" type="tel" value={supplier} onChange={(e) => setSupplier(e.target.value)} maxLength={22} /></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={!selected.length} onClick={async () => { const msg = message(); if (!msg) return; try { await navigator.clipboard.writeText(msg); toast.success("Lista copiada para o fornecedor."); } catch { toast.error("Seu navegador não permitiu copiar. Use Abrir WhatsApp."); } }}><Copy className="mr-2 h-4 w-4" />Copiar lista selecionada</Button><Button disabled={!selected.length} onClick={whatsapp}><MessageCircle className="mr-2 h-4 w-4" />Abrir WhatsApp</Button></div></div>
      </>}
    </section>
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-6" aria-label="Planejamento de peças"><h3 className="text-lg font-semibold">Peças mais solicitadas por loja</h3><p className="text-sm text-muted-foreground">Top 20 nos últimos {days} dias, sem pedidos cancelados. O filtro de dia vale apenas para a lista do histórico. A referência para 14 dias usa a quantidade pedida; não é saldo de estoque nem garantia de demanda. Descrições diferentes ficam separadas.</p>{ranking.isPending ? <p>Carregando histórico…</p> : ranking.isError ? <p role="alert">{ranking.error.message}</p> : ranking.data?.length === 0 ? <p className="text-muted-foreground">O planejamento aparecerá conforme os pedidos forem registrados.</p> : <ol className="space-y-3">{ranking.data?.map((r, index) => <li key={`${r.loja}-${r.descricao}`} className="rounded-lg bg-muted p-3"><p className="break-words font-medium">{index + 1}. {r.descricao} · {units.find((u) => u.id === r.loja)?.shortName}</p><p className="text-sm">{r.solicitadas} pedidas · {r.utilizadas} utilizadas · referência: {preventiveQuantity(r.solicitadas, days)} para 14 dias</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-border"><div className="h-full bg-primary" style={{ width: `${100 * r.solicitadas / Math.max(1, ranking.data?.[0]?.solicitadas ?? 1)}%` }} /></div></li>)}</ol>}<p className="text-xs text-muted-foreground">A gerência pode marcar Recebido e depois Utilizado para distinguir compras de consumo. Para corrigir uma peça, cancele o pedido e faça outro; o histórico permanece.</p></section>
  </div>;
}