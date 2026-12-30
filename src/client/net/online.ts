import { PLANET } from '../../shared/mapPlanet';
import { DEFAULT_SERVER_PORT, TICK_RATE } from '../../shared/config';
import { PROTOCOL_VERSION, type ClientMsg, type ServerMsg } from '../../shared/protocol';
import type { Look } from '../../shared/style';
import type { InputCmd } from '../../shared/types';
import type { Session } from '../contracts';
import { RenderClock } from './clock';
import { SessionCore } from './core';

const CONNECT_TIMEOUT_MS = 6000;
/** Serwer nadaje 30 razy na sekundę, więc taka cisza oznacza zerwane łącze. */
const SILENCE_MS = 8000;
const PING_EVERY_MS = 1000;
/** Przy zatkanym łączu nie dokładamy kolejnych komend. */
const MAX_BUFFERED = 32 * 1024;

const ERRORS: Record<Extract<ServerMsg, { t: 'error' }>['code'], string> = {
  full: 'Serwer jest pełny. Spróbuj ponownie za chwilę.',
  version: 'Wersja gry nie pasuje do wersji serwera. Odśwież lub zaktualizuj grę.',
  bad_message: 'Serwer odrzucił połączenie z powodu nieprawidłowych danych.',
};

/** Przyjmuje też „host” i „host:port”. Rzuca czytelny błąd. */
export function normalizeServerUrl(raw: string, page?: { protocol: string; host: string }): string {
  let s = raw.trim();
  if (!s) {
    if (page && page.protocol.startsWith('http')) s = page.host;
    else throw new Error('Podaj adres serwera.');
  }
  const explicit = /^[a-z][a-z0-9+.-]*:\/\//i.test(s);
  s = s.replace(/^http(s?):\/\//i, 'ws$1://');
  if (!explicit) s = `${page?.protocol === 'https:' ? 'wss' : 'ws'}://${s}`;
  let url: URL;
  try { url = new URL(s); } catch { throw new Error('Nieprawidłowy adres serwera.'); }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') throw new Error('Adres serwera musi zaczynać się od ws:// lub wss://.');
  if (!explicit && !url.port && raw.trim()) url.port = String(DEFAULT_SERVER_PORT);
  url.hash = ''; url.username = ''; url.password = '';
  return url.toString();
}

export function createOnlineSession(url: string, name: string, look?: Look): Promise<Session> {
  return new Promise<Session>((resolve, reject) => {
    const target = normalizeServerUrl(url, typeof location === 'undefined' ? undefined : location);
    let ws: WebSocket;
    try { ws = new WebSocket(target); } catch { throw new Error('Przeglądarka nie pozwala połączyć się z tym adresem serwera.'); }

    const clock = new RenderClock();
    let core: SessionCore | null = null;
    let serverError: string | null = null;
    let ping = 0;
    let lastPing = 0;
    let lastHeard = performance.now();
    let ended = false;
    let outbox: InputCmd[] = [];

    const send = (m: ClientMsg): void => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };
    const finish = (reason: string | null): void => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      ws.close();
      if (!core) reject(new Error(reason ?? 'Połączenie zostało przerwane.'));
      else if (reason !== null) session.onClose?.(reason);
    };
    const timer = setTimeout(() => finish('Serwer nie odpowiada (przekroczono czas oczekiwania).'), CONNECT_TIMEOUT_MS);

    const session: Session = {
      mode: 'online',
      get pingMs() { return ping; },
      onClose: null,
      update(dt, sample) {
        if (!core || ended) return;
        const now = performance.now();
        if (now - lastHeard > SILENCE_MS) { finish('Utracono połączenie z serwerem.'); return; }
        if (now - lastPing > PING_EVERY_MS) { lastPing = now; send({ t: 'ping', at: now }); }
        if (!core.timeline.latest) return;
        core.advance(dt, sample, (cmd) => outbox.push(cmd));
        if (outbox.length > 0 && ws.bufferedAmount < MAX_BUFFERED) {
          // TCP nie gubi danych, więc każda komenda idzie dokładnie raz
          send({ t: 'input', cmds: outbox.slice(-10) });
          outbox = [];
        }
        core.compose(clock.now(now));
      },
      view: () => core?.view ?? null,
      drainEvents: () => core?.timeline.drain() ?? [],
      close: () => finish(null),
    };

    ws.onopen = () => send({ t: 'join', v: PROTOCOL_VERSION, name, skin: look?.skin, style: look?.style });
    ws.onmessage = (e: MessageEvent<unknown>) => {
      if (ended || typeof e.data !== 'string') return;
      lastHeard = performance.now();
      let msg: ServerMsg;
      try { msg = JSON.parse(e.data) as ServerMsg; } catch { return; }
      switch (msg.t) {
        case 'welcome':
          if (core) return;
          if (msg.tickRate !== TICK_RATE) { finish(ERRORS.version); return; }
          clearTimeout(timer);
          core = new SessionCore(msg.id, PLANET);
          resolve(session);
          break;
        case 'snap':
          if (!core) return;
          clock.onSnapshot(msg.s.tick, lastHeard);
          core.receive(msg.s, msg.e);
          break;
        case 'pong': {
          const rtt = Math.max(0, lastHeard - msg.at);
          ping = ping === 0 ? rtt : ping + (rtt - ping) * 0.3;
          break;
        }
        case 'error':
          serverError = ERRORS[msg.code] ?? 'Serwer zgłosił błąd.';
          break;
      }
    };
    const lost = (code: number): void => finish(serverError ?? (core
      ? (code === 1001 ? 'Serwer został wyłączony.' : 'Utracono połączenie z serwerem.')
      : 'Nie udało się połączyć z serwerem. Sprawdź adres i czy serwer działa.'));
    ws.onclose = (e) => lost(e.code);
    // Nie każde środowisko po nieudanym połączeniu zgłasza także close
    ws.onerror = () => lost(0);
  });
}
