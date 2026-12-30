import { app, BrowserWindow, Menu, protocol, session } from 'electron';
import { join } from 'node:path';
import { DESKTOP_ORIGIN } from '../src/server/origin';
import { CSP, readStatic } from '../src/server/static';

const DIST = join(app.getAppPath(), 'dist');
const [scheme, host] = DESKTOP_ORIGIN.split('://') as [string, string];

// Bez secure: strona bezpieczna nie mogłaby połączyć się przez ws:// z serwerem w sieci lokalnej
protocol.registerSchemesAsPrivileged([{ scheme, privileges: { standard: true, supportFetchAPI: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();
let win: BrowserWindow | null = null;

function openWindow(): void {
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 960, minHeight: 600, backgroundColor: '#0a0d24', title: 'Dust Arena',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false,
      devTools: !app.isPackaged, spellcheck: false,
    },
  });
  win.on('closed', () => { win = null; });
  void win.loadURL(`${DESKTOP_ORIGIN}/`);
}

app.on('web-contents-created', (_e, contents) => {
  contents.on('will-navigate', (e) => e.preventDefault());
  contents.on('will-redirect', (e) => e.preventDefault());
  contents.on('will-attach-webview', (e) => e.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});
app.on('second-instance', () => { win?.restore(); win?.focus(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!win && app.isReady()) openWindow(); });

void app.whenReady().then(() => {
  // Gra używa najwyżej pełnego ekranu i blokady kursora
  const allowed = new Set(['fullscreen', 'pointerLock']);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, done) => done(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  protocol.handle(scheme, async (req) => {
    const url = new URL(req.url);
    const file = url.host === host && req.method === 'GET' ? await readStatic(DIST, url.pathname) : null;
    if (!file) return new Response('Nie znaleziono', { status: 404 });
    return new Response(new Uint8Array(file.body), {
      headers: { 'Content-Type': file.type, 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' },
    });
  });
  // Skróty edycji są potrzebne w polu nicku; Ctrl+W i Ctrl+R nie mogą przerywać gry sterowanej WSAD
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { role: 'editMenu' },
    { label: 'Widok', submenu: [{ role: 'togglefullscreen' }, ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' as const }])] },
  ]));
  openWindow();
});
