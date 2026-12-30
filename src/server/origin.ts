/** Adres strony aplikacji desktopowej (własny protokół Electrona). */
export const DESKTOP_ORIGIN = 'app://arena';

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Chroni przed cudzą stroną łączącą się z serwerem gracza. Brak Origin = klient spoza przeglądarki. */
export function originAllowed(origin: string | undefined, host: string | undefined, allowed: string[] | null): boolean {
  if (origin === undefined) return true;
  if (allowed) return allowed.includes('*') || allowed.includes(origin);
  if (origin === DESKTOP_ORIGIN) return true;
  try {
    const u = new URL(origin);
    return u.host === host || LOCAL.has(u.hostname);
  } catch {
    return false;
  }
}
