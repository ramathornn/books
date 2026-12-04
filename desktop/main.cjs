// Books for Mac.
//
// Everything runs on this computer: a private Postgres database, the Books web server bound to
// 127.0.0.1, and a window that shows it. Nothing listens on the network, and the features that
// need a public address (card payments, client links, email) are switched off in this build.
'use strict';

const { app, BrowserWindow, Menu, dialog, shell, safeStorage, session } = require('electron');
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const http = require('node:http');
const path = require('node:path');

const DEV = !app.isPackaged;
// A new secret on every launch. The app puts it in a cookie in its own window and the
// server refuses any request without it, so nothing else on this computer can read the books.
// (When run from source, a test can supply its own so it can drive the app.)
const GATE_TOKEN = (DEV && (process.env.BOOKS_DESKTOP_TOKEN || '').length >= 32)
  ? process.env.BOOKS_DESKTOP_TOKEN
  : crypto.randomBytes(32).toString('hex');
// The window has no title bar of its own: these rules let the top edge drag the window.
const WINDOW_CSS = `
  html::before { content: ''; position: fixed; top: 0; left: 0; right: 0; height: 14px; -webkit-app-region: drag; z-index: 2147483647; }
  html:not(:has(.app-sheet))::before { height: 44px; }
`;
const RES = DEV ? path.join(__dirname, 'stage') : process.resourcesPath;
const SERVER_DIR = path.join(RES, 'server');
const PG_BIN = path.join(RES, 'postgres', 'bin');
const TOOLS_DIR = path.join(RES, 'tools');

// Running from source keeps its own data folder, apart from an installed copy.
// From source the data lives apart from an installed copy. A test can name its own folder.
if (DEV) app.setPath('userData', path.join(app.getPath('appData'), /^[A-Za-z0-9 -]{1,40}$/.test(process.env.BOOKS_DEV_DATA || '') ? process.env.BOOKS_DEV_DATA : 'Books Dev'));
const USER = app.getPath('userData');
const PG_DATA = path.join(USER, 'database');
const FILES_DIR = path.join(USER, 'files');
const BACKUP_DIR = path.join(USER, 'backups');
const LOG_DIR = path.join(USER, 'logs');
const SECRETS_FILE = path.join(USER, 'secrets.bin');
const KEEP_BACKUPS = 10;
const PREFERRED_PORT = 47615;

let win = null;
let pgProc = null;
let webProc = null;
let webPort = 0;
let pgPort = 0;
let quitting = false;
let stopped = false;

for (const d of [USER, FILES_DIR, BACKUP_DIR, LOG_DIR]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });

function log(...parts) {
  const line = `${new Date().toISOString()} ${parts.join(' ')}\n`;
  try { fs.appendFileSync(path.join(LOG_DIR, 'books.log'), line); } catch {}
  if (DEV) process.stdout.write(line);
}

// ---------- secrets ----------
// Generated on first launch and kept encrypted with a key held in the macOS Keychain
// (Electron safeStorage). They never leave this computer.
function loadSecrets() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('The macOS Keychain is not available, so Books cannot protect its keys.');
  if (fs.existsSync(SECRETS_FILE)) {
    return JSON.parse(safeStorage.decryptString(fs.readFileSync(SECRETS_FILE)));
  }
  if (fs.existsSync(path.join(PG_DATA, 'PG_VERSION'))) {
    throw new Error('The database is here but its keys are missing (secrets.bin). Restore that file from a backup of the Books folder; without it the stored data cannot be opened.');
  }
  const secrets = {
    dbPassword: crypto.randomBytes(24).toString('hex'),
    authSecret: crypto.randomBytes(32).toString('base64'),
    encryptionKey: crypto.randomBytes(32).toString('hex'),
    sinKey: crypto.randomBytes(32).toString('hex'),
  };
  fs.writeFileSync(SECRETS_FILE, safeStorage.encryptString(JSON.stringify(secrets)), { mode: 0o600 });
  return secrets;
}

// ---------- helpers ----------
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

