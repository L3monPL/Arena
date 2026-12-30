import { resolve } from 'node:path';
import { loadConfig } from './config';
import { startServer } from './server';

// Zarówno src/server, jak i dist-server leżą w katalogu projektu; DIST_DIR pozwala to nadpisać
const root = import.meta.dirname.endsWith('dist-server') ? '..' : '../..';
const cfg = loadConfig(process.env, process.env.DIST_DIR || resolve(import.meta.dirname, root, 'dist'));
const server = await startServer(cfg);
console.log(`Dust Arena: http://${cfg.host}:${server.port} (boty: ${cfg.bots}, poziom: ${cfg.level})`);

let stopping = false;
const stop = (): void => {
  if (stopping) process.exit(1);
  stopping = true;
  void server.close().then(() => process.exit(0));
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
