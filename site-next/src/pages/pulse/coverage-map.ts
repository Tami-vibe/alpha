/** Coverage map: the start screen. Shows which countries and US states are ready to use, read from
 * /pulse/api/v1/coverage/ready.json, which the publish step writes from what is actually published, so this page
 * updates itself as places are finished. Shapes: world from the atlas (Natural Earth via world-atlas), US states from
 * Census TIGERweb (coverage/us-states.json). No map tiles, no third-party requests. */
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {worldCountries} from './atlas';
import {track} from '../../shared/tracking';

interface Ready { id: string; name: string; level: string; parentId?: string; sectors: string[]; areas: number; areaLabel: string }
const SECTOR_NAME: Record<string, string> = { auto: 'Automotive', overview: 'Overview' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderCoverageScreen(): string {
  return `<section class="pulse-cov" aria-labelledby="pulse-cov-title">
    <header class="pulse-cov__head">
      <h1 id="pulse-cov-title" class="pulse-ops__title" tabindex="-1">Coverage map</h1>
      <p class="pulse-cov__lead">Pulse shows marketing teams where their customers are.</p>
      <ol class="pulse-cov__steps"><li>Pick a place that is ready.</li><li>Pick an industry.</li><li>${import.meta.env?.VITE_PULSE_STANDALONE === '1' ? 'See the published people, vehicles and homes there.' : 'See the people, vehicles and homes there, and the local businesses that serve them.'}</li></ol>
      <p class="pulse-cov__note"><span class="pulse-cov__key" aria-hidden="true"></span>Ready to use<span class="pulse-cov__key pulse-cov__key--soon" aria-hidden="true"></span>Coming soon · Every number comes from an official source.</p>
    </header>
    <div class="pulse-cov__maps">
      <figure class="pulse-cov__panel"><figcaption>World</figcaption><div class="pulse-cov__map" data-cov-world role="img" aria-label="World map of ready countries"></div></figure>
      <figure class="pulse-cov__panel"><figcaption>United States</figcaption><div class="pulse-cov__map" data-cov-us role="img" aria-label="Map of ready US states"></div></figure>
    </div>
    <section class="pulse-cov__ready" aria-label="Ready to use"><h2>Ready to use</h2><ul data-cov-list><li class="pulse-cov__loading">Loading…</li></ul></section>
  </section>`;
}

/** open(id): select the place and show its first ready industry. Returns a cleanup function. */
export function mountCoverage(root: HTMLElement, open: (geoId: string, sector: string) => void): () => void {
  const host = root.querySelector<HTMLElement>('.pulse-cov');
  if (!host) return () => undefined;
  const maps: L.Map[] = [];
  let gone = false;
  const css = getComputedStyle(host), ready = css.getPropertyValue('--cov-ready').trim() || '#2a78d6',
    partial = css.getPropertyValue('--cov-partial').trim() || '#86b6ef', soon = css.getPropertyValue('--cov-soon').trim() || '#e3e6ea',
    edge = css.getPropertyValue('--cov-edge').trim() || '#ffffff';
  const base = (el: HTMLElement, bounds: L.LatLngBoundsExpression, credit: string) => {
    const map = L.map(el, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, dragging: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false, zoomSnap: 0.25 });
    map.attributionControl.setPrefix('').addAttribution(credit);
    map.fitBounds(bounds, { padding: [8, 8] });
    new ResizeObserver(() => { if (el.clientWidth) { map.invalidateSize(); map.fitBounds(bounds, { padding: [8, 8] }); } }).observe(el);
    maps.push(map); return map;
  };
  const go = (r: Ready) => { track('Pulse coverage', 'open', r.name); open(r.id, r.sectors[0]); };
  fetch('/pulse/api/v1/coverage/ready.json').then(r => r.json() as Promise<{ ready: Ready[] }>).then(async ({ ready: places }) => {
    if (gone) return;
    const byId = new Map(places.map(p => [p.id, p]));
    const statesReady = places.filter(p => p.parentId === 'US');
    // List: every ready place, plain words, one tap to open.
    host.querySelector('[data-cov-list]')!.innerHTML = places.map(p => `<li><button type="button" class="pulse-cov__item" data-cov-open="${esc(p.id)}">
      <span class="pulse-cov__dot" aria-hidden="true"></span><span class="pulse-cov__name">${esc(p.name)}${p.parentId === 'US' ? '<small>United States</small>' : ''}</span>
      <span class="pulse-cov__sectors">${p.sectors.map(s => `<span>${esc(SECTOR_NAME[s] ?? s)}</span>`).join('')}</span>
      <span class="pulse-cov__areas">${p.areas.toLocaleString('en-US')} ${esc(p.areaLabel)} ${import.meta.env?.VITE_PULSE_STANDALONE === '1' ? 'with published observations' : 'with business lists'}</span><span class="pulse-cov__go" aria-hidden="true">Open →</span></button></li>`).join('');
    host.querySelector('[data-cov-list]')!.addEventListener('click', e => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-cov-open]')?.dataset.covOpen; const r = id && byId.get(id); if (r) go(r);
    });
    // World: ready countries full colour; a country with some ready states in a lighter shade.
    const world = base(host.querySelector<HTMLElement>('[data-cov-world]')!, [[-48, -150], [72, 165]], 'Natural Earth');
    L.geoJSON(worldCountries() as GeoJSON.FeatureCollection, {
      style: f => { const iso = f?.properties?.iso; const full = iso && byId.has(iso), part = iso === 'US' && statesReady.length > 0;
        return { color: edge, weight: 0.6, fillColor: full ? ready : part ? partial : soon, fillOpacity: 1 }; },
      onEachFeature: (f, layer) => { const iso: string | undefined = f.properties?.iso, r = iso ? byId.get(iso) : undefined;
        layer.bindTooltip(r ? `<strong>${esc(r.name)}</strong><br>Ready: ${r.sectors.map(s => SECTOR_NAME[s] ?? s).join(', ')}` : iso === 'US' && statesReady.length ? `<strong>United States</strong><br>${statesReady.length} states ready` : `${esc(f.properties?.name ?? '')}<br>Coming soon`, { sticky: true });
        if (r) layer.on('click', () => go(r)); else if (iso === 'US' && statesReady.length) layer.on('click', () => host.querySelector('[data-cov-us]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); },
    }).addTo(world);
    // United States: lower 48 framed (Alaska and Hawaii stay in the list when ready).
    const states = await fetch('/pulse/api/v1/coverage/us-states.json').then(r => r.json() as Promise<GeoJSON.FeatureCollection>);
    if (gone) return;
    const us = base(host.querySelector<HTMLElement>('[data-cov-us]')!, [[24.4, -125], [49.5, -66.9]], 'Boundaries: U.S. Census Bureau');
    L.geoJSON(states, {
      style: f => { const on = byId.has(`US-${f?.properties?.STUSAB}`); return { color: edge, weight: 0.8, fillColor: on ? ready : soon, fillOpacity: 1, className: on ? 'pulse-cov__ready-shape' : '' }; },
      onEachFeature: (f, layer) => { const r = byId.get(`US-${f.properties?.STUSAB}`);
        layer.bindTooltip(r ? `<strong>${esc(r.name)}</strong><br>Ready: ${r.sectors.map(s => SECTOR_NAME[s] ?? s).join(', ')} · ${r.areas} ${esc(r.areaLabel)}` : `${esc(f.properties?.NAME ?? '')}<br>Coming soon`, { sticky: true });
        if (r) layer.on('click', () => go(r)); },
    }).addTo(us);
  }).catch(() => { const list = host.querySelector('[data-cov-list]'); if (list) list.innerHTML = '<li>The coverage list could not be loaded. Use the menu to open a place.</li>'; });
  return () => { gone = true; maps.forEach(m => m.remove()); };
}
