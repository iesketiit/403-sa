// Formatea un número como dinero según la moneda del evento (COP, USD, JPY...),
// para que King solo tenga que guardar el número y el sitio muestre el
// símbolo/formato correcto de cada país automáticamente.
const CURRENCY_LOCALE: Record<string, string> = {
  // Latinoamérica
  USD: 'en-US',
  COP: 'es-CO',
  MXN: 'es-MX',
  ARS: 'es-AR',
  CLP: 'es-CL',
  PEN: 'es-PE',
  UYU: 'es-UY',
  BRL: 'pt-BR',
  CRC: 'es-CR',
  DOP: 'es-DO',
  BOB: 'es-BO',
  PYG: 'es-PY',
  VES: 'es-VE',
  GTQ: 'es-GT',
  HNL: 'es-HN',
  NIO: 'es-NI',
  CUP: 'es-CU',

  // Norteamérica / Europa
  CAD: 'en-CA',
  EUR: 'es-ES',
  GBP: 'en-GB',
  CHF: 'de-CH',
  SEK: 'sv-SE',
  NOK: 'nb-NO',
  DKK: 'da-DK',
  PLN: 'pl-PL',
  CZK: 'cs-CZ',
  RON: 'ro-RO',
  RUB: 'ru-RU',
  TRY: 'tr-TR',
  UAH: 'uk-UA',

  // Asia / Oceanía
  JPY: 'ja-JP',
  CNY: 'zh-CN',
  KRW: 'ko-KR',
  INR: 'en-IN',
  IDR: 'id-ID',
  THB: 'th-TH',
  VND: 'vi-VN',
  PHP: 'en-PH',
  MYR: 'ms-MY',
  SGD: 'en-SG',
  AED: 'ar-AE',
  SAR: 'ar-SA',
  ILS: 'he-IL',
  TWD: 'zh-TW',
  HKD: 'zh-HK',
  PKR: 'en-PK',
  AUD: 'en-AU',
  NZD: 'en-NZ',

  // África
  ZAR: 'en-ZA',
  EGP: 'ar-EG',
  NGN: 'en-NG',
  MAD: 'ar-MA',
  KES: 'en-KE',
};

export function formatMoney(amount: number, currency: string): string {
  const locale = CURRENCY_LOCALE[currency] ?? 'en-US';
  try {
    const formatted = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount || 0);
    // El símbolo "$" lo comparten USD, COP, MXN, ARS, CLP... — sin el
    // código de moneda al lado, un peso colombiano se confunde con un
    // dólar a simple vista. Se agrega siempre para que no haya duda,
    // sin importar el país (Yenes, Wones, Rupias, Libras, etc.).
    return `${formatted} ${currency}`;
  } catch {
    return `${amount ?? 0} ${currency}`;
  }
}

// Formatea una fecha "YYYY-MM-DD" (guardada desde King) a algo legible en
// español, sin líos de zona horaria (se arma la fecha a mano en vez de con
// `new Date(string)`, que interpreta a UTC y puede mostrar el día
// anterior según la zona del navegador de quien la ve).
export function formatPhaseDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
