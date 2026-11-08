// scripts/generate-seo-pages.mjs
//
// Corre DESPUÉS de "vite build". Genera archivos HTML reales (no
// depende de JavaScript) para /nosotros, /blog y cada artículo del blog,
// cada uno con su propio <title>, meta description, Open Graph, canonical
// y JSON-LD ya puestos desde el primer byte de respuesta.
//
// Por qué hace falta: como el sitio es una SPA, el <title>/canonical/OG
// reales se ponían solo con JavaScript (después de cargar React). Eso
// funciona para usuarios reales y para Google cuando SÍ renderiza la
// página — pero muchos rastreadores (o el primer paso de indexación de
// Google) leen el HTML crudo antes de ejecutar nada, y ahí siempre veían
// el título genérico "403 | Forbidden Event" y el canonical apuntando a
// la home — lo cual puede hacer que Google trate esas páginas como
// duplicados de la home en vez de indexarlas aparte.
//
// La solución: generar, en build time, una copia del HTML final por cada
// ruta fija, con los metadatos ya correctos "horneados" adentro. El
// bundle de JS/CSS es el mismo (rutas absolutas /assets/...), así que la
// app sigue funcionando exactamente igual una vez que carga — esto solo
// arregla lo que ve un crawler ANTES de que corra JavaScript.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = join(__dirname, '..', 'dist');
const SITE = 'https://www.403events.com';

const template = readFileSync(join(DIST, 'index.html'), 'utf-8');

