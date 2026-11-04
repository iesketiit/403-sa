import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X, ArrowLeft, Instagram } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';

// Galería pública: 403events.com/galeria (álbumes) y /galeria/<álbum>
// (fotos). Cualquiera puede ver y descargar. Los álbumes se suben y se
// publican desde King → Galería. Página aparte y liviana (sin fondos
// animados ni sonido) para que cargue rápido con muchas fotos.

const BUCKET = 'gallery';
const url = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

interface Album {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  cover_path: string | null;
  photographer_ig?: string | null;
}

interface Photo {
  id: string;
  view_path: string;
  full_path: string;
  width: number | null;
  height: number | null;
}

const slugFromPath = () => {
  const parts = window.location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  return parts[0] === 'galeria' && parts[1] ? decodeURIComponent(parts[1]) : null;
};

const Header: React.FC<{ back?: boolean }> = ({ back }) => (
  <header className="px-4 sm:px-8 pt-6 pb-6 text-center">
    {/* Volver arriba a la izquierda, en su propia fila; el logo centrado debajo. */}
    <div className="h-6 mb-4 text-left">
      {back && (
        <a href="/galeria" className="inline-flex items-center gap-1.5 text-xs text-[#d8c7a3]/70 hover:text-[#f6efe2]">
          <ArrowLeft className="w-3.5 h-3.5" /> Todas las galerías
        </a>
      )}
    </div>
    <a href="/" className="block w-fit mx-auto" aria-label="403 · Inicio">
      <img src="/logo-403.png" alt="403" className="block h-10 sm:h-14 w-auto" />
    </a>
    <p className="mt-2 text-[10px] tracking-[0.5em] text-[#722F37] uppercase">No todos entran</p>
  </header>
);

const AlbumList: React.FC = () => {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  useEffect(() => {
    supabase
      .from('gallery_albums')
      .select('id, slug, title, subtitle, cover_path')
      .eq('published', true)
      .order('sort', { ascending: true })
      .order('created_at', { ascending: false })
      .then(({ data }) => setAlbums((data as Album[]) ?? []));
  }, []);

  return (
    <>
      <Header />
      <main className="max-w-6xl mx-auto px-4 sm:px-8 pb-16">
        <h1 className="font-marcellus text-2xl sm:text-3xl text-center text-[#f6efe2] mb-8 tracking-widest">GALERÍA</h1>
        {albums === null ? (
          <p className="text-center text-sm text-[#d8c7a3]/50">Cargando…</p>
        ) : albums.length === 0 ? (
          <p className="text-center text-sm text-[#d8c7a3]/50">Pronto subiremos las fotos de la noche.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {albums.map(a => (
              <a
                key={a.id}
                href={`/galeria/${a.slug}`}
                className="group block border border-[#722F37]/50 hover:border-[#d8c7a3]/60 bg-black/50 transition"
              >
                <div className="aspect-[4/3] overflow-hidden bg-black">
                  {a.cover_path && (
                    <img
                      src={url(a.cover_path)}
                      alt={a.title}
                      loading="lazy"
                      className="w-full h-full object-cover opacity-85 group-hover:opacity-100 group-hover:scale-[1.03] transition duration-500"
                    />
                  )}
                </div>
                <div className="p-4">
                  <p className="font-marcellus text-lg text-[#f6efe2]">{a.title}</p>
                  {a.subtitle && <p className="text-xs text-[#d8c7a3]/60 mt-1">{a.subtitle}</p>}
                </div>
              </a>
            ))}
          </div>
        )}
      </main>
    </>
  );
};