function waitFor(check, { tries = 120, gap = 500, what = 'service' } = {}) {
  return new Promise((resolve, reject) => {
    let n = 0;
    const tick = async () => {
      if (quitting) return reject(new Error('Quit while starting'));
      if (await check().catch(() => false)) return resolve();
      if (++n >= tries) return reject(new Error(`${what} did not start in time`));
      setTimeout(tick, gap);
    };
    tick();
  });
}

const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});

const httpOk = (port) => new Promise((resolve) => {
  const req = http.get({ host: '127.0.0.1', port, path: '/login', timeout: 4000 }, (res) => { res.resume(); resolve(res.statusCode < 500); });
  req.on('error', () => resolve(false));
  req.on('timeout', () => { req.destroy(); resolve(false); });
});

function logStream(name) {
  return fs.openSync(path.join(LOG_DIR, name), 'a');
}

// Runs one of the bundled Node scripts with Electron acting as plain Node.
// Background work (the web server, the schema tool) runs on the app's helper program.
// Run on the main program it would show a second, blank icon in the Dock.
function nodeBin() {
  const name = path.basename(process.execPath);
  const helper = path.join(path.dirname(process.execPath), '..', 'Frameworks', name + ' Helper.app', 'Contents', 'MacOS', name + ' Helper');
  return fs.existsSync(helper) ? helper : process.execPath;
}

