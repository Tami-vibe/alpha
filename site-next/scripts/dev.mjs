// Vite owns the public origin. The same Go and PostgreSQL code runs behind /api.
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const site = resolve(import.meta.dirname, '..');
const server = resolve(site, '../server');
const args = process.argv.slice(2);
const { DATABASE_URL, ALPHA_DEV_API: _unused, ...env } = process.env;
const tools = 'Install Go and PostgreSQL on macOS with "brew install go postgresql@17", then restart npm run dev.';
const run = (bin, flags) => execFileSync(bin, flags, { cwd: server, env, stdio: ['ignore', 'pipe', 'inherit'] });
const work = mkdtempSync(join(tmpdir(), 'alpha-dev-'));
let vite, api, stopDB;
function cleanup() {
  vite?.kill();
  api?.kill();
  try { stopDB?.(); } catch { console.warn('Could not stop the local Pulse database. Check its postgresql.log.'); }
  stopDB = undefined;
  rmSync(work, { recursive: true, force: true });
}
process.on('exit', cleanup);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit());

async function localDatabase() {
  const state = join(homedir(), '.alpha-pulse-dev');
  const data = join(state, 'data'), secret = join(state, 'password');
  const version = join(data, 'PG_VERSION');
  const major = existsSync(version) ? readFileSync(version, 'utf8').trim() : null;
  const brew = [env.HOMEBREW_PREFIX, '/opt/homebrew', '/usr/local'].filter(Boolean);
  const paths = [...env.PATH.split(':'), ...brew.flatMap(prefix =>
    ['postgresql@17', 'postgresql@18', 'postgresql'].map(name => join(prefix, 'opt', name, 'bin')))];
  const bin = paths.find(dir => ['initdb','postgres','pg_ctl'].every(tool => existsSync(join(dir, tool))) &&
    (!major || run(join(dir, 'pg_ctl'), ['--version']).toString().includes(' ' + major + '.')));
  if (!bin) throw Error(major ? 'Install PostgreSQL ' + major + ' to reuse your local database.' : tools);

  mkdirSync(state, { mode: 0o700, recursive: true });
  const stat = lstatSync(state);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || stat.mode & 0o077) throw Error('Check permissions on ' + state);
  if (!major) {
    if (!existsSync(secret)) writeFileSync(secret, randomBytes(32).toString('hex'), { flag:'wx', mode:0o600 });
    run(join(bin, 'initdb'), ['-D', data, '-U', 'alpha', '-E', 'UTF8', '--locale=C', '--auth=scram-sha-256', '--pwfile=' + secret]);
  }
  const password = readFileSync(secret, 'utf8').trim();
  const port = await new Promise((resolve, reject) => {
    const socket = createServer().once('error', reject);
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address();
      socket.close(() => resolve(port));
    });
  });
  const ctl = (...flags) => run(join(bin, 'pg_ctl'), ['-D', data, '-w', ...flags]);
  ctl('-l', join(state, 'postgresql.log'), '-o', "-h 127.0.0.1 -k '' -p " + port, 'start');
  stopDB = () => ctl('-m', 'fast', 'stop');
  return 'postgres://alpha:' + password + '@127.0.0.1:' + port + '/postgres?sslmode=disable';
}

async function accounts() {
  if (args.some((arg, index) => (arg === '--host' || arg.startsWith('--host=')) &&
      !['localhost', '127.0.0.1'].includes(arg === '--host' ? args[index + 1] : arg.slice(7)))) {
    throw Error('Use localhost or 127.0.0.1 for local Pulse accounts.');
  }
  const binary = join(work, 'pulse');
  console.log('Starting local Pulse accounts…');
  run('go', ['build', '-o', binary, '.']);
  const db = env.ALPHA_USE_DATABASE_URL === '1' ? DATABASE_URL : await localDatabase();
  if (!db) throw Error('Set DATABASE_URL for your dedicated development database.');
  api = spawn(binary, [], { cwd: server, stdio: ['ignore','pipe','inherit'],
    env: { ...env, DATABASE_URL: db, ALPHA_API_ONLY: '1', PORT: '0' } });
  const lines = createInterface({ input: api.stdout });
  const address = await new Promise((resolve, reject) => {
    api.once('error', reject);
    api.once('exit', () => reject(Error('The Pulse service stopped during startup.')));
    lines.once('line', line => resolve(/^Alpha listening on (http:\/\/127\.0\.0\.1:\d+)$/.exec(line)?.[1]));
  });
  lines.close();
  if (!address) throw Error('Unexpected Pulse service address.');
  return address;
}

try {
  env.ALPHA_DEV_API = await accounts();
  console.log('Pulse accounts ready on the local Vite origin.');
} catch (error) {
  cleanup();
  console.warn('Public preview only. ' + (error.code === 'ENOENT' && error.path === 'go' ? tools : error.message));
}
vite = spawn(process.execPath, [join(site, 'node_modules/vite/bin/vite.js'), ...args], { cwd: site, env, stdio: 'inherit' });
vite.once('exit', code => process.exit(code ?? 0));