const AlbumPhotos: React.FC<{ slug: string }> = ({ slug }) => {
  const [album, setAlbum] = useState<Album | null | undefined>(undefined);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const { data: a } = await supabase
        .from('gallery_albums')
        .select('*')
        .eq('slug', slug)
        .eq('published', true)
        .maybeSingle();
      setAlbum((a as Album) ?? null);
      if (!a) return;
      document.title = `${(a as Album).title} · Galería 403`;
      const all: Photo[] = [];
      for (let from = 0; ; from += 1000) {
        const { data } = await supabase
          .from('gallery_photos')
          .select('id, view_path, full_path, width, height')
          .eq('album_id', (a as Album).id)
          .eq('hidden', false)
          .order('sort', { ascending: true })
          .order('created_at', { ascending: true })
          .range(from, from + 999);
        all.push(...((data as Photo[]) ?? []));
        if (!data || data.length < 1000) break;
      }
      setPhotos(all);
    })();
  }, [slug]);

  const downloadHref = (p: Photo, i: number) =>
    `${url(p.full_path)}?download=${encodeURIComponent(`403-${slug}-${String(i + 1).padStart(3, '0')}.jpg`)}`;

  const go = useCallback(
    (d: number) => setOpen(o => (o === null ? o : (o + d + photos.length) % photos.length)),
    [photos.length]
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, go]);

  // Deslizar con el dedo en el visor.
  const [touchX, setTouchX] = useState<number | null>(null);

  if (album === undefined) {
    return (
      <>
        <Header back />
        <p className="text-center text-sm text-[#d8c7a3]/50">Cargando…</p>
      </>
    );
  }
  if (album === null) {
    return (
      <>
        <Header back />
        <p className="text-center text-sm text-[#d8c7a3]/60 px-4">Esta galería no existe o todavía no está publicada.</p>
      </>
    );
  }

  const current = open !== null ? photos[open] : null;

  return (
    <>
      <Header back />
      <main className="max-w-7xl mx-auto px-3 sm:px-6 pb-16">
        <div className="text-center mb-6">
          <h1 className="font-marcellus text-2xl sm:text-3xl text-[#f6efe2] tracking-wider">{album.title}</h1>
          {album.subtitle && <p className="text-xs text-[#d8c7a3]/60 mt-1">{album.subtitle}</p>}
          <p className="text-[11px] text-[#d8c7a3]/50 mt-3">
            {photos.length} fotos · toca una para verla en grande y descargarla · etiquétanos en tus historias
          </p>
          {album.photographer_ig && (
            <a
              href={`https://www.instagram.com/${encodeURIComponent(album.photographer_ig)}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 border border-[#d8c7a3]/40 hover:border-[#d8c7a3] hover:bg-[#722F37]/40 text-[11px] tracking-[0.15em] text-[#f6efe2] transition"
            >
              <Instagram className="w-3.5 h-3.5" />
              Ph por @{album.photographer_ig}
            </a>
          )}
        </div>

        {/* Cuadrícula en el mismo orden que el visor (izquierda a derecha). */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
          {photos.map((p, i) => (
            <button
              key={p.id}
              onClick={() => setOpen(i)}
              className="block w-full aspect-[4/5] overflow-hidden bg-black border border-[#722F37]/20 hover:border-[#d8c7a3]/50 transition"
            >
              <img
                src={url(p.view_path)}
                alt={`Foto ${i + 1}`}
                loading="lazy"
                width={p.width ?? undefined}
                height={p.height ?? undefined}
                className="w-full h-full object-cover block"
              />
            </button>
          ))}
        </div>
      </main>

      {current && open !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col"
          onTouchStart={e => setTouchX(e.touches[0].clientX)}
          onTouchEnd={e => {
            if (touchX === null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            setTouchX(null);
          }}
        >
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-xs text-[#d8c7a3]/70">
              {open + 1} / {photos.length}
            </span>
            <button onClick={() => setOpen(null)} className="p-2 text-[#f6efe2]" aria-label="Cerrar">
              <X className="w-6 h-6" />
            </button>
          </div>
          <div className="flex-1 relative flex items-center justify-center px-2 min-h-0">
            <img src={url(current.view_path)} alt={`Foto ${open + 1}`} className="max-h-full max-w-full object-contain" />
            <button
              onClick={() => go(-1)}
              className="hidden sm:flex absolute left-3 p-3 rounded-full bg-black/60 text-[#f6efe2] hover:bg-[#722F37]/60"
              aria-label="Anterior"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={() => go(1)}
              className="hidden sm:flex absolute right-3 p-3 rounded-full bg-black/60 text-[#f6efe2] hover:bg-[#722F37]/60"
              aria-label="Siguiente"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
          <div className="p-4 flex justify-center">
            <a
              href={downloadHref(current, open)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#722F37] hover:bg-[#8a3942] border border-[#d8c7a3]/40 text-[#f6efe2] text-xs tracking-[0.25em] uppercase"
            >
              <Download className="w-4 h-4" /> Descargar foto
            </a>
          </div>
        </div>
      )}
    </>
  );
};

export const GalleryView: React.FC = () => {
  const slug = slugFromPath();
  useEffect(() => {
    if (!slug) document.title = 'Galería · 403';
  }, [slug]);
  return (
    <div className="min-h-screen bg-[#050203] text-[#f6efe2]" style={{ fontFamily: 'Poppins, sans-serif' }}>
      {slug ? <AlbumPhotos slug={slug} /> : <AlbumList />}
    </div>
  );
};

export default GalleryView;
