import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve, join, relative } from 'node:path';

/** Public dashboard API: official observations only. Business contacts and restricted licenses stay out. */
function publishPublicCatalog(dist) {
  const api = join(dist, 'pulse', 'api', 'v1');
  const packed = JSON.parse(gunzipSync(readFileSync(resolve('pulse-deploy/public-catalog.json.gz'))).toString('utf8'));
  const fields = packed.fields;
  const dictionary = packed.encoding === 'dictionary-v1' ? packed.dictionary : null;
  const literal = new Set(['valueNumeric', 'year', 'comparisonEligible', 'partial', 'marginOfError', 'coefficientOfVariation']);
  const hierarchy = JSON.parse(readFileSync(resolve('pulse/api/v1/hierarchy.json'), 'utf8'));
  const nodes = new Map(hierarchy.nodes.map(node => [node.id, node]));
  const allowedLicense = new Set(['Eurostat reuse policy', 'ISTAT-open-data', 'CC-BY-4.0', 'US-Gov-Public-Domain', 'Public domain (U.S. Government work)', 'OPEN-NY Terms of Use (free use for any lawful purpose; no attribution or share-alike required)']);
  const allowedProvenance = new Set(['official-census', 'official-bea', 'official-eurostat', 'official-istat', 'official-fhwa', 'official-nhtsa', 'official-nydmv', 'official-cciaa', 'official-ivass', 'repository-attributed']);
  const places = new Map();
  for (const [id, rows] of Object.entries(packed.places)) {
    const catalog = [];
    for (const values of rows) {
      const row = {};
      fields.forEach((field, index) => {
        if (values[index] == null) return;
        const value = dictionary && !literal.has(field) ? dictionary[values[index]] : values[index];
        if (value === undefined) throw new Error('Broken public catalog dictionary');
        row[field] = value;
      });
      const license = row.license || {};
      if (license.redistribution === 'restricted') continue;
      if (!allowedProvenance.has(row.provenance) && !allowedLicense.has(license.id)) continue;
      if (['email', 'phone', 'address', 'vat'].some(key => key in row)) throw new Error('Private contact field in public catalog');
      if (!row.geographyId || row.geographyId !== id) continue;
      catalog.push(row);
    }
    places.set(id, catalog);
  }
  mkdirSync(join(api, 'places'), { recursive: true });
  const ready = [];
  for (const node of hierarchy.nodes) {
    const catalog = places.get(node.id) || [];
    const file = join(api, 'places', `${node.id}.json`);
    writeFileSync(file, JSON.stringify({
      apiVersion: 'v1',
      node: { id: node.id, parentId: node.parentId ?? null, level: node.level, name: node.name, localType: node.localType, countryCode: node.countryCode, code: node.code, geoid: node.geoid, sourceUrl: node.sourceUrl },
      catalog,
    }));
  }
  for (const [id, catalog] of places) {
    if (nodes.has(id)) continue;
    writeFileSync(join(api, 'places', `${id}.json`), JSON.stringify({ apiVersion: 'v1', node: { id }, catalog }));
  }
  const children = new Map();
  for (const node of hierarchy.nodes) {
    if (!node.parentId) continue;
    if (!children.has(node.parentId)) children.set(node.parentId, []);
    children.get(node.parentId).push(node);
  }
  for (const node of hierarchy.nodes) {
    if (!['country', 'admin1'].includes(node.level)) continue;
    const own = places.get(node.id) || [];
    const descendants = children.get(node.id) || [];
    const areas = descendants.filter(child => (places.get(child.id) || []).length).length;
    if (!own.length && !areas) continue;
    ready.push({
      id: node.id,
      name: node.name,
      level: node.level,
      ...(node.parentId && node.level === 'admin1' ? { parentId: node.parentId } : {}),
      sectors: ['overview'],
      areas: areas || (own.length ? 1 : 0),
      areaLabel: 'areas',
    });
  }
  mkdirSync(join(api, 'coverage'), { recursive: true });
  writeFileSync(join(api, 'coverage', 'ready.json'), JSON.stringify({ apiVersion: 'v1', ready }));
  copyFileSync(resolve('pulse/api/v1/coverage/us-states.json'), join(api, 'coverage', 'us-states.json'));
  cpSync(resolve('pulse/api/v1/boundaries'), join(api, 'boundaries'), { recursive: true });
  const meta = JSON.parse(readFileSync(resolve('pulse/api/v1/meta.json'), 'utf8'));
  writeFileSync(join(api, 'meta.json'), JSON.stringify({
    apiVersion: 'v1',
    version: meta.version,
    lastRefresh: meta.lastRefresh,
    methodology: 'Official published observations for the public Pulse dashboard. Business contact lists and restricted research snapshots are excluded.',
    figureCount: [...places.values()].reduce((sum, rows) => sum + rows.length, 0),
  }));
}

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
if (!existsSync(join(dist, 'dashboard', 'index.html'))) throw new Error('Pulse dashboard route was not generated');
publishPublicCatalog(dist);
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
const allowed = new Set(['index.html', 'pulse/index.html', 'dashboard/index.html', '_routes.json', '_headers', '_worker.js']);
function walk(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, item.name);
    const rel = relative(dist, file).split('\\').join('/');
    if (item.isDirectory()) walk(file);
    else if (rel.startsWith('pulse/api/v1/')) {
      if (rel.startsWith('pulse/api/v1/business-lists/') || rel.includes('..')) throw new Error('Private Pulse API file: ' + rel);
      if (!/^pulse\/api\/v1\/(?:places\/[^/]+\.json|coverage\/(?:ready|us-states)\.json|boundaries\/.+\.json|meta\.json)$/.test(rel)) {
        throw new Error('Unexpected Pulse API file: ' + rel);
      }
    }
    else if (!file.startsWith(join(dist, 'assets') + '/')
        && !allowed.has(rel)) {
      throw new Error('Unexpected Pulse publication file: ' + rel);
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
