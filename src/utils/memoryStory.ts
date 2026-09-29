// Recuerdo digital de la noche: "Estuviste dentro." — 1080×1920 (historia)
// y 1080×1350 (post). Solo para quien entró al evento. Sin QR ni códigos.
// Usa la máscara oficial tal cual (sin alterarla) y los colores de marca.

export type MemoryFormat = 'story' | 'post';

export interface MemoryData {
  fullName: string;
  characterName?: string;
  city: string;
  dateIso: string;
}

const INK = '#070405';
const GOLD = '#d4af37';
const GOLD_SOFT = '#e8cf8f';
const CREAM = '#fcf8f0';

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

function spacedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const chars = [...text];
  const total = chars.reduce((w, c) => w + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + spacing;
  }
  ctx.textAlign = prev;
}

// Achica la fuente hasta que el texto quepa en maxWidth.
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: string, family: string, size: number, maxWidth: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > 20 && ctx.measureText(text).width > maxWidth) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

const formatDate = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric' });
  const month = d.toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil', month: 'long' }).toUpperCase();
  const year = d.toLocaleDateString('es-EC', { timeZone: 'America/Guayaquil', year: 'numeric' });
  return `${day} DE ${month} · ${year}`;
};

export async function renderMemory(data: MemoryData, format: MemoryFormat): Promise<Blob | null> {
  try {
    await Promise.all([
      document.fonts.load('400 120px "Marcellus"'),
      document.fonts.load('600 40px "Poppins"'),
      document.fonts.load('400 40px "Poppins"'),
      document.fonts.load('italic 400 40px "Poppins"'),
    ]);
  } catch {
    // Si no cargan, se usa la fuente de respaldo.
  }

  const W = 1080;
  const H = format === 'story' ? 1920 : 1350;
  const isStory = format === 'story';

  const mask = await loadImage('/mascara-403.webp');

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Fondo tinta + resplandor vinotinto.
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  const glowY = isStory ? 700 : 470;
  const glow = ctx.createRadialGradient(W / 2, glowY, 40, W / 2, glowY, isStory ? 860 : 640);
  glow.addColorStop(0, 'rgba(114,47,55,0.6)');
  glow.addColorStop(0.55, 'rgba(114,47,55,0.15)');
  glow.addColorStop(1, 'rgba(7,4,5,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const vignette = ctx.createLinearGradient(0, H * 0.5, 0, H);
  vignette.addColorStop(0, 'rgba(7,4,5,0)');
  vignette.addColorStop(1, 'rgba(7,4,5,0.92)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Marco dorado con esquinas.
  const m = 56;
  ctx.strokeStyle = 'rgba(212,175,55,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  const c = 54;
  for (const [x, y, dx, dy] of [
    [m, m, 1, 1],
    [W - m, m, -1, 1],
    [m, H - m, 1, -1],
    [W - m, H - m, -1, -1],
  ] as [number, number, number, number][]) {
    ctx.beginPath();
    ctx.moveTo(x, y + dy * c);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * c, y);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Encabezado
  ctx.fillStyle = GOLD_SOFT;
  ctx.font = '600 28px "Poppins", sans-serif';
  spacedText(ctx, 'CÓDIGO 403', W / 2, isStory ? 180 : 150, 14);

  // Máscara oficial, sin alterar.
  const maskW = isStory ? 470 : 270;
  const maskH = maskW * (mask.height / mask.width);
  const maskY = isStory ? 250 : 180;
  ctx.save();
  ctx.shadowColor = 'rgba(212,175,55,0.35)';
  ctx.shadowBlur = 70;
  ctx.drawImage(mask, (W - maskW) / 2, maskY, maskW, maskH);
  ctx.restore();

  // "ESTUVISTE / DENTRO."
  const big = isStory ? 112 : 84;
  const t1 = maskY + maskH + (isStory ? 150 : 100);
  ctx.fillStyle = CREAM;
  ctx.font = `400 ${big}px "Marcellus", serif`;
  spacedText(ctx, 'ESTUVISTE', W / 2, t1, 10);
  ctx.fillStyle = GOLD;
  spacedText(ctx, 'DENTRO.', W / 2, t1 + big + 16, 10);

  // Nombre
  const nameY = t1 + big + 16 + (isStory ? 120 : 84);
  ctx.fillStyle = CREAM;
  const name = data.fullName.trim().toUpperCase() || 'INVITADO 403';
  fitFont(ctx, name, '600', '"Poppins", sans-serif', isStory ? 46 : 40, W - 2 * m - 120);
  spacedText(ctx, name, W / 2, nameY, 6);

  // Personaje
  let y = nameY;
  if (data.characterName) {
    y += isStory ? 62 : 54;
    ctx.fillStyle = GOLD_SOFT;
    fitFont(ctx, `como ${data.characterName}`, 'italic 400', '"Poppins", sans-serif', isStory ? 36 : 32, W - 2 * m - 120);
    ctx.fillText(`como ${data.characterName}`, W / 2, y);
  }

  // Separador
  y += isStory ? 60 : 48;
  ctx.strokeStyle = 'rgba(212,175,55,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 90, y);
  ctx.lineTo(W / 2 + 90, y);
  ctx.stroke();

  // Ciudad y fecha
  y += isStory ? 70 : 58;
  ctx.fillStyle = GOLD_SOFT;
  ctx.font = `600 ${isStory ? 32 : 28}px "Poppins", sans-serif`;
  spacedText(ctx, data.city.toUpperCase(), W / 2, y, 8);
  const dateText = formatDate(data.dateIso);
  if (dateText) {
    y += isStory ? 50 : 42;
    ctx.fillStyle = 'rgba(252,248,240,0.7)';
    ctx.font = `400 ${isStory ? 28 : 24}px "Poppins", sans-serif`;
    spacedText(ctx, dateText, W / 2, y, 4);
  }

  // Pie
  ctx.fillStyle = GOLD;
  ctx.font = `600 ${isStory ? 30 : 26}px "Poppins", sans-serif`;
  spacedText(ctx, 'NO TODOS ENTRAN', W / 2, H - (isStory ? 170 : 140), 12);
  ctx.fillStyle = 'rgba(252,248,240,0.5)';
  ctx.font = `400 ${isStory ? 24 : 22}px "Poppins", sans-serif`;
  spacedText(ctx, '403EVENTS.COM', W / 2, H - (isStory ? 118 : 96), 8);

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