function runNode(script, args, env, cwd) {
  return new Promise((resolve, reject) => {
    const out = logStream('setup.log');
    const p = spawn(nodeBin(), [script, ...args], {
      cwd, env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', out, out],
    });
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(script)} failed (exit ${code}). See ${path.join(LOG_DIR, 'setup.log')}`))));
  });
}

// ---------- database ----------
function initCluster(secrets) {
  if (fs.existsSync(path.join(PG_DATA, 'PG_VERSION'))) return;
  log('creating database cluster');
  fs.mkdirSync(PG_DATA, { recursive: true, mode: 0o700 });
  const pwFile = path.join(USER, '.pw');
  fs.writeFileSync(pwFile, secrets.dbPassword + '\n', { mode: 0o600 });
  try {
    const r = spawnSync(path.join(PG_BIN, 'initdb'), [
      '-D', PG_DATA, '-U', 'books', '--auth=scram-sha-256', `--pwfile=${pwFile}`, '-E', 'UTF8', '--locale=C',
    ], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`Could not create the database: ${(r.stderr || r.stdout || '').slice(-600)}`);
  } finally {
    fs.rmSync(pwFile, { force: true });
  }
}

async function startPostgres() {
  // A previous crash can leave a stale lock file behind; Postgres refuses to start with a live one.
  const pidFile = path.join(PG_DATA, 'postmaster.pid');
  if (fs.existsSync(pidFile)) {
    const pid = Number(fs.readFileSync(pidFile, 'utf8').split('\n')[0]);
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch {}
    if (alive) {
      spawnSync(path.join(PG_BIN, 'pg_ctl'), ['stop', '-D', PG_DATA, '-m', 'fast', '-w', '-t', '20']);
    }
  }
  pgPort = await freePort();
  const out = logStream('postgres.log');
  pgProc = spawn(path.join(PG_BIN, 'postgres'), [
    '-D', PG_DATA,
    '-p', String(pgPort),
    '-c', 'listen_addresses=127.0.0.1',
    '-c', 'unix_socket_directories=',
    '-c', 'max_connections=40',
    '-c', 'shared_buffers=64MB',
    '-c', 'logging_collector=off',
  ], { stdio: ['ignore', out, out] });
  pgProc.on('exit', (code) => {
    log('postgres exited', String(code));
    pgProc = null;
    if (!quitting) fatal(new Error('The database stopped unexpectedly. See the log folder (Help menu).'));
  });
  await waitFor(() => portOpen(pgPort), { what: 'The database' });
}

function stopPostgres() {
  if (!fs.existsSync(path.join(PG_DATA, 'postmaster.pid'))) return;
  spawnSync(path.join(PG_BIN, 'pg_ctl'), ['stop', '-D', PG_DATA, '-m', 'fast', '-w', '-t', '30']);
}

// ---------- web server ----------
function serverEnv(secrets) {
  const origin = `http://127.0.0.1:${webPort}`;
  return {
    PATH: process.env.PATH || '/usr/bin:/bin',
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    LANG: process.env.LANG || 'en_CA.UTF-8',
    TZ: process.env.TZ,
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    PRISMA_HIDE_UPDATE_MESSAGE: '1',
    CHECKPOINT_DISABLE: '1',
    PORT: String(webPort),
    HOSTNAME: '127.0.0.1',
    DATABASE_URL: `postgresql://books:${secrets.dbPassword}@127.0.0.1:${pgPort}/postgres?schema=public&connection_limit=10`,
    AUTH_SECRET: secrets.authSecret,
    NEXTAUTH_SECRET: secrets.authSecret,
    AUTH_URL: origin,
    NEXTAUTH_URL: origin,
    AUTH_TRUST_HOST: 'true',
    ENCRYPTION_KEY: secrets.encryptionKey,
    TAX_SIN_KEY: secrets.sinKey,
    UPLOAD_ROOT: FILES_DIR,
    NEXT_PUBLIC_BOOKS_DESKTOP: '1',
    BOOKS_DESKTOP_TOKEN: GATE_TOKEN,
  };
}

async function startWeb(env) {
  const out = logStream('server.log');
  webProc = spawn(nodeBin(), [path.join(SERVER_DIR, 'server.js')], {
    cwd: SERVER_DIR, env: { ...env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', out, out],
  });
  webProc.on('exit', (code) => {
    log('server exited', String(code));
    webProc = null;
    if (!quitting) fatal(new Error('Books stopped unexpectedly. See the log folder (Help menu).'));
  });
  await waitFor(() => httpOk(webPort), { what: 'Books' });
}

// ---------- backups ----------
// A cold copy of the database folder and uploaded files, taken while the database is stopped,
// so it is always consistent. Restore: quit Books, replace the "database" and "files" folders
// with the ones inside the archive, keep secrets.bin.
function backup(toFile) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const target = toFile || path.join(BACKUP_DIR, `books-${stamp}.tar.gz`);
  const r = spawnSync('/usr/bin/tar', ['-czf', target, '-C', USER, 'database', 'files'], { encoding: 'utf8' });
  if (r.status !== 0) { log('backup failed', r.stderr || ''); return null; }
  fs.chmodSync(target, 0o600);
  if (!toFile) {
    const old = fs.readdirSync(BACKUP_DIR).filter((f) => /^books-.*\.tar\.gz$/.test(f)).sort().reverse().slice(KEEP_BACKUPS);
    for (const f of old) fs.rmSync(path.join(BACKUP_DIR, f), { force: true });
  }
  log('backup written', target);
  return target;
}

function shutdown({ withBackup = true } = {}) {
  if (stopped) return;
  stopped = true;
  quitting = true;
  try { if (webProc) webProc.kill('SIGTERM'); } catch {}
  const hadData = fs.existsSync(path.join(PG_DATA, 'PG_VERSION'));
  try { stopPostgres(); } catch (e) { log('stop error', e.message); }
  if (withBackup && hadData && !fs.existsSync(path.join(PG_DATA, 'postmaster.pid'))) {
    try { backup(); } catch (e) { log('backup error', e.message); }
  }
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1024, minHeight: 680,
    backgroundColor: '#1b1d21',
    title: 'Books',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 18 },
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: DEV,
      spellcheck: true,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });
  win.webContents.on('dom-ready', () => { win && win.webContents.insertCSS(WINDOW_CSS).catch(() => {}); });
  win.loadFile(path.join(__dirname, 'loading.html'));

  const inApp = (url) => {
    try { const u = new URL(url); return u.protocol === 'file:' ? url.endsWith('loading.html') : (u.hostname === '127.0.0.1' && Number(u.port) === webPort); } catch { return false; }
  };
  const external = (url) => { if (/^(https:|mailto:)/i.test(url)) shell.openExternal(url); };
  // The window only ever shows Books itself. Anything else opens in the default browser.
  win.webContents.on('will-navigate', (e, url) => { if (!inApp(url)) { e.preventDefault(); external(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (inApp(url)) return { action: 'allow', overrideBrowserWindowOptions: { webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } } };
    external(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-attach-webview', (e) => e.preventDefault());
}

function fatal(err) {
  log('fatal', err && err.stack ? err.stack : String(err));
  if (quitting) return;
  dialog.showErrorBox('Books could not start', `${err.message || err}\n\nLogs: ${LOG_DIR}`);
  shutdown({ withBackup: false });
  app.exit(1);
}

function buildMenu() {
  const template = [
    { label: 'Books', submenu: [
      { role: 'about' }, { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
      { role: 'quit' },
    ] },
    { label: 'File', submenu: [
      { label: 'Save a Backup As…', click: saveBackupAs },
      { label: 'Show Backups Folder', click: () => shell.openPath(BACKUP_DIR) },
      { type: 'separator' },
      { role: 'close' },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { role: 'reload' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
      { role: 'togglefullscreen' },
      ...(DEV ? [{ role: 'toggleDevTools' }] : []),
    ] },
    { label: 'History', submenu: [
      { label: 'Back', accelerator: 'Cmd+[', click: () => win && win.webContents.navigationHistory.goBack() },
      { label: 'Forward', accelerator: 'Cmd+]', click: () => win && win.webContents.navigationHistory.goForward() },
    ] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      { label: 'Show Data Folder', click: () => shell.openPath(USER) },
      { label: 'Show Logs', click: () => shell.openPath(LOG_DIR) },
      { label: 'Books on GitHub', click: () => shell.openExternal('https://github.com/ramathornn/books') },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function saveBackupAs() {
  if (!win) return;
  const stamp = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Save a backup', defaultPath: path.join(app.getPath('documents'), `Books backup ${stamp}.tar.gz`),
    message: 'Books closes for a moment while the copy is made, then reopens.',
  });
  if (canceled || !filePath) return;
  // Stop, copy, start again: the copy is taken with the database at rest.
  quitting = true;
  try { if (webProc) webProc.kill('SIGTERM'); } catch {}
  stopPostgres();
  const made = backup(filePath);
  app.relaunch();
  if (!made) dialog.showErrorBox('Backup failed', `The backup could not be written. Logs: ${LOG_DIR}`);
  stopped = true;
  app.exit(0);
}

// The schema tool is told exactly which of its bundled programs to use. Left to itself it
// rewrites them (or fetches new ones), which changes files inside the signed app.
function schemaToolEnv(env) {
  const engines = path.join(TOOLS_DIR, 'node_modules', '@prisma', 'engines');
  return {
    ...env,
    PRISMA_SCHEMA_ENGINE_BINARY: path.join(engines, 'schema-engine-darwin-arm64'),
    PRISMA_QUERY_ENGINE_LIBRARY: path.join(engines, 'libquery_engine-darwin-arm64.dylib.node'),
    PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING: '1',
  };
}

// ---------- start ----------
async function start() {
  const secrets = loadSecrets();
  initCluster(secrets);
  await startPostgres();
  // A steady port keeps the saved theme and sign-in between launches; fall back if it is taken.
  webPort = (await portOpen(PREFERRED_PORT)) ? await freePort() : PREFERRED_PORT;
  log('web port', webPort);
  const env = serverEnv(secrets);
  // Create the tables on first launch, and bring them up to date after an update.
  // The chart of accounts and tax codes are created by the in-app setup screen.
  await runNode(path.join(TOOLS_DIR, 'node_modules', 'prisma', 'build', 'index.js'),
    ['db', 'push', '--schema', path.join(TOOLS_DIR, 'schema.prisma'), '--skip-generate'], schemaToolEnv(env), TOOLS_DIR);
  await startWeb(env);
  await session.defaultSession.cookies.set({ url: `http://127.0.0.1:${webPort}`, name: 'books_desktop', value: GATE_TOKEN, httpOnly: true, sameSite: 'strict' });
  if (win) await win.loadURL(`http://127.0.0.1:${webPort}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (e) => e.preventDefault());
  });
  app.whenReady().then(() => {
    // No page gets camera, microphone, location, notifications or anything else.
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    if (DEV && app.dock) { try { app.dock.setIcon(path.join(__dirname, 'resources', 'icon.png')); } catch {} }
    buildMenu();
    createWindow();
    start().catch(fatal);
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => shutdown());
  process.on('SIGTERM', () => { shutdown(); app.exit(0); });
  process.on('SIGINT', () => { shutdown(); app.exit(0); });
}
