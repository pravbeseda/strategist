import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { BrowserWindow, Menu, app, net, protocol } from 'electron';

import { assetPath } from './assets.ts';

// The client is served from a standard, secure scheme rather than file://, so that its relative
// fetches of data/ and i18n/ resolve as they do on the web.
const SCHEME = 'app';
const CLIENT = join(app.getAppPath(), 'client');

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function serveClient(): void {
  protocol.handle(SCHEME, (request) => {
    const path = assetPath(CLIENT, request.url);
    return path ? net.fetch(pathToFileURL(path).href) : new Response(null, { status: 404 });
  });
}

function setMenu(): void {
  // Development runs keep Electron's default menu, with Reload and the developer tools.
  if (!app.isPackaged) return;
  Menu.setApplicationMenu(
    process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      : null,
  );
}

function openWindow(): void {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  window.once('ready-to-show', () => {
    window.maximize();
    window.show();
  });
  void window.loadURL(`${SCHEME}://strategist/`);
}

void app.whenReady().then(() => {
  serveClient();
  setMenu();
  openWindow();
});
