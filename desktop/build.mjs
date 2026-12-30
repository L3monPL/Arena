// Pakuje serwer i proces główny Electrona do dist-server/ (bez node_modules w wydaniu).
import { build } from 'esbuild';

const common = { bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'info' };
await Promise.all([
  // ws jest w CommonJS i woła require() na modułach Node
  build({
    ...common, entryPoints: ['src/server/index.ts'], outfile: 'dist-server/server.mjs',
    external: ['bufferutil', 'utf-8-validate'],
    banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  }),
  build({ ...common, entryPoints: ['desktop/main.ts'], outfile: 'dist-server/desktop.mjs', external: ['electron'] }),
]);
