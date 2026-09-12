// Edge Function: sitemap
//
// Genera sitemap.xml en vivo, leyendo la tabla `events` — así siempre
// refleja las ciudades que de verdad están habilitadas ("open"), sin
// tener que editar un archivo a mano cada vez que se agrega una ciudad
// nueva desde King.
//
// Se sirve en https://www.403events.com/sitemap.xml mediante un rewrite en
// vercel.json que apunta directo a la URL de esta función.

import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

// Mismos slugs que src/data/blogPosts.ts — se duplican aquí porque esta
// función corre en Deno (Supabase), separado del bundle de React, y no
// puede importar ese archivo TypeScript directamente. Si agregas un post
// nuevo al blog, agrega su slug aquí también para que salga en el sitemap.
const BLOG_POSTS = [
  { slug: "por-que-403", date: "2026-01-15" },
  { slug: "examen-de-confianza", date: "2026-01-18" },
  { slug: "no-todos-contestan", date: "2026-01-22" },
  { slug: "lo-mejor-esta-por-venir", date: "2026-01-25" },
  { slug: "toc-toc", date: "2026-01-28" },
  { slug: "tu-decides-si-mereces-intentarlo", date: "2026-02-02" },
  { slug: "brindis-antes-del-veredicto", date: "2026-02-05" },
  { slug: "la-estampilla-403", date: "2026-02-09" },
  { slug: "sobres-lacrados", date: "2026-02-12" },
  { slug: "quienes-son-los-velados", date: "2026-02-15" },
  { slug: "se-el-primero-en-enterarte", date: "2026-02-18" },
  { slug: "la-corte-completa", date: "2026-02-22" },
  { slug: "cada-detalle-fue-decidido", date: "2026-02-25" },
  { slug: "la-ceremonia-esta-por-empezar", date: "2026-03-01" },
  { slug: "el-rey-llegara-pronto", date: "2026-03-05" },
  { slug: "mascara-y-corona", date: "2026-03-08" },
  { slug: "el-veredicto-empieza-con-un-contacto", date: "2026-03-11" },
  { slug: "halloween-en-medellin-2026", date: "2026-03-15" },
  { slug: "fiestas-halloween-ibarra-2026", date: "2026-03-18" },
  { slug: "fiestas-halloween-tulcan-2026", date: "2026-03-20" },
  { slug: "que-es-403-events-como-solicitar-acceso", date: "2026-03-22" },
  { slug: "reggaeton-electronica-funk-brasileno-sonido-403", date: "2026-03-25" },
];

Deno.serve(async () => {
  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    const { data: events } = await supabase
      .from("events")
      .select("slug, created_at")
      .eq("status", "open")
      .order("created_at", { ascending: true });

    const urls = [
      { loc: "https://www.403events.com/", priority: "1.0" },
      { loc: "https://www.403events.com/nosotros", priority: "0.8" },
      { loc: "https://www.403events.com/blog", priority: "0.7" },
      ...(events ?? []).map((e: { slug: string; created_at: string }) => ({
        loc: `https://www.403events.com/${e.slug}`,
        priority: "0.9",
        lastmod: e.created_at ? new Date(e.created_at).toISOString().split("T")[0] : undefined,
      })),
      ...BLOG_POSTS.map(post => ({
        loc: `https://www.403events.com/blog/${post.slug}`,
        priority: "0.6",
        lastmod: post.date,
      })),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    u => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>`;

    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    console.error("❌ Error generando sitemap:", err);
    // Aunque falle, devolvemos al menos la home para no romper el SEO por completo.
    const fallback = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://www.403events.com/</loc><priority>1.0</priority></url>
</urlset>`;
    return new Response(fallback, {
      status: 200,
      headers: { "Content-Type": "application/xml; charset=utf-8" },
    });
  }
});
