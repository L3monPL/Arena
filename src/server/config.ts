import { DEFAULT_SERVER_PORT, isBotLevel, LEVEL_NAMES, MATCH, type BotLevel } from '../shared/config';

export interface ServerConfig {
  host: string;
  port: number;
  bots: number;
  level: BotLevel;
  /** Sekundy zbierania graczy przed meczem. */
  lobby: number;
  maxRooms: number;
  maxConnections: number;
  maxPerIp: number;
  joinTimeoutMs: number;
  heartbeatMs: number;
  messagesPerSecond: number;
  /** null = zasady domyślne (ten sam host, localhost, aplikacja desktopowa). */
  allowedOrigins: string[] | null;
  distDir: string;
}

function int(raw: string | undefined, name: string, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name}: oczekiwano liczby całkowitej ${min}..${max}, jest "${raw}"`);
  return n;
}

export function loadConfig(env: Record<string, string | undefined>, distDir: string): ServerConfig {
  const level = env.BOT_LEVEL?.trim() || 'normal';
  if (!isBotLevel(level)) throw new Error(`BOT_LEVEL: oczekiwano ${LEVEL_NAMES.join(' | ')}, jest "${level}"`);
  const origins = env.ALLOWED_ORIGINS?.split(',').map((s) => s.trim()).filter(Boolean);
  return {
    host: env.HOST || '127.0.0.1',
    port: int(env.PORT, 'PORT', DEFAULT_SERVER_PORT, 0, 65535),
    bots: int(env.BOTS, 'BOTS', MATCH.maxPlayers - 1, 0, MATCH.maxPlayers - 1),
    level,
    lobby: int(env.LOBBY, 'LOBBY', MATCH.lobbyOnline, 1, 300),
    maxRooms: int(env.MAX_ROOMS, 'MAX_ROOMS', 8, 1, 100),
    maxConnections: int(env.MAX_CONNECTIONS, 'MAX_CONNECTIONS', 120, 1, 5000),
    maxPerIp: int(env.MAX_PER_IP, 'MAX_PER_IP', 16, 1, 5000),
    joinTimeoutMs: 5000,
    heartbeatMs: 10_000,
    messagesPerSecond: 80,
    allowedOrigins: origins?.length ? origins : null,
    distDir,
  };
}
