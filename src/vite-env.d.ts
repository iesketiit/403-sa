/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  // Código que aparece al abrir la puerta secreta (toque 4-0-3). Opcional.
  readonly VITE_SECRET_KNOCK_CODE?: string;
  // 'true' apaga el contador "almas frente a esta puerta" (Realtime).
  readonly VITE_DISABLE_SOULS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
