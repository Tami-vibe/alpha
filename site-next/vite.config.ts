import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { pulseApiMiddleware } from './src/pulse/data-platform/api/dev-middleware';
import { resolve, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
const pages = ['capabilities', 'technology', 'approach', 'pulse', 'company', 'contact', 'colophon', 'institutions', 'data-security', 'accessibility', 'privacy', 'cookies', 'products', 'investors', 'brand-identity', 'credits'];
/** Canonical directory URLs work in Vite dev/preview and static multipage hosts. */
function directoryRoutes(): Plugin {
  const middleware = (request: { url?: string }, response: { writeHead: (status: number, headers: Record<string, string>) => void; end: () => void }, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const route = url.pathname.slice(1);
    if (route === 'engineering' || route === 'engineering/') {
      response.writeHead(302, { Location: `/technology/${url.search}` }); response.end(); return;
    }
    if (pages.includes(route)) {
      response.writeHead(302, { Location: `/${route}/${url.search}` }); response.end(); return;
    }
    next();
  };
  return { name: 'directory-routes', configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); } };
}
/**
 * Shared CSS is imported from JS modules, so Vite MPA navigations (especially into
 * heavy Pulse) paint the header/menu unstyled until the bundle runs — FOUC.
 * Link shared stylesheets in <head> and keep a tiny icon-size fallback.
 */
function criticalChrome(): Plugin {
  const iconStyle = '<style id="critical-icon-size">'
    + 'svg[data-icon-family=pixel].size-6{width:1.5rem;height:1.5rem}'
    + 'svg[data-icon-family=pixel].size-7{width:1.75rem;height:1.75rem}'
    + 'svg[data-icon-family=pixel].size-8{width:2rem;height:2rem}'
    + 'svg[data-icon-family=pixel].size-12{width:3rem;height:3rem}'
    + 'svg[data-icon-family=pixel].size-20{width:5rem;height:5rem}'
    + 'svg[data-icon-family=pixel].size-28{width:7rem;height:7rem}'
    + 'svg[data-icon-family=pixel].size-40{width:10rem;height:10rem}'
    + 'svg[data-icon-family=pixel]:not([width]):not([style*="width"]){width:1.75rem;height:1.75rem;flex-shrink:0}'
    + '.site-header .lucide{width:18px;height:18px}'
    + '</style>';
  const sharedLinks = [
    '/src/styles/base.css',
    '/src/typography/typography.css',
    '/src/styles/layout.css',
  ].map(href => `<link rel="stylesheet" href="${href}">`).join('');
  return {
    name: 'critical-chrome',
    transformIndexHtml(html, ctx) {
      // Keep the study as a visual reference. Company remains in the footer everywhere.
      const study = /\/colophon(?:\/|$)/.test(ctx.path);
      const outHeader = (header: string) => {
        const logo = header.match(/<a\b[^>]*href="\/"[^>]*>([\s\S]*?)<\/a>/)?.[1];
        const toggle = header.match(/<button\b[^>]*aria-controls="mobile-menu"[^>]*>([\s\S]*?)<\/button>/)?.[1];
        if (!logo || !toggle) throw new Error('Missing header assets in ' + ctx.path);
        const links = ['Products', 'Technology', 'Approach', 'Pulse'].map(label => {
          const href = '/' + label.toLowerCase() + '/';
          const current = ctx.path.startsWith(href) ? ' aria-current="page"' : '';
          return `<a href="${href}" aria-label="${label}"${current}><span>${label}</span></a>`;
        }).join('');
        const login = '<a hidden data-session-link="login" href="/pulse/#login">Log in</a>';
        return `<header class="site-header alpha-header">
          <a href="/" aria-label="Alpha Digital Company, home">${logo}</a>
          <nav aria-label="Main">${links}</nav>
          <div class="alpha-actions">${login}<a hidden data-session-link="register" class="alpha-action" href="/pulse/#register">Get started</a></div>
          <button type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu">${toggle}</button>
          <nav id="mobile-menu" aria-label="Mobile" hidden>${links}${login}</nav>
        </header>`;
      };
      let out = study ? html : html
        .replace(/<header\b[^>]*class="site-header\b[\s\S]*?<\/header>/, outHeader)
        .replace(/<footer\b[\s\S]*?<\/footer>/, footer => footer
          .replace('Every square above is computed live.', '')
          .replace(/<nav\b[^>]*aria-label="Footer"[^>]*>[\s\S]*?<\/nav>/, nav => {
            const items = [...nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)]
              .map(([, href, body]) => [href, body.replace(/<svg[\s\S]*?<\/svg>/g, '').trim()]);
            items.splice(1, 0, ['/contact/', 'Contact'], ['/products/', 'Products'], ['/pulse/', 'Pulse'], ['/capabilities/', 'Capabilities']);
            return '<nav aria-label="Footer" class="container-site">' + items.map(([href, label]) =>
              `<a href="${href}">${label}</a>`).join('') + '</nav>';
          }));
      if (!out.includes('id="critical-icon-size"')) {
        out = out.replace('</head>', `${iconStyle}</head>`);
      }
      // Production already links fingerprinted CSS bundles. Raw source paths exist only in dev.
      if (ctx.server && !out.includes('/src/styles/base.css')) {
        out = out.replace('</head>', `${sharedLinks}</head>`);
      }
      return out;
    },
  };
}
/** Browser copies of the Italy data files. Pages fetch /pulse/api/v1/places/{id}.json, so the script keeps only what it reads
 * synchronously: the place tree (menus, boundary paths) and Italy-wide rows (country bundle). Node scripts still import the full files. */