// Mismos posts que src/data/blogPosts.ts — se duplican aquí porque este
// script corre con Node en build time, fuera del bundle de React, y es
// más simple/confiable tener la lista de metadatos aquí que parsear el
// .tsx. Si agregas un post nuevo, agrégalo también aquí.
const blogPosts = [
  { slug: 'por-que-403', title: '¿Por qué "403"?', excerpt: 'El nombre no es casualidad — viene de un código que todos hemos visto alguna vez.', image: '/blog/boletos-sello-403.webp' , date: '2026-01-15' },
  { slug: 'examen-de-confianza', title: 'El "Examen de Confianza"', excerpt: 'Cada solicitud pasa por algo más que un formulario — pasa por un sello.', image: '/blog/sello-confianza-medellin.webp' , date: '2026-01-18' },
  { slug: 'no-todos-contestan', title: '¿Vas a contestar?', excerpt: 'La invitación llega. Lo que hagas después, ya depende de ti.', image: '/blog/telefono-no-todos-entran.webp' , date: '2026-01-22' },
  { slug: 'lo-mejor-esta-por-venir', title: 'Lo mejor está por venir', excerpt: 'Cada edición de 403 es solo el capítulo más reciente, no el final.', image: '/blog/lo-mejor-esta-por-venir.webp' , date: '2026-01-25' },
  { slug: 'toc-toc', title: 'Toc, toc.', excerpt: 'La puerta 403 no tiene timbre. Solo se toca.', image: '/blog/puerta-toc-toc.webp' , date: '2026-01-28' },
  { slug: 'tu-decides-si-mereces-intentarlo', title: 'Tú decides si mereces intentarlo', excerpt: 'La primera decisión siempre es tuya, antes que la de nadie más.', image: '/blog/grupo-tu-decides.webp' , date: '2026-02-02' },
  { slug: 'brindis-antes-del-veredicto', title: 'El brindis antes del veredicto', excerpt: 'Hay un momento, justo antes de saber si entras, que se siente distinto a cualquier otra fiesta.', image: '/blog/copa-champagne-noche.webp' , date: '2026-02-05' },
  { slug: 'la-estampilla-403', title: 'La estampilla que viaja entre ciudades', excerpt: 'Cada ciudad deja su propia marca en el pasaporte de 403.', image: '/blog/estampilla-sello-medellin.webp' , date: '2026-02-09' },
  { slug: 'sobres-lacrados', title: 'Por qué todo en 403 parece un sobre lacrado', excerpt: 'La estética del lacre no es decoración — es la metáfora central de la marca.', image: '/blog/sobres-lacre-403.webp' , date: '2026-02-12' },
  { slug: 'quienes-son-los-velados', title: '¿Quiénes son los velados?', excerpt: 'En la iconografía de 403, nadie muestra el rostro hasta que pertenece.', image: '/blog/velos-corte-ibarra-1.webp' , date: '2026-02-15' },
  { slug: 'se-el-primero-en-enterarte', title: '"Sé el primero en enterarte"', excerpt: 'La corona y la máscara: quién manda, y quién todavía no ha sido visto.', image: '/blog/mascara-corona-primero.webp' , date: '2026-02-18' },
  { slug: 'la-corte-completa', title: 'La Corte, reunida', excerpt: 'Nunca es una sola persona. Siempre es un círculo.', image: '/blog/velos-corte-ibarra-2.webp' , date: '2026-02-22' },
  { slug: 'cada-detalle-fue-decidido', title: 'Cada detalle fue decidido', excerpt: 'Nada en 403 es al azar — ni el color de una cortina.', image: '/blog/cortina-detalle-decidido.webp' , date: '2026-02-25' },
  { slug: 'la-ceremonia-esta-por-empezar', title: 'La ceremonia está por empezar', excerpt: 'Le llamamos "ceremonia" a propósito, no "fiesta".', image: '/blog/copas-ceremonia-empezar.webp' , date: '2026-03-01' },
  { slug: 'el-rey-llegara-pronto', title: 'El Rey llegará pronto', excerpt: 'El trono siempre se muestra vacío antes del evento — a propósito.', image: '/blog/trono-rey-llegara.webp' , date: '2026-03-05' },
  { slug: 'mascara-y-corona', title: 'La máscara y la corona, juntas otra vez', excerpt: 'Los dos símbolos centrales de 403, en una sola imagen.', image: '/blog/mascara-corona-sella.webp' , date: '2026-03-08' },
  { slug: 'el-veredicto-empieza-con-un-contacto', title: 'El veredicto empieza con un contacto', excerpt: 'Detrás de cada aprobación hay personas reales, no un algoritmo.', image: '/blog/brindis-pareja.webp' , date: '2026-03-11' },
  // Artículos nuevos orientados a búsquedas reales (además de la narrativa de marca).
  { slug: 'halloween-en-medellin-2026', title: 'Halloween en Medellín 2026: una experiencia diferente', excerpt: '¿Buscas planes de Halloween en Medellín 2026? 403 es una experiencia de acceso curado, distinta a una fiesta tradicional.', image: '/blog/copa-champagne-noche.webp' , date: '2026-03-15' },
  { slug: 'fiestas-halloween-ibarra-2026', title: 'Fiestas de Halloween en Ibarra 2026', excerpt: 'Todo lo que debes saber sobre 403 en Ibarra — cómo solicitar acceso a la fiesta de Halloween 2026 más exclusiva de la ciudad.', image: '/blog/velos-corte-ibarra-1.webp' , date: '2026-03-18' },
  { slug: 'fiestas-halloween-tulcan-2026', title: 'Fiestas de Halloween en Tulcán 2026', excerpt: '403 llega a Tulcán con su edición de Halloween 2026 — un evento de acceso curado, no una fiesta más.', image: '/blog/lo-mejor-esta-por-venir.webp' , date: '2026-03-20' },
  { slug: 'que-es-403-events-como-solicitar-acceso', title: 'Qué es 403 Events y cómo solicitar acceso', excerpt: 'Guía rápida: qué es 403, por qué no se compra la entrada, y los pasos exactos para solicitar tu acceso.', image: '/blog/boletos-sello-403.webp' , date: '2026-03-22' },
  { slug: 'reggaeton-electronica-funk-brasileno-sonido-403', title: 'Reguetón, electrónica y funk brasileño: el sonido de 403', excerpt: 'Cómo se arma el line-up de 403 en cada ciudad — el mismo espíritu, un mix musical distinto según el lugar.', image: '/blog/copas-ceremonia-empezar.webp' , date: '2026-03-25' },
];

