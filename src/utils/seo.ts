import { EventConfig } from '../types';
import { blogPosts } from '../data/blogPosts';

// Mapa de país -> código ISO de 2 letras (para addressCountry en Schema.org)
const COUNTRY_ISO: Record<string, string> = {
  Ecuador: 'EC', Colombia: 'CO', México: 'MX', Argentina: 'AR', Chile: 'CL',
  Perú: 'PE', Panamá: 'PA', Uruguay: 'UY', Brasil: 'BR', 'Costa Rica': 'CR',
  'República Dominicana': 'DO', Bolivia: 'BO', Paraguay: 'PY', Venezuela: 'VE',
  Guatemala: 'GT', Honduras: 'HN', 'El Salvador': 'SV', Nicaragua: 'NI',
  Cuba: 'CU', 'Puerto Rico': 'PR', 'Estados Unidos': 'US', Canadá: 'CA',
  España: 'ES', Francia: 'FR', Alemania: 'DE', Italia: 'IT', Portugal: 'PT',
  'Países Bajos': 'NL', Bélgica: 'BE', Irlanda: 'IE', Austria: 'AT', Grecia: 'GR',
  'Reino Unido': 'GB', Suiza: 'CH', Suecia: 'SE', Noruega: 'NO', Dinamarca: 'DK',
  Polonia: 'PL', 'República Checa': 'CZ', Rumania: 'RO', Rusia: 'RU', Turquía: 'TR',
  Ucrania: 'UA', Japón: 'JP', China: 'CN', 'Corea del Sur': 'KR', India: 'IN',
  Indonesia: 'ID', Tailandia: 'TH', Vietnam: 'VN', Filipinas: 'PH', Malasia: 'MY',
  Singapur: 'SG', 'Emiratos Árabes Unidos': 'AE', 'Arabia Saudita': 'SA', Israel: 'IL',
  Taiwán: 'TW', 'Hong Kong': 'HK', Pakistán: 'PK', Australia: 'AU', 'Nueva Zelanda': 'NZ',
  Sudáfrica: 'ZA', Egipto: 'EG', Nigeria: 'NG', Marruecos: 'MA', Kenia: 'KE',
};

function setMeta(nameOrProp: string, content: string, isProperty = false) {
  const attr = isProperty ? 'property' : 'name';
  let tag = document.querySelector(`meta[${attr}="${nameOrProp}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, nameOrProp);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function setLink(rel: string, href: string) {
  let tag = document.querySelector(`link[rel="${rel}"]`);
  if (!tag) {
    tag = document.createElement('link');
    tag.setAttribute('rel', rel);
    document.head.appendChild(tag);
  }
  tag.setAttribute('href', href);
}

function setJsonLd(id: string, data: object | null) {
  let tag = document.getElementById(id) as HTMLScriptElement | null;
  if (!data) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement('script');
    tag.type = 'application/ld+json';
    tag.id = id;
    document.head.appendChild(tag);
  }
  tag.textContent = JSON.stringify(data);
}

// Se llama al cargar la página de una ciudad — actualiza title, descripción,
// Open Graph, y agrega un Schema.org Event específico de esa ciudad.
export function applyCitySeo(config: EventConfig) {
  const title = `403 ${config.city} | Forbidden Event`;
  const description = `403 ${config.city} — Experiencia privada y exclusiva. Acceso denegado, hasta que te lo ganes. Solicita tu acceso en 403events.com/${config.slug}.`;

  document.title = title;
  setMeta('description', description);
  setMeta('og:title', title, true);
  setMeta('og:description', description, true);
  setMeta('og:url', `https://www.403events.com/${config.slug}`, true);
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setLink('canonical', `https://www.403events.com/${config.slug}`);

  setJsonLd('event-jsonld', {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: `403 ${config.city}`,
    description: `Experiencia privada y exclusiva en ${config.city}. No se compra la entrada — se solicita acceso y un equipo decide quién entra.`,
    startDate: config.targetDate,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      '@type': 'Place',
      name: config.locationRevealed && config.secretVenueName ? config.secretVenueName : `Ubicación secreta en ${config.city}`,
      address: {
        '@type': 'PostalAddress',
        addressLocality: config.city,
        addressCountry: COUNTRY_ISO[config.country] ?? undefined,
      },
    },
    image: ['https://www.403events.com/event-banner.jpg'],
    organizer: {
      '@type': 'Organization',
      name: '403 Events',
      url: 'https://www.403events.com',
      sameAs: ['https://instagram.com/events.403'],
    },
    offers: config.ticketTiers.map(t => ({
      '@type': 'Offer',
      name: t.name,
      price: t.price,
      priceCurrency: config.currency,
      url: `https://www.403events.com/${config.slug}`,
      availability: 'https://schema.org/LimitedAvailability',
    })),
  });
}