function slimItalyData(): Plugin {
  const dir = resolve('src/data/pulse-italy');
  const NODE_FIELDS = ['id', 'parentId', 'level', 'name', 'localType', 'countryCode', 'code', 'geoid', 'sourceUrl', 'historical'];
  return { name: 'slim-italy-data', enforce: 'pre', load(id) {
    const file = id.split('?')[0];
    if (file === resolve(dir, 'observations.json')) {
      const { observations } = JSON.parse(readFileSync(file, 'utf8')) as { observations: { geographyId: string }[] };
      return JSON.stringify({ observations: observations.filter(o => o.geographyId === 'IT') });
    }
    if (file === resolve(dir, 'geographies.json')) {
      const { country, nodes } = JSON.parse(readFileSync(file, 'utf8')) as { country: { sourceUrl: string }; nodes: Record<string, unknown>[] };
      // Values equal to the defaults restored in hierarchy.ts are dropped.
      const isDefault = (n: Record<string, unknown>, k: string) => (k === 'sourceUrl' && n[k] === country.sourceUrl) || (k === 'geoid' && n[k] === n.code) || (k === 'countryCode' && n[k] === 'IT') || (k === 'historical' && n[k] === false);
      return JSON.stringify({ country, nodes: nodes.map(n => ({ ...Object.fromEntries(NODE_FIELDS.filter(k => n[k] !== undefined && !isDefault(n, k)).map(k => [k, n[k]])),
        ...(n.boundary ? { boundary: { path: (n.boundary as { path: string }).path } } : {}) })) });
    }
    return null;
  } };
}
/** Local publisher tooling only. Public builds must never copy the dashboard snapshots. */
function pulseApiAssets(): Plugin {
  // Explicit local candidate selection; the default published API is unchanged.
  const candidate = process.env.PULSE_API_STAGE;
  const expected = resolve('../artifacts/pulse-italy-foundation/stage');
  if(candidate && realpathSync(resolve(candidate))!==realpathSync(expected))throw new Error('Only the Italy foundation candidate may be previewed');
  if(candidate){const certificate=JSON.parse(readFileSync(resolve(expected,'v1/publication.json'),'utf8'));if(!certificate.stagedOnly||!certificate.validated||certificate.preservedRecords!==835617)throw new Error('Unvalidated Italy candidate');}
  const from = candidate ? expected : resolve('pulse/api');
  return {
    name: 'pulse-api-assets',
    apply: 'serve',
    configureServer(server) {
      // Keep explicit local validation available without opening the API on a shared dev server.
      const local = !server.config.server.host || ['localhost','127.0.0.1','::1'].includes(String(server.config.server.host));
      if (local && (candidate || process.env.PULSE_LOCAL_QA === '1')) {
        server.middlewares.use(pulseApiMiddleware(from));
      } else {
        // Vite is a developer tool. Block direct source as well as snapshot paths
        // during normal previews. Deployed traffic uses the Go allowlist.
        server.middlewares.use((req, res, next) => {
          let path: string;
          try { path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname); }
          catch { res.writeHead(400).end(); return; }
          if (!/(?:^|\/)(?:pulse\/api|src\/data)(?:\/|$)/i.test(path)) return next();
          res.statusCode = 403;
          res.setHeader('Cache-Control', 'no-store');
          res.end();
        });
      }
    },

  };
}
/** Dev only: serve self-hosted basemap archives (PMTiles) with HTTP Range, as object storage does in production.
 * Files stay outside the repo: PULSE_BASEMAP_DIR (default ~/tools/pmtiles). Production uses VITE_BASEMAP_URL (e.g. Cloudflare R2). */
