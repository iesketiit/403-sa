// Historia para Instagram (1080 × 1920) de "ya tengo mi acceso".
// NUNCA lleva el QR ni el código del pase — se puede publicar sin riesgo.
// Usa la máscara oficial tal cual (sin alterarla) y los colores de marca.

export interface PassStoryData {
  city: string;
  tierName: string;
  dateIso: string;
  firstName?: string;
}

const W = 1080;
const H = 1920;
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

// Texto con espaciado entre letras (canvas no lo tiene en todos los navegadores).
function spacedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number) {
  const chars = [...text];
  const total = chars.reduce((w, c) => w + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
  let cx = x - total / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + spacing;
  }
  ctx.textAlign = prevAlign;
}

export async function renderPassStory(data: PassStoryData): Promise<Blob | null> {
  // Asegura que las tipografías de marca estén listas antes de dibujar.
  try {
    await Promise.all([
      document.fonts.load('400 120px "Marcellus"'),
      document.fonts.load('600 40px "Poppins"'),
      document.fonts.load('400 40px "Poppins"'),
    ]);
  } catch {
    // Si no cargan, el canvas usa la fuente de respaldo.
  }

  const [mask, logo] = await Promise.all([loadImage('/mascara-403.webp'), loadImage('/logo-403.png')]);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Fondo: tinta con resplandor vinotinto detrás de la máscara.
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 760, 40, W / 2, 760, 820);
  glow.addColorStop(0, 'rgba(114,47,55,0.55)');
  glow.addColorStop(0.55, 'rgba(114,47,55,0.14)');
  glow.addColorStop(1, 'rgba(7,4,5,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Viñeta inferior para que el texto respire.
  const vignette = ctx.createLinearGradient(0, H * 0.55, 0, H);
  vignette.addColorStop(0, 'rgba(7,4,5,0)');
  vignette.addColorStop(1, 'rgba(7,4,5,0.9)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Marco dorado fino con esquinas.
  ctx.strokeStyle = 'rgba(212,175,55,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, W - 112, H - 112);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  const c = 54;
  const corners: [number, number, number, number][] = [
    [56, 56, 1, 1],
    [W - 56, 56, -1, 1],
    [56, H - 56, 1, -1],
    [W - 56, H - 56, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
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
  ctx.font = '600 30px "Poppins", sans-serif';
  spacedText(ctx, 'CÓDIGO 403', W / 2, 190, 14);

  // Máscara oficial (sin alterar), con halo dorado.
  const maskW = 500;
  const maskH = maskW * (mask.height / mask.width);
  ctx.save();
  ctx.shadowColor = 'rgba(212,175,55,0.35)';
  ctx.shadowBlur = 70;
  ctx.drawImage(mask, (W - maskW) / 2, 260, maskW, maskH);
  ctx.restore();

  // Frase de marca
  const textTop = 260 + maskH + 150;
  ctx.fillStyle = CREAM;
  ctx.font = '400 104px "Marcellus", serif';
  spacedText(ctx, 'NO TODOS', W / 2, textTop, 10);
  ctx.fillStyle = GOLD;
  spacedText(ctx, 'ENTRAN.', W / 2, textTop + 118, 10);

  // "Yo sí"
  ctx.fillStyle = CREAM;
  ctx.font = '400 40px "Poppins", sans-serif';
  const me = data.firstName ? `${data.firstName} ya tiene su acceso.` : 'Ya tengo mi acceso.';
  ctx.fillText(me, W / 2, textTop + 210);

  // Separador
  ctx.strokeStyle = 'rgba(212,175,55,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 90, textTop + 262);
  ctx.lineTo(W / 2 + 90, textTop + 262);
  ctx.stroke();

  // Ciudad · localidad · fecha
  const date = new Date(data.dateIso);
  const dateText = Number.isNaN(date.getTime())
    ? ''
    : `${date.getDate()} DE ${date.toLocaleDateString('es-EC', { month: 'long' }).toUpperCase()}`;
  ctx.fillStyle = GOLD_SOFT;
  ctx.font = '600 34px "Poppins", sans-serif';
  spacedText(ctx, data.city.toUpperCase(), W / 2, textTop + 330, 8);
  ctx.fillStyle = 'rgba(252,248,240,0.75)';
  ctx.font = '400 30px "Poppins", sans-serif';
  spacedText(ctx, [data.tierName.toUpperCase(), dateText].filter(Boolean).join('  ·  '), W / 2, textTop + 382, 4);

  // Pie: logo + dominio
  const logoW = 200;
  const logoH = logoW * (logo.height / logo.width);
  ctx.drawImage(logo, (W - logoW) / 2, H - 120 - logoH - 40, logoW, logoH);
  ctx.fillStyle = 'rgba(252,248,240,0.55)';
  ctx.font = '400 26px "Poppins", sans-serif';
  spacedText(ctx, '403EVENTS.COM', W / 2, H - 110, 8);

  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
}