// Se llama en el selector de ciudades ("/") — vuelve a los valores
// genéricos y quita el Event de la ciudad anterior (si había alguno).
export function applyHomeSeo() {
  const title = '403 | Forbidden Event';
  const description = '403 — Experiencia privada y exclusiva presente en varias ciudades del mundo. Acceso denegado, hasta que te lo ganes.';

  document.title = title;
  setMeta('description', description);
  setMeta('og:title', title, true);
  setMeta('og:description', description, true);
  setMeta('og:url', 'https://www.403events.com', true);
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setLink('canonical', 'https://www.403events.com/');

  setJsonLd('event-jsonld', null);
  setJsonLd('breadcrumb-jsonld', null);
}

// "/nosotros" — página informativa siempre disponible.
export function applyAboutSeo() {
  const title = 'Conócenos — 403 | Forbidden Event';
  const description = '¿Qué es 403? Una experiencia privada y exclusiva presente en varias ciudades del mundo. Descubre las ciudades activas y cómo funciona la Corte.';

  document.title = title;
  setMeta('description', description);
  setMeta('og:title', title, true);
  setMeta('og:description', description, true);
  setMeta('og:url', 'https://www.403events.com/nosotros', true);
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setLink('canonical', 'https://www.403events.com/nosotros');
  setJsonLd('event-jsonld', null);
  setJsonLd('breadcrumb-jsonld', null);
}

// "/blog" — listado de artículos.
export function applyBlogListSeo() {
  const title = 'Blog — Datos curiosos de 403';
  const description = 'La historia y los símbolos detrás de la marca 403: por qué el nombre, qué es la Corte, y más.';

  document.title = title;
  setMeta('description', description);
  setMeta('og:title', title, true);
  setMeta('og:description', description, true);
  setMeta('og:url', 'https://www.403events.com/blog', true);
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setLink('canonical', 'https://www.403events.com/blog');
  setJsonLd('event-jsonld', null);
  setJsonLd('breadcrumb-jsonld', null);
}

// "/blog/:slug" — un artículo puntual.
export function applyBlogPostSeo(slug: string) {
  const post = blogPosts.find(p => p.slug === slug);
  const title = post ? `${post.title} — Blog 403` : 'Blog — 403';
  const description = post ? post.excerpt : 'Datos curiosos sobre la marca 403.';
  const image = post ? `https://www.403events.com${post.image}` : 'https://www.403events.com/og-image.jpg';

  document.title = title;
  setMeta('description', description);
  setMeta('og:title', title, true);
  setMeta('og:description', description, true);
  setMeta('og:url', `https://www.403events.com/blog/${slug}`, true);
  setMeta('og:image', image, true);
  setMeta('twitter:title', title);
  setMeta('twitter:description', description);
  setLink('canonical', `https://www.403events.com/blog/${slug}`);

  setJsonLd(
    'event-jsonld',
    post
      ? {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.excerpt,
          image: [image],
          datePublished: post.date,
          author: { '@type': 'Organization', name: '403 Events' },
        }
      : null
  );

  // Breadcrumb — le da a Google una pista extra de "dónde vive" este
  // artículo dentro del sitio (Inicio > Blog > Título del artículo).
  setJsonLd(
    'breadcrumb-jsonld',
    post
      ? {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Inicio', item: 'https://www.403events.com/' },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://www.403events.com/blog' },
            { '@type': 'ListItem', position: 3, name: post.title, item: `https://www.403events.com/blog/${slug}` },
          ],
        }
      : null
  );
}
