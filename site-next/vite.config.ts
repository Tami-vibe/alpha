import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { pulseApiMiddleware } from './src/pulse/data-platform/api/dev-middleware.ts';
import { resolve, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
const pulseStandalone = process.env.PULSE_STANDALONE === '1';
const pages = ['capabilities', 'technology', 'approach', 'pulse', 'alpha', 'contact', 'colophon', 'institutions', 'data-security', 'accessibility', 'privacy', 'cookies', 'investors', 'brand-identity', 'credits'];
/** Canonical directory URLs work in Vite dev/preview and static multipage hosts. */
function directoryRoutes(): Plugin {
  const middleware = (request: { url?: string }, response: { writeHead: (status: number, headers: Record<string, string>) => void; end: () => void }, next: () => void) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const route = url.pathname.slice(1);
    if (['company', 'company/', 'company/index.html'].includes(route)) {
      response.writeHead(308, { Location: `/alpha/${url.search}` }); response.end(); return;
    }
    if (['products', 'products/', 'products/index.html'].includes(route)) {
      response.writeHead(308, { Location: `/pulse/${url.search}` }); response.end(); return;
    }
    if (['billing', 'billing/', 'billing/index.html'].includes(route)) {
      response.writeHead(308, { Location: '/contact/' }); response.end(); return;
    }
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
      // The frame is shared across *every* page, including the unchanged motion study.
      const pulse = ctx.path.startsWith('/pulse/') || (pulseStandalone && ctx.path.startsWith('/dashboard/'));
      const wave = '<svg class="alpha-wave" width="24" height="19" viewBox="0 0 26 18" aria-hidden="true"><path d="M0 9h5l3-6 4 13 4-14 3 7h7" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
      const destinations = [['Alpha','alpha'], ['Technology','technology'], ['Approach','approach']];
      if (pulse) destinations.push(['Pulse','pulse']);
      const links = destinations.map(([label, slug], index) => {
        const href = '/' + slug + '/';
        const current = ctx.path.startsWith(href) ? ' aria-current="page"' : '';
        return `<a href="${href}" aria-label="${label}"${current} data-index="0${index+1}">${slug==='pulse'?wave:''}<span>${label}</span></a>`;
      }).join('');
      const actions = pulse
        ? `<a data-session-link="login" href="/pulse/#login">Log in</a>
           <a data-session-link="register" class="alpha-action" href="/pulse/#register">Register free</a>`
        : `<a class="alpha-action" href="/pulse/">${wave}Pulse</a>`;
      const header = (previous: string) => {
        if (pulseStandalone && pulse) {
          const alphaOrigin = process.env.PULSE_ALPHA_ORIGIN?.trim() || '';
          if (alphaOrigin && !/^https:\/\/[^/?#]+\/?$/.test(alphaOrigin)) throw new Error('PULSE_ALPHA_ORIGIN must be an HTTPS origin');
          const alpha = alphaOrigin.replace(/\/$/, '');
          const accounts = process.env.PULSE_ACCOUNT_READY === '1';
          const accountActions = accounts ? `<a data-session-link="login" href="/#login">Log in</a>
              <a data-session-link="register" class="alpha-action" href="/#register">Register free</a>`
              : `<a class="alpha-action" href="/#indicators">Explore indicators</a>`;
          return `<header class="site-header alpha-header pulse-independent-header">
            <a href="/" class="alpha-lockup" aria-label="Pulse, home"><span>Pulse</span></a>
            <nav aria-label="Main"><a href="/#indicators"><span>Explore data</span></a><a href="/dashboard/"${ctx.path.startsWith('/dashboard/') ? ' aria-current="page"' : ''}><span>Dashboard</span></a>${alpha ? `<a href="${alpha}/" rel="noopener noreferrer"><span>Alpha</span></a>` : ""}</nav>
            <div class="alpha-actions">${accountActions}</div>
            <button type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><span aria-hidden="true"></span></button>
            <nav id="mobile-menu" aria-label="Mobile" hidden><a href="/#indicators">Explore data</a><a href="/dashboard/">Dashboard</a>${alpha ? `<a href="${alpha}/" rel="noopener noreferrer">Alpha</a>` : ""}
              ${accounts ? '<a data-session-link="login" href="/#login">Log in</a><a data-session-link="register" href="/#register">Register free</a>' : '<a href="/#indicators">Explore indicators</a>'}</nav>
          </header>`;
        }
        const logo = previous.match(/<a\b[^>]*href="\/"[^>]*>([\s\S]*?)<\/a>/)?.[1];
        if (!logo) throw new Error('Missing Alpha logo in ' + ctx.path);
        return `<header class="site-header alpha-header">
          <a href="/" class="alpha-lockup" aria-label="Alpha Digital Company, home">${logo}<span>Alpha</span><sup>Digital</sup></a>
          <nav aria-label="Main">${links}</nav>
          <div class="alpha-actions">${actions}</div>
          <button type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu"><span aria-hidden="true"></span></button>
          <nav id="mobile-menu" aria-label="Mobile" hidden>${links}</nav>
        </header>`;
      };
      const groups: [string, string[][]][] = [
        ['Explore', [['Alpha','alpha'],['Technology','technology'],['Approach','approach'],['Capabilities','capabilities']]],
        ['Resources', [['Institutions','institutions'],['Brand identity','brand-identity'],['Credits &amp; licenses','credits'],['Contact','contact']]],
        ['Trust', [['Data &amp; security','data-security'],['Accessibility','accessibility'],['Privacy policy','privacy'],['Cookie policy','cookies']]]
      ];
      const footer = pulseStandalone && pulse
        ? `<footer class="alpha-footer theme-dark pulse-independent-footer">
             <div class="alpha-directory"><nav aria-label="Footer">
             <div><h2>Pulse</h2><a href="/#indicators">Market indicators</a><a href="/dashboard/">Dashboard</a>${process.env.PULSE_ACCOUNT_READY === '1' ? '<a data-session-link="register" href="/#register">Create an account</a>' : ''}</div>
             <div><h2>Transparency</h2><p>Data sources are credited alongside the indicators.</p>
             ${process.env.PULSE_ALPHA_ORIGIN ? `<a href="${process.env.PULSE_ALPHA_ORIGIN.replace(/\/$/, '')}/credits/">Sources &amp; licenses</a><a href="${process.env.PULSE_ALPHA_ORIGIN.replace(/\/$/, '')}/privacy/">Privacy</a>` : ''}</div>
             </nav></div><div class="alpha-colophon"><span>© 2026 Pulse by Alpha</span>
             <a href="#alpha-top">Back to top ↑</a></div>
           </footer>`
        : `<footer class="alpha-footer theme-dark">
        <div class="alpha-directory">
          ${ctx.path === '/index.html' || ctx.path === '/' ? '' : `<div class="alpha-invitation">
            <p>Technology for<br>the real world<span>.</span></p>
            <a${pulse ? ' data-session-link="explore"' : ''} href="/pulse/">Explore Pulse free</a>
          </div>`}
          <nav aria-label="Footer">${groups.map(([name, items]) =>
            `<div><h2>${name}</h2>${items.map(([text,slug])=>`<a href="/${slug}/"${ctx.path.startsWith('/'+slug+'/') ? ' aria-current="page"' : ''}>${text}</a>`).join('')}</div>`).join('')}</nav>
        </div>
        <div class="alpha-signature"><canvas aria-hidden="true" data-effect-pending></canvas><span>Alpha</span></div>
        <div class="alpha-colophon"><span>© 2026 Alpha Digital Company</span><a href="#alpha-top">Back to top ↑</a></div>
      </footer>`;
      let out = html
        .replace(/<header\b[^>]*class="site-header\b[\s\S]*?<\/header>/, header)
        .replace(/<footer\b[^>]*class="theme-dark[^"]*"[\s\S]*?<\/footer>/, footer)
        .replace('<body>', '<body id="alpha-top">')
        .replaceAll('href="/company/', 'href="/alpha/');
      if (out.includes('<main id="main"') && !out.includes('href="#main"')) {
        out = out.replace('<header class="site-header alpha-header">', '<a class="alpha-skip" href="#main">Skip to content</a>$&');
      }
      if (/^\/(?:alpha|company)(?:\/index\.html|\/)?$/.test(ctx.path)) {
        out = out.replace('</head>', '<link rel="canonical" href="/alpha/"></head>');
      }
      if ((ctx.server && devAPI) || (pulseStandalone && pulse && process.env.PULSE_ACCOUNT_READY === '1')) out = out.replace('<head>', '<head><meta name="pulse-service" content="same-origin">');
      if (pulseStandalone && pulse) out = out.replaceAll('href="/pulse/#', 'href="/#');
      if (pulseStandalone && pulse && process.env.PULSE_ACCOUNT_READY !== '1') {
        out = out.replace(/<div class="pulse-membership theme-dark">[\s\S]*?<\/div>\s*<\/div>/, '');
      }
      if (pulseStandalone && ctx.path.startsWith('/pulse/') && out.includes('href="#indicators">Explore free data')) {
        out = out.replace('<section class="pulse-guide"', '<p class="pulse-actions"><a class="alpha-action" href="/dashboard/">Open the Pulse dashboard</a></p>\n  <section class="pulse-guide"');
      }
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
      const { observations } = JSON.parse(readFileSync(file, 'utf8')) as { observations: { geographyId: string; license?: { redistribution?: string } }[] };
      return JSON.stringify({ observations: observations.filter(o => o.geographyId === 'IT' && (!pulseStandalone || o.license?.redistribution !== 'restricted')) });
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
      // Match editions without publishing the publisher's file URL.
      source:r.license.attribution,sourceKey:createHash('sha256').update(r.sourceUrl).digest('hex')}))};
  });
}