function basemapFiles(): Plugin {
  const dir = process.env.PULSE_BASEMAP_DIR ?? resolve(process.env.HOME ?? '', 'tools/pmtiles');
  return { name: 'basemap-files', configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const match = /^\/basemap\/([a-z0-9-]+\.pmtiles)$/.exec(new URL(request.url ?? '/', 'http://localhost').pathname);
      const file = match && resolve(dir, match[1]);
      if (!file || !existsSync(file)) { next(); return; }
      const size = statSync(file).size, range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
      const start = range ? Number(range[1]) : 0, end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end) { response.writeHead(416, { 'Content-Range': `bytes */${size}` }); response.end(); return; }
      response.writeHead(range ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1), ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}) });
      createReadStream(file, { start, end }).pipe(response);
    });
  } };
}
// Project only approved public examples. Never import the country catalogs into client code.
function publicExamples() {
  const read = (id: string) => JSON.parse(readFileSync(resolve('pulse/api/v1/countries', id+'.json'),'utf8')).catalog;
  const us = read('US'), it = read('IT');
  return [
    [us,'BEA:MVSALES:US:LIGHT_SAAR:', 'US light vehicle sales', 'million vehicles · seasonally adjusted annual rate', '2025-11','2026-10'],
    [it,'EUROSTAT:nama_10_gdp:IT:A:CP_MEUR:', 'Italy GDP', '€ millions · current prices', '2020','2025'],
    [it,'ISTAT:HH-CONSUMPTION:IT:MEAN:', 'Italy household spending', '€ per household · monthly average', '2024','2025'],
    [it,'ISTAT:HH-CONSUMPTION:IT:FOOD:', 'Italy food and non-alcoholic beverages', '€ per household · monthly average', '2024','2025'],
  ].map(([catalog,prefix,name,unit,first,last]) => {
    const rows = catalog.filter((r:any) => r.id===prefix+r.date && r.date>=first && r.date<=last);
    rows.sort((a:any,b:any)=>a.date.localeCompare(b.date));
    if (!rows.length || !rows.every((r:any)=>r.comparisonEligible && Number.isFinite(r.valueNumeric) &&
      /^https:\/\//.test(r.sourceUrl) && r.license?.attribution && /^[0-9a-f]{64}$/i.test(r.sourceHash)
      && (['permitted','attribution-required'].includes(r.license.redistribution) ||
          (r.license.id==='US-Gov-Public-Domain' && !r.license.redistribution)))) {
      throw new Error('Check public preview eligibility for '+name);
    }
    return {name,unit,values:rows.map((r:any)=>({date:r.date,number:r.valueNumeric,status:r.status,
      source:r.license.attribution,url:r.sourceUrl}))};
  });
}

export default defineConfig({
  define: { __PULSE_EXAMPLES__: JSON.stringify(publicExamples()) },
  server: { fs: { allow: ['..'] } },
  appType: 'mpa', publicDir: false, plugins: [slimItalyData(), directoryRoutes(), criticalChrome(), pulseApiAssets(), basemapFiles()],
  build: { outDir: 'dist', sourcemap: false, rollupOptions: {
    input: { home: 'index.html', engineering: 'engineering/index.html', cinematic: 'experiments/cinematic-hero/index.html', ...Object.fromEntries(pages.map(page => [page, `${page}/index.html`])) },
  } },
});
