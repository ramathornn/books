// Builds everything the Mac app carries inside it, into desktop/stage/:
//   stage/server    the Books web app (Next.js standalone build, desktop edition)
//   stage/postgres  the Postgres binaries
//   stage/tools     the Prisma command-line tool and the schema, used to create the tables
//
// Usage: node scripts/prepare.mjs
// The build never reads values from app/.env: every key found there is blanked first, so
// no hostname, key or secret from a server install can end up inside the app.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, '..');
const repo = join(desktop, '..');
const srcApp = join(repo, 'app');
// The app is built from a clean copy in a neutral folder: only files git knows about, so no
// env file, upload or note can be picked up, and no personal path ends up inside the build.
const buildRoot = '/tmp/books-build';
const app = join(buildRoot, 'app');
const stage = join(desktop, 'stage');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });

// ---- 0. clean copy of the source ----
rmSync(buildRoot, { recursive: true, force: true });
mkdirSync(buildRoot, { recursive: true });
const listed = execFileSync('git', ['ls-files', '-c', '-o', '--exclude-standard', '-z', 'app'], { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
writeFileSync(join(buildRoot, '.files'), listed);
run('rsync', ['-a', '--from0', '--files-from', join(buildRoot, '.files'), repo + '/', buildRoot + '/']);
rmSync(join(buildRoot, '.files'));
if (!existsSync(join(srcApp, 'node_modules'))) run('npm', ['ci'], { cwd: srcApp });
run('cp', ['-Rc', join(srcApp, 'node_modules'), join(app, 'node_modules')]);

// ---- 1. a clean environment for the build ----
const env = { ...process.env };
for (const f of readdirSync(srcApp).filter((n) => n.startsWith('.env') && n !== '.env.example')) {
  for (const line of readFileSync(join(srcApp, f), 'utf8').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (m) env[m[1]] = '';
  }
}
Object.assign(env, {
  NEXT_PUBLIC_BOOKS_DESKTOP: '1',
  NEXT_TELEMETRY_DISABLED: '1',
  NODE_ENV: 'production',
  // Only needed so Prisma can load during the build; no page is rendered against it.
  DATABASE_URL: process.env.BOOKS_BUILD_DATABASE_URL || 'postgresql://build:build@127.0.0.1:1/build',
  AUTH_SECRET: 'build-time-placeholder',
});

// ---- 2. the web app ----
console.log('\n== Building Books (desktop edition) ==');
run('npx', ['prisma', 'generate'], { cwd: app, env });
rmSync(join(app, '.next', 'standalone'), { recursive: true, force: true });
run('npx', ['next', 'build'], { cwd: app, env });

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });

// The standalone folder mirrors the path from the tracing root, so find server.js.
const standalone = join(app, '.next', 'standalone');
const findServer = (dir, depth = 0) => {
  if (existsSync(join(dir, 'server.js')) && existsSync(join(dir, '.next'))) return dir;
  if (depth > 3) return null;
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { const hit = findServer(p, depth + 1); if (hit) return hit; }
  }
  return null;
};
const serverRoot = findServer(standalone);
if (!serverRoot) throw new Error('server.js not found in .next/standalone');
const server = join(stage, 'server');
cpSync(standalone, join(stage, '_standalone'), { recursive: true, verbatimSymlinks: true });
// Flatten: put the folder that holds server.js at stage/server, with node_modules beside it.
const rel = serverRoot.slice(standalone.length);
cpSync(join(stage, '_standalone', rel), server, { recursive: true, verbatimSymlinks: true });
if (rel && existsSync(join(stage, '_standalone', 'node_modules'))) {
  cpSync(join(stage, '_standalone', 'node_modules'), join(server, 'node_modules'), { recursive: true, verbatimSymlinks: true, force: false });
}
rmSync(join(stage, '_standalone'), { recursive: true, force: true });
cpSync(join(app, '.next', 'static'), join(server, '.next', 'static'), { recursive: true });
cpSync(join(app, 'public'), join(server, 'public'), { recursive: true });

// Nothing private travels: no env files, no uploads, no local data.
const scrub = (dir) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (n === 'node_modules') continue;
    if (/^\.env/.test(n) || n === 'uploads' || n === 'data' || n === 'memory' || n === 'scripts' || n === 'deploy' || n === 'ecosystem.config.js') {
      rmSync(p, { recursive: true, force: true });
    } else if (statSync(p).isDirectory() && n !== '.next' && n !== 'public') scrub(p);
  }
};
scrub(server);
// Build leftovers the running server never reads.
for (const n of ['AGENTS.md', 'CLAUDE.md', 'README.md', 'eslint.config.mjs', 'postcss.config.mjs', 'tsconfig.json', 'tsconfig.tsbuildinfo', 'package-lock.json', 'prisma.config.ts', 'prisma', 'next-env.d.ts', 'ecosystem.config.example.js', 'docs']) {
  rmSync(join(server, n), { recursive: true, force: true });
}
if (existsSync(join(server, 'src'))) {
  for (const n of readdirSync(join(server, 'src'))) if (n !== 'generated') rmSync(join(server, 'src', n), { recursive: true, force: true });
}
const dropTraces = (dir) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) dropTraces(p);
    else if (n.endsWith('.nft.json') || n.endsWith('.map')) rmSync(p);
  }
};
dropTraces(join(server, '.next'));
// The build leaves links to packages the trimmed server does not carry. A link that points
// nowhere stops the app from being signed, so drop them.
const dropDangling = (dir) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) { if (!existsSync(p)) rmSync(p); }
    else if (st.isDirectory()) dropDangling(p);
  }
};
dropDangling(server);

// ---- 3. Postgres ----
console.log('\n== Bundling Postgres ==');
const pg = join(desktop, 'node_modules', '@embedded-postgres', 'darwin-arm64', 'native');
if (!existsSync(join(pg, 'bin', 'postgres'))) throw new Error('Postgres binaries missing: run npm install in desktop/');
cpSync(pg, join(stage, 'postgres'), { recursive: true, verbatimSymlinks: true });
// The binaries ship for Intel and Apple silicon together; this app is Apple silicon only.
const thin = (dir) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const st = lstatSync(p, { throwIfNoEntry: false });
    if (st && st.isSymbolicLink()) continue;
    if (!st) continue;
    if (st.isDirectory()) { thin(p); continue; }
    if (!/\.(dylib|so)$/.test(n) && !dir.endsWith('/bin')) continue;
    try {
      const archs = execFileSync('lipo', ['-archs', p], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(' ');
      if (archs.length > 1 && archs.includes('arm64')) execFileSync('lipo', ['-thin', 'arm64', p, '-output', p]);
    } catch {}
  }
};
thin(join(stage, 'postgres'));

// ---- 4. Prisma CLI + schema ----
console.log('\n== Bundling the schema tool ==');
const tools = join(stage, 'tools');
mkdirSync(tools, { recursive: true });
const prismaVersion = JSON.parse(readFileSync(join(app, 'node_modules', 'prisma', 'package.json'), 'utf8')).version;
writeFileSync(join(tools, 'package.json'), JSON.stringify({ name: 'books-tools', private: true, dependencies: { prisma: prismaVersion } }, null, 2));
run('npm', ['install', '--omit=dev', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: tools, env });
cpSync(join(app, 'prisma', 'schema.prisma'), join(tools, 'schema.prisma'));

console.log('\nStaged in', stage);
