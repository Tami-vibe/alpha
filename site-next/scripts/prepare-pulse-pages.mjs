import { copyFileSync, cpSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';

const dist = resolve('dist-pulse');
const pulse = join(dist, 'pulse', 'index.html');
if (!existsSync(pulse)) throw new Error('Pulse build is missing pulse/index.html');
const html = readFileSync(pulse, 'utf8');
if (!html.includes('id="pulse-public"') || (process.env.PULSE_ACCOUNT_READY === '1' && !html.includes('pulse-service'))) {
  throw new Error('Pulse HTML or the same-origin API marker was not generated');
}
for (const banned of ['pulse/api', 'src/data', 'api/v1', 'artifacts', 'server']) {
  if (existsSync(join(dist, banned))) throw new Error('Private or unpublished data copied to output: ' + banned);
}
copyFileSync(pulse, join(dist, 'index.html'));
writeFileSync(join(dist, '_routes.json'), JSON.stringify({
  version: 1, include: ['/api/*'], exclude: []
}, null, 2) + '\n');
writeFileSync(join(dist, '_headers'), `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
`);
// Pages Git builds can miss functions/ after the build command leaves the Pages root.
// Advanced-mode _worker.js travels with the verified output and reuses the same proxy.
const proxy = readFileSync(resolve('pulse-deploy/functions/api/[[path]].js'), 'utf8');
if (!proxy.includes('export async function onRequest')) throw new Error('Pulse API proxy export was not found');
writeFileSync(join(dist, '_worker.js'), proxy.replace('export async function onRequest', 'async function onRequest') + `
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return onRequest({ request, env });
    return env.ASSETS.fetch(request);
  },
};
`);
const allowed = new Set(['index.html', 'pulse/index.html', '_routes.json', '_headers', '_worker.js']);
function walk(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, item.name);
    if (item.isDirectory()) walk(file);
    else if (!file.startsWith(join(dist, 'assets') + '/')
        && !allowed.has(relative(dist, file))) {
      throw new Error('Unexpected Pulse publication file: ' + relative(dist, file));
    }
    else if (file.startsWith(join(dist, 'assets') + '/') && !/\.(js|css|woff2|woff|svg|png|webp|jpg|jpeg|gif|ico)$/i.test(file)) {
      throw new Error('Unexpected Pulse asset type: ' + relative(dist, file));
    }
  }
}
walk(dist);
// Cloudflare Pages resolves the output directory inside the Pages root and rejects ../ traversal.
const pagesDist = resolve('pulse-deploy', 'dist');
rmSync(pagesDist, { recursive: true, force: true });
cpSync(dist, pagesDist, { recursive: true });
console.log('Verified standalone Pulse Pages build; Alpha pages and research snapshots excluded.');