// The developer launcher supplies a loopback port only after the real API responds.
const devAPI = process.env.ALPHA_DEV_API;
if (devAPI && !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(devAPI)) throw Error('Expected a loopback Pulse service');

export default defineConfig({
  define: { __PULSE_EXAMPLES__: JSON.stringify(publicExamples()), 'import.meta.env.VITE_PULSE_STANDALONE': JSON.stringify(pulseStandalone ? '1' : '0') },
  server: { fs: { allow: ['..'] }, proxy: devAPI ? { '^/api/': { target: devAPI, changeOrigin: false } } : undefined },
  appType: 'mpa', publicDir: false, plugins: [slimItalyData(), directoryRoutes(), criticalChrome(), pulseApiAssets(), basemapFiles()],
  build: { outDir: pulseStandalone ? 'dist-pulse' : 'dist', sourcemap: false, rollupOptions: {
    input: pulseStandalone ? {pulse: 'pulse/index.html', dashboard: 'dashboard/index.html'} : { home: 'index.html', legacyCompany: 'company/index.html', legacyProducts: 'products/index.html', legacyBilling: 'billing/index.html', engineering: 'engineering/index.html', cinematic: 'experiments/cinematic-hero/index.html', ...Object.fromEntries(pages.map(page => [page, `${page}/index.html`])) },
  } },
});

