import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Loader2, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toaster } from "@/components/ui/sonner";
import { downloadFile, elementToPdf, sharePdf } from "@/lib/os-pdf";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatBRL } from "@/lib/products";
import { unitById } from "@/lib/service-orders";
import { FORMAS, saleItemTotal, saleItemsTotal, type Pagamento, type SaleItem } from "@/lib/finance";

export const Route = createFileRoute("/comprovante/$id")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Comprovante de Compra — Clínica Cell" },
      { name: "description", content: "Comprovante de compra simples da Clínica Cell." },
      { property: "og:title", content: "Comprovante de Compra — Clínica Cell" },
      { property: "og:description", content: "Comprovante de compra simples da Clínica Cell." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Receipt,
});

function Receipt() {
  const { id } = Route.useParams();
  const docRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [cli, setCli] = useState({ nome: "", telefone: "", doc: "", data: "", cnpj: "" });
  const [loaded, setLoaded] = useState(false);
  const { data: s, isLoading } = useQuery({
    queryKey: ["receipt", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("sales").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (s && !loaded) {
      setCli({ nome: s.cliente_nome ?? "", telefone: s.cliente_telefone ?? "", doc: "", data: toLocalInput(s.created_at), cnpj: unitById(s.loja)?.cnpj ?? "" });
      setLoaded(true);
    }
  }, [s, loaded]);

  if (isLoading) return <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin text-primary" />;
  if (!s)
    return (
      <div className="mx-auto mt-20 max-w-sm text-center">
        <p>Comprovante não encontrado ou acesso restrito à equipe.</p>
        <Link to="/admin" className="mt-4 inline-block text-primary underline">Entrar no admin</Link>
      </div>
    );

  const unit = unitById(s.loja);
  const raw = (s.itens as SaleItem[]) ?? [];
  const itens: SaleItem[] = raw.length ? raw : [{ tipo: "avulsa", descricao: s.descricao, quantidade: 1, preco_unitario: Number(s.total) }];
  const pags = (s.pagamentos as Pagamento[]) ?? [];
  const subtotal = saleItemsTotal(itens);
  const desconto = Math.max(0, Math.round((subtotal - Number(s.total)) * 100) / 100);

  const msg = [
    `Olá, ${cli.nome || "cliente"}! Tudo bem?`,
    `Segue o comprovante da sua compra #${s.numero} na Clínica Cell${unit ? ` — ${unit.name}` : ""}.`,
    `Total: ${formatBRL(Number(s.total))}`,
    unit ? `Qualquer dúvida, fale com a gente: ${unit.phone}` : "",
  ].filter(Boolean).join("\n");

  const gerar = async (modo: "share" | "download") => {
    if (!docRef.current) return;
    if (modo === "share" && cli.telefone.replace(/\D/g, "").length < 10) return toast.error("Preencha um telefone válido do cliente para enviar no WhatsApp.");
    setBusy(true);
    try {
      const file = await elementToPdf(docRef.current, `Comprovante-${s.numero}.pdf`);
      if (modo === "download") return downloadFile(file);
      const r = await sharePdf(file, msg, cli.telefone);
      if (r === "downloaded") toast.success("PDF baixado e conversa aberta. Anexe o arquivo na conversa.", { duration: 10000 });
    } catch (e) {
      toast.error("Não foi possível gerar o PDF: " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const set = (k: keyof typeof cli, v: string) => setCli((p) => ({ ...p, [k]: v }));

  return (
    <div className="mx-auto max-w-3xl p-4 text-sm text-foreground sm:p-6 print:p-0">
      <Toaster />
      <div className="mb-4 space-y-4 rounded-lg border border-border p-4 print:hidden">
        <h2 className="font-semibold">Dados do cliente (opcionais)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1"><Label htmlFor="c-nome">Nome</Label><Input id="c-nome" value={cli.nome} onChange={(e) => set("nome", e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="c-tel">Telefone</Label><Input id="c-tel" inputMode="tel" value={cli.telefone} onChange={(e) => set("telefone", e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="c-doc">CPF ou CNPJ</Label><Input id="c-doc" inputMode="numeric" value={cli.doc} onChange={(e) => set("doc", maskDoc(e.target.value))} /></div>
          <div className="space-y-1"><Label htmlFor="c-data">Data da venda</Label><Input id="c-data" type="datetime-local" value={cli.data} onChange={(e) => set("data", e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="c-cnpj">CNPJ da loja</Label><Input id="c-cnpj" inputMode="numeric" placeholder="00.000.000/0000-00" value={cli.cnpj} onChange={(e) => set("cnpj", maskDoc(e.target.value))} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} className="bg-cta text-cta-foreground hover:bg-cta/90" onClick={() => gerar("share")}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />} Enviar PDF no WhatsApp
          </Button>
          <Button disabled={busy} variant="outline" onClick={() => gerar("download")}><Download className="mr-2 h-4 w-4" /> Baixar PDF</Button>
          <Button variant="outline" onClick={() => window.print()}><Printer className="mr-2 h-4 w-4" /> Imprimir</Button>
        </div>
      </div>
      <div ref={docRef} className="bg-background p-4">
      <header className="flex items-center gap-4 border-b border-border pb-4">
        <img src="/clinica-cell-logo.jpeg" alt="Clínica Cell" className="h-16 w-16" />
        <div className="flex-1">
          <h1 className="text-xl font-bold">Clínica Cell</h1>
          <p className="text-muted-foreground">{unit?.razaoSocial ? `${unit.razaoSocial} · ` : ""}{unit?.name} · {unit?.phone}</p>
          {cli.cnpj && <p className="text-muted-foreground">CNPJ: {cli.cnpj}</p>}
        </div>
        <div className="text-right">
          <p className="text-lg font-bold">Comprovante #{s.numero}</p>
          <p>{new Date(cli.data || s.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-2 border-b border-border py-4">
        <div><span className="text-muted-foreground">Cliente: </span><span className="font-medium">{cli.nome || "—"}</span></div>
        {cli.telefone && <div><span className="text-muted-foreground">Telefone: </span><span className="font-medium">{cli.telefone}</span></div>}
        {cli.doc && <div><span className="text-muted-foreground">CPF/CNPJ: </span><span className="font-medium">{cli.doc}</span></div>}
      </section>

      <section className="py-4">
        <h2 className="mb-2 font-semibold">Itens</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="py-1">Qtd</th><th>Descrição</th><th className="text-right">Unitário</th><th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((i, k) => (
              <tr key={k} className="border-b border-border">
                <td className="py-1">{i.quantidade}</td><td>{i.descricao}</td>
                <td className="text-right">{formatBRL(i.preco_unitario)}</td>
                <td className="text-right">{formatBRL(saleItemTotal(i))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {desconto > 0 && <>
              <tr><td colSpan={3} className="pt-2 text-right">Subtotal</td><td className="text-right">{formatBRL(subtotal)}</td></tr>
              <tr><td colSpan={3} className="text-right">Desconto</td><td className="text-right">− {formatBRL(desconto)}</td></tr>
            </>}
            <tr><td colSpan={3} className="py-2 text-right font-semibold">Total</td><td className="text-right font-bold">{formatBRL(Number(s.total))}</td></tr>
          </tfoot>
        </table>
      </section>

      <section className="border-t border-border py-4">
        <h2 className="mb-1 font-semibold">Pagamento</h2>
        {pags.map((p, k) => (
          <p key={k}>{FORMAS.find((f) => f.value === p.forma)?.label}: {formatBRL(p.valor)}</p>
        ))}
      </section>

      <p className="border-t border-border pt-4 text-xs text-muted-foreground">
        Comprovante simples de compra, sem valor fiscal. Obrigado pela preferência!
      </p>
      </div>
    </div>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Máscara padrão: CPF 000.000.000-00 ou CNPJ 00.000.000/0000-00. */
function maskDoc(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11)
    return d.replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
}