function renderPage(html, { title, description, url, image }) {
  let out = html;

  out = out.replace(/<title>.*?<\/title>/s, `<title>${title}</title>`);
  out = out.replace(
    /<meta name="description" content=".*?"\s*\/?>/s,
    `<meta name="description" content="${description}" />`
  );
  out = out.replace(/<meta property="og:title" content=".*?"\s*\/?>/s, `<meta property="og:title" content="${title}" />`);
  out = out.replace(
    /<meta property="og:description" content=".*?"\s*\/?>/s,
    `<meta property="og:description" content="${description}" />`
  );
  out = out.replace(/<meta property="og:url" content=".*?"\s*\/?>/s, `<meta property="og:url" content="${url}" />`);
  out = out.replace(/<meta property="og:image" content=".*?"\s*\/?>/s, `<meta property="og:image" content="${image}" />`);
  out = out.replace(/<meta name="twitter:title" content=".*?"\s*\/?>/s, `<meta name="twitter:title" content="${title}" />`);
  out = out.replace(
    /<meta name="twitter:description" content=".*?"\s*\/?>/s,
    `<meta name="twitter:description" content="${description}" />`
  );
  out = out.replace(/<meta name="twitter:image" content=".*?"\s*\/?>/s, `<meta name="twitter:image" content="${image}" />`);

  // canonical: el index.html base no trae <link rel="canonical"> propio
  // (se agrega vía JS) — lo insertamos aquí, en el <head>, con la URL
  // real de esta página específica.
  if (out.includes('<link rel="canonical"')) {
    out = out.replace(/<link rel="canonical" href=".*?"\s*\/?>/s, `<link rel="canonical" href="${url}" />`);
  } else {
    out = out.replace('</head>', `  <link rel="canonical" href="${url}" />\n  </head>`);
  }

  return out;
}

function writePage(routePath, html) {
  const dir = join(DIST, routePath);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
  console.log(`✅ ${routePath}/index.html`);
}

// --- /nosotros ---------------------------------------------------------
writePage(
  'nosotros',
  renderPage(template, {
    title: 'Conócenos — 403 | Forbidden Event',
    description:
      '¿Qué es 403? Una experiencia privada y exclusiva presente en varias ciudades del mundo. Descubre las ciudades activas y cómo funciona la Corte.',
    url: `${SITE}/nosotros`,
    image: `${SITE}/og-image.jpg`,
  })
);

// --- /blog (listado) -----------------------------------------------------
writePage(
  'blog',
  renderPage(template, {
    title: 'Blog — Datos curiosos de 403',
    description:
      'La historia y los símbolos detrás de la marca 403: por qué el nombre, qué es la Corte, y más.',
    url: `${SITE}/blog`,
    image: `${SITE}/og-image.jpg`,
  })
);

// --- /blog/:slug (cada artículo) ------------------------------------------
for (const post of blogPosts) {
  const url = `${SITE}/blog/${post.slug}`;
  const image = `${SITE}${post.image}`;
  let html = renderPage(template, {
    title: `${post.title} — Blog 403`,
    description: post.excerpt,
    url,
    image,
  });

  // JSON-LD horneado directo en el HTML (no depende de JS) — BlogPosting
  // para el artículo en sí, y Breadcrumb para que Google entienda dónde
  // vive dentro del sitio (Inicio > Blog > Título).
  const jsonLd = `
  <script type="application/ld+json">
  ${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    image: [image],
    datePublished: post.date,
    author: { '@type': 'Organization', name: '403 Events' },
  })}
  </script>
  <script type="application/ld+json">
  ${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
      { '@type': 'ListItem', position: 3, name: post.title, item: url },
    ],
  })}
  </script>
  </head>`;
  html = html.replace('</head>', jsonLd);

  writePage(`blog/${post.slug}`, html);
}

console.log(`\n✅ ${blogPosts.length + 2} páginas estáticas generadas con metadatos propios.`);
