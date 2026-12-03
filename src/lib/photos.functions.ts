import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Assina as fotos dos produtos do encarte no servidor; só assina caminhos que pertencem a produtos cadastrados. */
export const signProductPhotos = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ paths: z.array(z.string().min(1).max(500)).max(500) }).parse(d))
  .handler(async ({ data }) => {
    if (!data.paths.length) return [] as { path: string; signedUrl: string }[];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: prods } = await supabaseAdmin.from("products").select("fotos").overlaps("fotos", data.paths);
    const allowed = new Set((prods ?? []).flatMap((p) => p.fotos as string[]));
    const paths = data.paths.filter((p) => allowed.has(p));
    if (!paths.length) return [];
    const { data: signed } = await supabaseAdmin.storage.from("product-photos").createSignedUrls(paths, 60 * 60 * 24);
    return (signed ?? []).filter((s) => s.path && s.signedUrl).map((s) => ({ path: s.path as string, signedUrl: s.signedUrl as string }));
  });
