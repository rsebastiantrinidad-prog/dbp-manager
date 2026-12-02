/**
 * Tema de la interfaz: el del sistema, claro u oscuro. Se guarda en una cookie
 * por navegador y se aplica con <html data-theme> (sin parpadeo: lo resuelve
 * el servidor).
 */
export const THEME_COOKIE = "dbp_tema";
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const isTheme = (v: unknown): v is Theme => typeof v === "string" && (THEMES as readonly string[]).includes(v);
export const THEME_LABEL: Record<Theme, string> = { system: "Sistema", light: "Claro", dark: "Oscuro" };
