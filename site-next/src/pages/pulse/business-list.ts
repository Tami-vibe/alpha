/** Named car-service businesses for one province, opened from a "Car services" row.
 * Lists are built by scripts/pulse-italy-business-lists.py and loaded on demand, never bundled.
 * Simple mode shows Verified + Cross-checked only; Details mode can include Unverified places. */
interface Business {
  id: string; name: string; service: string; serviceLabel: string; subtype: string | null;
  comune: string; comuneId: string; lat: number | null; lon: number | null; address: string | null; postcode: string | null; phone: string | null; website: string | null; email: string | null;
  tier: 'verified' | 'crosschecked' | 'unverified';
  /** false: listed from an official register that publishes no contacts, so "not found online" is unknown, not a gap. */
  contactsChecked?: boolean;
  evidence: { sources: { dataset: string; license: string }[]; alsoOnOpenStreetMap: boolean; vat: string | null; viesName: string | null; viesCheckedAt: string | null };
}
interface BusinessList {
  province: string; generatedAt: string; note: string;
  sources: { name: string; use?: string; license?: string; attribution?: string; url?: string }[];
  coverage: Record<string, { listed: number; verified: number; crosschecked: number; registeredBusinesses: number | null }>;
  comuni?: { comuneId: string; comune: string; cars: number | null; motorcycles?: number | null; places: Record<string, number> }[];
  businesses: Business[];
  /** Country wording and sources; Italy lists omit it and use ITALY_AREA. */
  area?: Partial<Area>;
}
interface Area { unit: string; mechanic: string; fleetLabel: string; fleetNoun: string; fleetSource: string; registerLabel: string; outlines: string | null; verifiedHint: string;
  /** US finder: ZIP points file and the self-hosted street-map file name. */ zips?: string; basemap?: string }
type Origin = { lat: number; lon: number; label: string };
import {GEO_NODES} from '../../pulse/data-platform/schemas/hierarchy';
import {track} from '../../shared/tracking';
import {numberLocale} from './financial-model';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cache = new Map<string, Promise<BusinessList>>();
const TIER = { verified: 'Verified', crosschecked: 'Cross-checked', unverified: 'Unverified' } as const;
const TIER_RANK = { verified: 0, crosschecked: 1, unverified: 2 } as const;
const TIER_HINT = {
  verified: 'The VAT number on this business’s website is active in the EU VIES register and matches its name.',
  crosschecked: 'At least two independent sources agree this place exists and is open.',
  unverified: 'Found in one source only. Not checked.',
} as const;

function load(provinceId: string): Promise<BusinessList> {
  let p = cache.get(provinceId);
  if (!p) {
    p = fetch(`/pulse/api/v1/business-lists/${encodeURIComponent(provinceId)}.json`).then(r => { if (!r.ok) throw new Error('No list'); return r.json() as Promise<BusinessList>; });
    p.catch(() => cache.delete(provinceId));
    cache.set(provinceId, p);
  }
  return p;
}
function safeUrl(u: string): string | null {
  try { const url = new URL(u); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null; } catch { return null; }
}
/** Google Maps directions from the user's current location (https://developers.google.com/maps/documentation/urls/get-started). */
const ITALY_AREA: Area = { unit: 'comune', mechanic: '953110', fleetLabel: 'Registered cars', fleetNoun: 'cars', fleetSource: 'ACI Autoritratto 2025',
  registerLabel: 'registered businesses (Chamber of Commerce)', outlines: null, verifiedHint: TIER_HINT.verified };
const areaOf = (l: BusinessList): Area => ({ ...ITALY_AREA, ...l.area });
/** Directions hand-off: the driver picks the app; only the shop's position is passed, and only when they tap. Official URL formats:
 * Google https://developers.google.com/maps/documentation/urls/get-started · Apple https://developer.apple.com/documentation/mapkit/unified-map-urls · Waze https://developers.google.com/waze/deeplinks */
const directions = (b: Business) => (b.lat != null && b.lon != null ? `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lon}` : null);
const dirLink = (b: Business) => b.lat == null || b.lon == null ? '' : `<details class="pulse-biz__dir"><summary>Directions</summary><span class="pulse-biz__dir-menu"><small>Opens outside Pulse</small>
  <a href="${directions(b)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a><a href="https://maps.apple.com/directions?destination=${b.lat},${b.lon}&amp;mode=driving" target="_blank" rel="noopener noreferrer">Apple Maps ↗</a><a href="https://waze.com/ul?ll=${b.lat},${b.lon}&amp;navigate=yes" target="_blank" rel="noopener noreferrer">Waze ↗</a></span></details>`;
/** Claim: the owner confirms or fixes the listing via the contact form (ownership is checked by hand, see docs/MARKETING.md). */
const claimUrl = (b: Business) => `/contact/?${new URLSearchParams({ topic: 'claim', listing: b.id, name: b.name, comune: b.comune })}`;
/** Great-circle distance in km (haversine). */
function km(a: Business, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180, dLat = (b.lat - a.lat!) * r, dLon = (b.lon - a.lon!) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat! * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** Area insights for one business: what an owner needs to judge their local market. Checked places only (verified or
 * cross-checked), counted inside the loaded area; registered cars are ACI official counts for the comune. */
function insightsHtml(b: Business, all: Business[], comuni: { comuneId: string; cars: number | null; places: Record<string, number> }[], area: string, a: Area): string {
  const fmt = (n: number) => Math.round(n).toLocaleString(numberLocale());
  const rivals = b.lat == null ? [] : all.filter(o => o.id !== b.id && o.service === b.service && o.tier !== 'unverified' && o.lat != null)
    .map(o => ({ o, d: km(b, { lat: o.lat!, lon: o.lon! }) })).sort((x, y) => x.d - y.d);
  const within = (d: number) => rivals.filter(r => r.d <= d).length;
  const c = comuni.find(x => x.comuneId === b.comuneId), mech = c?.places[a.mechanic] ?? 0;
  const gaps = missing(b);
  return `<div class="pulse-biz__top"><div><p class="pulse-sx__eyebrow">Area insights</p><h2>${esc(b.name)}</h2><p class="pulse-biz__where">${esc(b.serviceLabel)} · ${esc(b.comune)}</p></div><button type="button" class="pulse-biz__close" data-close aria-label="Close insights">×</button></div>
    <div class="pulse-biz__body"><dl class="pulse-biz__stats">
      <div><dt>Similar places within 2 km</dt><dd>${b.lat == null ? '—' : within(2)}</dd></div>
      <div><dt>Within 5 km</dt><dd>${b.lat == null ? '—' : within(5)}</dd></div>
      <div><dt>Within 10 km</dt><dd>${b.lat == null ? '—' : within(10)}</dd></div>
      <div><dt>${esc(a.fleetLabel)} in ${esc(b.comune)}</dt><dd>${c?.cars != null ? fmt(c.cars) : '—'}</dd></div>
      <div><dt>${esc(a.fleetNoun[0].toUpperCase() + a.fleetNoun.slice(1))} per checked mechanic</dt><dd>${c?.cars != null && c.cars >= 2000 ? (mech ? fmt(c.cars / mech) : 'No mechanic listed') : '—'}</dd></div>
    </dl>
    ${rivals.length ? `<h3 class="pulse-biz__h3">Nearest similar places</h3><ul class="pulse-biz__near">${rivals.slice(0, 3).map(r => `<li><span>${esc(r.o.name)}</span><span>${r.d.toFixed(1)} km</span></li>`).join('')}</ul>` : ''}
    <h3 class="pulse-biz__h3">Found online</h3><p>${b.contactsChecked === false ? 'This listing comes from an official licence register, which does not publish phone, website or email.' : gaps.length ? `Customers cannot find this business's ${gaps.join(', ')}. Adding ${gaps.length > 1 ? 'them' : 'it'} helps drivers choose you.` : 'Phone, website and email are all published.'}</p>
    <p class="pulse-biz__note">Counts include verified and cross-checked places listed in ${esc(area)} only, so places just across its border are not counted. ${esc(a.fleetNoun[0].toUpperCase() + a.fleetNoun.slice(1))}: ${esc(a.fleetSource)}.</p>
    <a class="pulse-biz__claim" href="${esc(claimUrl(b))}">Is this your business? Claim it to correct or complete it</a></div>`;
}
/** "Get found" gaps: contact channels a customer cannot find for this business (as published in the sources). */
const missing = (b: Business) => b.contactsChecked === false ? [] : [!b.phone && 'phone', !(b.website && safeUrl(b.website)) && 'website', !b.email && 'email'].filter(Boolean) as string[];

function item(b: Business, a: Area): string {
  const web = b.website ? safeUrl(b.website) : null;
  const host = web ? new URL(web).hostname.replace(/^www\./, '') : '';
  const where = [b.address, b.comune].filter(Boolean).join(' · ');
  return `<li class="pulse-biz__item" data-id="${esc(b.id)}" data-tier="${b.tier}" data-name="${esc((b.name + ' ' + b.comune).toLowerCase())}">
    <div class="pulse-biz__head"><span class="pulse-biz__num" hidden></span><strong>${esc(b.name)}</strong><span class="pulse-biz__dist" title="Straight-line distance" hidden></span><span class="pulse-biz__badge" data-tier="${b.tier}" title="${esc(b.tier === 'verified' ? a.verifiedHint : TIER_HINT[b.tier])}">${TIER[b.tier]}</span></div>
    <p class="pulse-biz__where">${esc(where)}${b.subtype ? ` · <span class="pulse-biz__sub">${esc(b.subtype)}</span>` : ''}</p>
    <p class="pulse-biz__contact">${b.phone ? `<a href="tel:${esc(b.phone.replace(/\s/g, ''))}">${esc(b.phone)}</a>` : ''}${web ? `<a href="${esc(web)}" target="_blank" rel="noopener noreferrer nofollow">${esc(host)} ↗</a>` : ''}${b.email ? `<a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ''}${!b.phone && !web && !b.email ? `<span>${b.contactsChecked === false ? 'Contacts not published in the licence register' : 'No public contact listed'}</span>` : ''}${dirLink(b)}</p>
    ${missing(b).length ? `<p class="pulse-biz__gap" data-tech>Not found online: ${missing(b).join(', ')}</p>` : ''}
    <p class="pulse-biz__actions"><button type="button" class="pulse-biz__more" data-insights="${esc(b.id)}">Area insights</button><a class="pulse-biz__claim" href="${esc(claimUrl(b))}">Is this your business? Claim it</a></p>
    <p class="pulse-biz__proof" data-tech>${b.evidence.vat ? `VAT ${esc(b.evidence.vat)} · VIES: ${esc(b.evidence.viesName ?? '')} · checked ${esc((b.evidence.viesCheckedAt ?? '').slice(0, 10))} · ` : ''}Sources: ${esc([...new Set(b.evidence.sources.map(s => s.dataset))].join(', '))}${b.evidence.alsoOnOpenStreetMap ? ', OpenStreetMap' : ''}</p>
  </li>`;
}

/** A province loads its own list; a region merges the lists of its provinces that have one (missing files are skipped). */
function loadArea(geoId: string): Promise<BusinessList> {
  const node = GEO_NODES.find(n => n.id === geoId);
  if (node?.level !== 'admin1') return load(geoId);
  const ids = GEO_NODES.filter(n => n.parentId === geoId && n.level === 'admin2' && !n.historical).map(n => n.id);
  return Promise.allSettled(ids.map(load)).then(results => {
    const lists = results.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []));
    if (!lists.length) throw new Error('No list');
    const coverage: BusinessList['coverage'] = {};
    for (const l of lists) for (const [code, c] of Object.entries(l.coverage)) {
      const t = (coverage[code] ??= { listed: 0, verified: 0, crosschecked: 0, registeredBusinesses: null });
      t.listed += c.listed; t.verified += c.verified; t.crosschecked += c.crosschecked;
      if (c.registeredBusinesses != null) t.registeredBusinesses = (t.registeredBusinesses ?? 0) + c.registeredBusinesses;
    }
    return { ...lists[0], province: node.name, generatedAt: lists.map(l => l.generatedAt).sort()[0], coverage, comuni: lists.flatMap(l => l.comuni ?? []), businesses: lists.flatMap(l => l.businesses).sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier]) }; // verified first across the merged areas (stable within a tier)
  });
}

export function openBusinessList(host: HTMLElement, provinceId: string, place: string, service: string, label: string): void {
  host.querySelector('dialog.pulse-biz')?.remove();
  if (import.meta.env?.VITE_PULSE_STANDALONE === '1') {
    const dialog = document.createElement('dialog');
    dialog.className = 'pulse-biz';
    dialog.setAttribute('aria-label', `${label} in ${place}`);
    dialog.innerHTML = `<div class="pulse-biz__top"><div><p class="pulse-sx__eyebrow">${esc(place)}</p><h2>${esc(label)}</h2></div><button type="button" class="pulse-biz__close" data-close-private>Close</button></div><div class="pulse-biz__body"><p role="status">Business contact lists are not published on this public dashboard.</p></div>`;
    host.append(dialog);
    dialog.showModal();
    dialog.querySelector('[data-close-private]')!.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    return;
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'pulse-biz';
  dialog.setAttribute('aria-label', `${label} in ${place}`);
  dialog.innerHTML = `<div class="pulse-biz__top"><div><p class="pulse-sx__eyebrow">${esc(place)}</p><h2>${esc(label)}</h2></div><button type="button" class="pulse-biz__close" aria-label="Close list">×</button></div><div class="pulse-biz__body"><p class="pulse-biz__loading" role="status">Loading businesses…</p></div>`;
  host.append(dialog);
  dialog.showModal();
  const close = () => dialog.close();
  dialog.querySelector('.pulse-biz__close')!.addEventListener('click', close);
  dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
  dialog.addEventListener('close', () => dialog.remove());
  const body = dialog.querySelector<HTMLElement>('.pulse-biz__body')!;
  // Usage counts only: area + service, never the business or the person (see src/shared/tracking.ts).
  const where = `${place} · ${label}`;
  track('Pulse businesses', 'list_open', where);
  dialog.addEventListener('click', e => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    const href = a.getAttribute('href') ?? '';
    track('Pulse businesses', href.startsWith('tel:') ? 'call' : /maps\/dir|maps\.apple|waze\.com/.test(href) ? 'directions' : href.startsWith('mailto:') ? 'email' : a.matches('.pulse-biz__claim') ? 'claim' : 'website', where);
  });
  loadArea(provinceId).then(list => {
    const a = areaOf(list), rows = list.businesses.filter(b => b.service === service);
    dialog.addEventListener('click', e => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-insights]')?.dataset.insights, b = id && list.businesses.find(x => x.id === id);
      if (!b) return;
      track('Pulse businesses', 'insights_open', where);
      const card = document.createElement('dialog');
      card.className = 'pulse-biz pulse-biz--insight';
      card.innerHTML = insightsHtml(b, list.businesses, list.comuni ?? [], place, a);
      dialog.append(card); card.showModal();
      card.addEventListener('click', ev => { if (ev.target === card || (ev.target as HTMLElement).closest('[data-close]')) card.close(); });
      card.addEventListener('close', () => card.remove());
    });
    const cov = list.coverage[service];
    const shown = rows.filter(b => b.tier !== 'unverified').length;
    const noSite = rows.filter(b => b.tier !== 'unverified' && missing(b).includes('website')).length;
    const finder = a.zips ? `<form class="pulse-biz__locate" data-locate><label for="pulse-biz-where">Where is your car?</label><div><input id="pulse-biz-where" data-where inputmode="numeric" autocomplete="postal-code" maxlength="5" placeholder="ZIP code"><button type="submit">Find closest</button><button type="button" class="pulse-biz__view" data-near-me>Use my location</button></div><p class="pulse-biz__locnote" data-locate-note role="status">Your location stays on this device. It is never sent or saved.</p></form>` : '';
    body.innerHTML = `${finder}<p class="pulse-biz__summary"><strong>${shown}</strong> verified or cross-checked places${cov?.registeredBusinesses != null ? ` · ${cov.registeredBusinesses} ${esc(a.registerLabel)}` : ''}${noSite ? `<br><span class="pulse-biz__gap" data-tech>${noSite} of them have no website customers can find.</span>` : ''}</p>
      <div class="pulse-biz__tools"><input type="search" placeholder="Search name or ${esc(a.unit)}" aria-label="Search businesses"><label data-tech><input type="checkbox" data-include-unverified> Include ${rows.length - shown} unverified</label><button type="button" class="pulse-biz__view" data-map-toggle aria-pressed="false">Map</button></div>
      <div data-biz-map hidden><div class="pulse-biz__mapbox"><div class="pulse-biz__maptools"><div class="pulse-biz__mode" data-map-mode role="group" aria-label="Map view"><button type="button" data-mode="places" aria-pressed="true">Places</button><button type="button" data-mode="opportunity" aria-pressed="false">For business owners</button></div><input class="pulse-biz__find" type="search" list="pulse-biz-comuni" placeholder="Find a ${esc(a.unit)}" aria-label="Find a ${esc(a.unit)} on the map" data-map-find><datalist id="pulse-biz-comuni"></datalist><button type="button" class="pulse-biz__view" data-map-near>Near me</button><button type="button" class="pulse-biz__full" data-map-full aria-pressed="false">Full screen</button><details class="pulse-biz__types"><summary>Other services on the map</summary><div class="pulse-biz__chips" data-map-chips role="group" aria-label="Types of service on the map"></div></details></div><p class="pulse-biz__mapnote" data-map-note role="status" hidden></p><div class="pulse-biz__map"></div><p class="pulse-biz__legend" data-map-legend></p></div></div>
      <ul class="pulse-biz__list">${rows.map(b => item(b, a)).join('') || '<li class="pulse-biz__empty">No places listed for this service yet.</li>'}</ul>
      <p class="pulse-biz__note">${esc(list.note)} Contacts are as published by each business. Correct or remove a listing via the contact page.</p>
      <p class="pulse-biz__sources">Sources: ${list.sources.map(s => s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>` : esc(s.name)).join(' · ')}${list.sources.filter(s => s.attribution).map(s => ` · ${esc(s.attribution!)}`).join('')} · Built ${esc(list.generatedAt.slice(0, 10))}</p>`;
    const items = [...body.querySelectorAll<HTMLElement>('.pulse-biz__item')];
    const search = body.querySelector<HTMLInputElement>('input[type="search"]')!;
    const toggle = body.querySelector<HTMLInputElement>('[data-include-unverified]')!;
    let drawMap: (() => void) | null = null, origin: Origin | null = null;
    const byId = new Map(rows.map(b => [b.id, b])), ul = body.querySelector<HTMLElement>('.pulse-biz__list')!;
    const away = (li: HTMLElement) => { const b = byId.get(li.dataset.id!); return origin && b?.lat != null ? km(b, origin) : Infinity; };
    const dist = (k: number) => a.zips ? `${(k * 0.621371).toFixed(k * 0.621371 < 10 ? 1 : 0)} mi` : `${k.toFixed(k < 10 ? 1 : 0)} km`;
    /** With a location: closest first, distance on every place, the 10 nearest numbered (the map uses the same numbers). */
    const order = () => {
      if (!origin) return;
      const sorted = [...items].sort((x, y) => away(x) - away(y)); let n = 0;
      for (const li of sorted) {
        ul.append(li); const d = away(li), num = li.querySelector<HTMLElement>('.pulse-biz__num')!, tag = li.querySelector<HTMLElement>('.pulse-biz__dist')!;
        tag.hidden = !Number.isFinite(d); tag.textContent = Number.isFinite(d) ? dist(d) : '';
        num.hidden = li.hidden || n >= 10 || !Number.isFinite(d); if (!num.hidden) num.textContent = String(++n);
      }
    };
    const apply = () => { const q = search.value.trim().toLowerCase(); items.forEach(li => { li.hidden = (li.dataset.tier === 'unverified' && !toggle.checked) || (!!q && !li.dataset.name!.includes(q)); }); order(); drawMap?.(); };
    const note = body.querySelector<HTMLElement>('[data-locate-note]');
    const setOrigin = (o: Origin) => { origin = o; if (note) note.textContent = `Closest to ${o.label} first. Distances are straight-line. Your location is not saved.`; track('Pulse businesses', 'finder_locate', where); apply(); };
    let zipPoints: Promise<Record<string, [number, number, string]>> | null = null;
    body.querySelector<HTMLFormElement>('[data-locate]')?.addEventListener('submit', async e => {
      e.preventDefault(); const zip = body.querySelector<HTMLInputElement>('[data-where]')!.value.trim();
      if (!/^\d{5}$/.test(zip)) { note!.textContent = 'Type a 5-digit ZIP code.'; return; }
      zipPoints ??= fetch(a.zips!).then(r => r.ok ? r.json() : {});
      const z = (await zipPoints)[zip];
      if (z) setOrigin({ lat: z[0], lon: z[1], label: `ZIP ${zip}` }); else note!.textContent = `ZIP ${zip} is not in ${place}. Open the right state or county, or use your location.`;
    });
    body.querySelector('[data-near-me]')?.addEventListener('click', () => {
      if (!navigator.geolocation) { note!.textContent = 'This browser cannot share your location. Type a ZIP code instead.'; return; }
      note!.textContent = 'Finding your location…';
      navigator.geolocation.getCurrentPosition(pos => setOrigin({ lat: pos.coords.latitude, lon: pos.coords.longitude, label: 'you' }),
        () => { note!.textContent = 'Location not shared. You can type a ZIP code instead.'; }, { timeout: 10000, maximumAge: 600000 });
    });
    search.addEventListener('input', apply); toggle.addEventListener('change', apply); apply();
    const mapBtn = body.querySelector<HTMLButtonElement>('[data-map-toggle]')!, mapEl = body.querySelector<HTMLElement>('[data-biz-map]')!;
    mapBtn.addEventListener('click', async () => {
      const on = mapBtn.getAttribute('aria-pressed') !== 'true';
      mapBtn.setAttribute('aria-pressed', String(on)); mapBtn.textContent = on ? 'List' : 'Map';
      if (on) track('Pulse businesses', 'map_open', where);
      mapEl.hidden = !on; body.querySelector<HTMLElement>('.pulse-biz__list')!.hidden = on;
      if (on && !drawMap) drawMap = await mountMap(mapEl.querySelector<HTMLElement>('.pulse-biz__mapbox')!, list.businesses, service, () => ({ q: search.value.trim(), unverified: toggle.checked, origin }), list.comuni ?? [], a, list.sources);
      drawMap?.();
    });
    const fullBtn = body.querySelector<HTMLButtonElement>('[data-map-full]')!;
    fullBtn.addEventListener('click', () => {
      const full = fullBtn.closest('.pulse-biz__mapbox')!.classList.toggle('is-full');
      if (full) track('Pulse businesses', 'map_fullscreen', where);
      fullBtn.setAttribute('aria-pressed', String(full)); fullBtn.textContent = full ? 'Exit full screen' : 'Full screen';
    });
  }).catch(() => { body.innerHTML = '<p role="status">Named lists are not available for this area yet. The counts above remain the official figures.</p>'; });
}

/** Map palette (dataviz reference palette). A dot map can only keep 3 categorical hues apart for colour-blind readers,
 * so at most 3 service types are shown at once; each keeps its slot while selected (colour follows the entity). */
const SLOTS = ['#2a78d6', '#eb6834', '#1baf7a'] as const;
const INK = '#1d2129';
/** Opportunity: cars per listed mechanic, one-hue blue ramp (steps 250-700), ordinal classes. */
const OPP = [
  { max: 500, color: '#86b6ef', label: 'Under 500' }, { max: 1000, color: '#3987e5', label: '500–1,000' },
  { max: 2000, color: '#256abf', label: '1,000–2,000' }, { max: Infinity, color: '#184f95', label: 'Over 2,000' },
] as const;
const NONE_LISTED = '#0d366b', TOO_SMALL = '#eef0f3', MIN_CARS = 2000;
type MapFilter = () => { q: string; unverified: boolean; origin?: Origin | null };
type Comune = NonNullable<BusinessList['comuni']>[number];

/** Map view: ISTAT comune outlines + clustered places (no basemap tiles yet, no API key, no third-party requests).
 * Leaflet and the cluster add-on load only when the map is opened. Returns a redraw function for the list filters. */
async function mountMap(box: HTMLElement, all: Business[], first: string, filter: MapFilter, comuni: Comune[], a: Area, sources: BusinessList['sources'] = []): Promise<() => void> {
  const [{default: L}] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css'), import('leaflet.markercluster/dist/MarkerCluster.css')]);
  (window as unknown as { L: typeof L }).L = L; // the add-on extends the global Leaflet object
  await import('leaflet.markercluster');
  const el = box.querySelector<HTMLElement>('.pulse-biz__map')!, chipsEl = box.querySelector<HTMLElement>('[data-map-chips]')!, legend = box.querySelector<HTMLElement>('[data-map-legend]')!;
  const map = L.map(el, { preferCanvas: true, zoomSnap: 0.5, zoomControl: false, minZoom: 5, maxZoom: 18 }); // clustering needs a max zoom (no tile layer sets one)
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  // US credits name the registers this list actually uses (each list file carries its own sources).
  const registers = sources.map(s => s.name.split(' — ')[0]).filter(n => !/Overture|OpenStreetMap|Census|TIGER/i.test(n));
  map.attributionControl.setPrefix('').addAttribution(a.outlines ? esc(`Boundaries: U.S. Census Bureau · Places: Overture Maps, OpenStreetMap${registers.length ? `, ${[...new Set(registers)].join(', ')}` : ''} · Vehicles: ${a.fleetSource}`) : 'Boundaries: ISTAT 2026 · Places: Overture Maps, OpenStreetMap · Cars: ACI 2025');
  // Self-hosted streets and place names (Protomaps build of OpenStreetMap). No API key, no third-party requests.
  // One file per area (italy, us-ny, us-tx…). Dev serves ~/tools/pmtiles; production reads VITE_BASEMAP_BASE (folder on our storage),
  // or the older single-file VITE_BASEMAP_URL for Italy. Without either the map still works, with outlines only.
  const mapName = a.basemap ?? 'italy', env = import.meta.env ?? {};
  const basemap = String(env.DEV ? `/basemap/${mapName}.pmtiles` : env.VITE_BASEMAP_BASE ? `${String(env.VITE_BASEMAP_BASE).replace(/\/$/, '')}/${mapName}.pmtiles` : mapName === 'italy' ? env.VITE_BASEMAP_URL ?? '' : '');
  if (/^(\/basemap\/[a-z0-9-]+\.pmtiles|https:\/\/[^\s"'<>]+\.pmtiles)$/.test(basemap)) {
    const [{ leafletLayer, paintRules, labelRules }, { namedFlavor }] = await Promise.all([import('protomaps-leaflet'), import('@protomaps/basemaps')]);
    // Official 'light' style, but with the background set to its water colour: the Italy extract omits open-sea tiles,
    // and a named flavor always paints its grey background (#cccccc) there.
    const style = { ...namedFlavor('light') }; style.background = style.water;
    leafletLayer({ url: basemap, paintRules: paintRules(style), labelRules: labelRules(style, a.basemap ? 'en' : 'it'), backgroundColor: style.water, maxDataZoom: 14,
      attribution: '<a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a> © <a href="https://openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
  }
  const byComune = new Map(comuni.map(c => [c.comuneId, c]));
  const ratio = (c?: Comune) => (c && (c.cars ?? 0) >= MIN_CARS ? (c.places[a.mechanic] ? c.cars! / c.places[a.mechanic] : null) : undefined);
  const oppColor = (c?: Comune) => { const r = ratio(c); return r === undefined ? TOO_SMALL : r === null ? NONE_LISTED : OPP.find(o => r < o.max)!.color; };
  const fmt = (n: number) => Math.round(n).toLocaleString(numberLocale());
  let mode: 'places' | 'opportunity' = 'places';
  const paths = a.outlines && /^\/pulse\/api\/v1\/business-lists\/US-[A-Z]{2}-counties\.json$/.test(a.outlines) ? [a.outlines]
    : [...new Set(all.map(b => GEO_NODES.find(n => n.id === b.comuneId)?.boundary?.path).filter((p): p is string => !!p && /^\/pulse\/api\/v1\/boundaries\/IT\/[a-z0-9-]+\.json$/.test(p)))];
  const outlines = L.featureGroup().addTo(map);
  const byName = new Map<string, L.Layer & { getBounds(): L.LatLngBounds }>();
  for (const o of await Promise.allSettled(paths.map(p => fetch(p).then(r => (r.ok ? r.json() : Promise.reject())))))
    if (o.status === 'fulfilled') L.geoJSON(o.value, {
      filter: f => !comuni.length || byComune.has(f.properties?.geographyId),
      onEachFeature: (f, layer) => { byName.set(String(f.properties?.NAME ?? '').toLowerCase(), layer as L.Polygon); layer.bindTooltip(() => {
        const c = byComune.get(f.properties?.geographyId), name = esc(String(f.properties?.NAME ?? ''));
        if (mode === 'places' || !c) return name;
        const r = ratio(c);
        return `<strong>${name}</strong><br>${fmt(c.cars ?? 0)} ${a.fleetNoun} · ${c.places[a.mechanic] ?? 0} checked mechanics<br>${r === undefined ? `Fewer than 2,000 ${a.fleetNoun}: not ranked` : r === null ? 'No checked mechanic listed' : `${fmt(r)} ${a.fleetNoun} per mechanic`}`;
      }, { sticky: true }); },
    }).addTo(outlines);
  const paint = () => outlines.eachLayer(g => (g as L.GeoJSON).setStyle(f => mode === 'places'
    ? { color: '#6b7280', weight: 0.8, fillColor: TOO_SMALL, fillOpacity: 0, opacity: 0.6 }
    : { color: '#ffffff', weight: 0.8, fillColor: oppColor(byComune.get(f?.properties?.geographyId)), fillOpacity: 0.7 }));

  const services = [...new Map(all.map(b => [b.service, b.serviceLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const picked: (string | null)[] = [first, null, null]; // slot index = colour; freeing a slot never repaints the others
  const clusters = L.markerClusterGroup({ chunkedLoading: true, showCoverageOnHover: false, maxClusterRadius: 48, disableClusteringAtZoom: 16,
    iconCreateFunction: c => L.divIcon({ html: `<span>${c.getChildCount()}</span>`, className: 'pulse-biz__cluster', iconSize: [36, 36] }) }).addTo(map);
  const plain = L.layerGroup().addTo(map);
  const visible = () => { const f = filter(), q = f.q.toLowerCase(); return all.filter(b => b.lat != null && b.lon != null && (f.unverified || b.tier !== 'unverified') && (!q || `${b.name} ${b.comune}`.toLowerCase().includes(q))); };
  const popup = (b: Business) => `<strong>${esc(b.name)}</strong><br>${esc(b.serviceLabel)}${b.subtype ? ` · ${esc(b.subtype)}` : ''}<br>${esc([b.address, b.comune].filter(Boolean).join(' · '))}<br>${TIER[b.tier]}<p class="pulse-biz__pop">${b.phone ? `<a href="tel:${esc(b.phone)}">Call</a>` : ''}${dirLink(b)}<button type="button" class="pulse-biz__more" data-insights="${esc(b.id)}">Area insights</button></p><a class="pulse-biz__claim" href="${esc(claimUrl(b))}">Is this your business? Claim it</a>`;

  const chips = () => {
    const counts = new Map<string, number>(); for (const b of visible()) counts.set(b.service, (counts.get(b.service) ?? 0) + 1);
    const full = picked.every(Boolean);
    chipsEl.innerHTML = services.map(([code, label]) => { const slot = picked.indexOf(code);
      return `<button type="button" class="pulse-biz__chip" data-service="${esc(code)}" aria-pressed="${slot >= 0}"${slot < 0 && full ? ' disabled title="Pick up to 3 types at once"' : ''}>${slot >= 0 ? `<i style="background:${SLOTS[slot]}"></i>` : ''}${esc(label)} <span>${counts.get(code) ?? 0}</span></button>`; }).join('');
  };
  chipsEl.addEventListener('click', e => {
    const code = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-service]')?.dataset.service; if (!code) return;
    const at = picked.indexOf(code);
    if (at >= 0) { if (picked.filter(Boolean).length > 1) picked[at] = null; } else { const free = picked.indexOf(null); if (free >= 0) picked[free] = code; }
    track('Pulse businesses', 'map_filter', code); draw(true);
  });
  box.querySelector('[data-map-mode]')!.addEventListener('click', e => {
    const m = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-mode]')?.dataset.mode as typeof mode | undefined; if (!m || m === mode) return;
    mode = m; box.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    if (mode === 'opportunity') track('Pulse businesses', 'map_opportunity', first); draw(false);
  });

  const draw = (refit: boolean) => {
    paint(); clusters.clearLayers(); plain.clearLayers();
    const shown = visible();
    const origin = filter().origin;
    // With a location: the 10 closest of the chosen service get numbered pins (same numbers as the list) and the map frames them.
    const nearest = origin && mode === 'places' ? shown.filter(b => b.service === first).map(b => ({ b, d: km(b, origin) })).sort((x, y) => x.d - y.d).slice(0, 10) : [];
    const numbered = new Set(nearest.map(n => n.b.id));
    if (origin) L.marker([origin.lat, origin.lon], { icon: L.divIcon({ className: 'pulse-biz__you', html: '<span>You</span>', iconSize: [44, 24] }), interactive: false, zIndexOffset: 1000 }).addTo(plain);
    nearest.forEach(({ b }, i) => L.marker([b.lat!, b.lon!], { icon: L.divIcon({ className: `pulse-biz__pin${b.tier === 'verified' ? ' is-verified' : ''}`, html: `<span>${i + 1}</span>`, iconSize: [28, 28] }), zIndexOffset: 500 - i })
      .bindPopup(popup(b)).addTo(plain));
    if (mode === 'places') {
      // With a location the map shows only the numbered closest places, so drivers see one clear answer.
      const layers = origin ? [] : shown.filter(b => picked.includes(b.service) && !numbered.has(b.id)).map(b => { const c = SLOTS[picked.indexOf(b.service)];
        const style = b.tier === 'verified' ? { color: INK, weight: 2.5, fillColor: c, fillOpacity: 1 } : b.tier === 'crosschecked' ? { color: '#fff', weight: 1.5, fillColor: c, fillOpacity: 1 } : { color: c, weight: 2, fillColor: '#fff', fillOpacity: 1 };
        return L.circleMarker([b.lat!, b.lon!], { radius: 6, ...style }).bindPopup(popup(b)); });
      clusters.addLayers(layers);
      legend.innerHTML = origin ? `<span class="pulse-biz__legend-note">Numbers match the list: 1 is closest to ${esc(origin.label === 'you' ? 'you' : origin.label)}. Dark pins are verified.</span>` : `<span class="pulse-biz__ring" data-ring="verified">Verified</span><span class="pulse-biz__ring" data-ring="crosschecked">Cross-checked</span><span class="pulse-biz__ring" data-ring="unverified" data-tech>Unverified</span><span class="pulse-biz__legend-note">Numbers show how many places are grouped together. Zoom in to see each one.</span>`;
      chips(); chipsEl.hidden = false;
    } else {
      for (const b of shown.filter(b => b.service === a.mechanic)) L.circleMarker([b.lat!, b.lon!], { radius: 3, weight: 1, color: '#fff', fillColor: INK, fillOpacity: 1 }).bindPopup(popup(b)).addTo(plain);
      legend.innerHTML = `<span class="pulse-biz__legend-title">${esc(a.fleetLabel)} per listed mechanic</span>${OPP.map(o => `<span class="pulse-biz__swatch"><i style="background:${o.color}"></i>${o.label}</span>`).join('')}<span class="pulse-biz__swatch"><i style="background:${NONE_LISTED}"></i>No mechanic listed</span><span class="pulse-biz__swatch"><i style="background:${TOO_SMALL}"></i>Fewer than 2,000 ${a.fleetNoun}</span><span class="pulse-biz__legend-note">Dark areas have many drivers and few garages listed. Black dots are mechanics. Hover a ${a.unit} for its numbers.</span>`;
      chipsEl.hidden = true;
    }
    const pts = nearest.length ? [[origin!.lat, origin!.lon] as [number, number], ...nearest.map(n => [n.b.lat!, n.b.lon!] as [number, number])]
      : (mode === 'places' ? shown.filter(b => picked.includes(b.service)) : shown).map(b => [b.lat!, b.lon!] as [number, number]);
    if (refit) { if (pts.length) map.fitBounds(pts, { padding: [24, 24], maxZoom: 13 }); else if (outlines.getLayers().length) map.fitBounds(outlines.getBounds()); }
  };
  const note = box.querySelector<HTMLElement>('[data-map-note]')!, say = (text: string) => { note.textContent = text; note.hidden = !text; };
  const find = box.querySelector<HTMLInputElement>('[data-map-find]')!;
  box.querySelector('datalist')!.innerHTML = [...byName.keys()].sort().map(n => `<option value="${esc(n.replace(/(^|\s|')\S/g, m => m.toUpperCase()))}">`).join('');
  find.addEventListener('change', () => {
    const hit = byName.get(find.value.trim().toLowerCase());
    if (!hit) { say(find.value.trim() ? `${find.value.trim()} is not in this area.` : ''); return; }
    say(''); track('Pulse businesses', 'comune_search', first); map.fitBounds(hit.getBounds(), { padding: [24, 24], maxZoom: 15 });
  });
  // Near me: asks the browser for permission. The position stays in this page; it is never stored, sent or counted.
  let you: L.LayerGroup | null = null;
  box.querySelector('[data-map-near]')!.addEventListener('click', () => {
    const finder = box.closest('.pulse-biz__body')?.querySelector<HTMLButtonElement>('[data-near-me]');
    if (finder) { finder.click(); return; } // US finder: one location for list and map (numbered, closest first)
    if (!navigator.geolocation) { say('This browser cannot share your location.'); return; }
    say('Finding your location…');
    navigator.geolocation.getCurrentPosition(pos => {
      const here = L.latLng(pos.coords.latitude, pos.coords.longitude);
      you?.remove();
      you = L.layerGroup([L.circleMarker(here, { radius: 20, stroke: false, fillColor: INK, fillOpacity: 0.12, interactive: false }),
        L.circleMarker(here, { radius: 7, weight: 3, color: INK, fillColor: '#fff', fillOpacity: 1 }).bindTooltip('You are here', { permanent: true, direction: 'top', offset: [0, -8] })]).addTo(map);
      track('Pulse businesses', 'near_me', first);
      if (outlines.getLayers().length && !outlines.getBounds().pad(0.05).contains(here)) { say('You are outside this area. Open your own region in Pulse to see places near you.'); map.fitBounds(outlines.getBounds().extend(here)); return; }
      say(''); map.setView(here, 13);
    }, () => say(`Location not shared. You can still search for a ${a.unit}.`), { timeout: 10000, maximumAge: 600000 });
  });
  // Refit whenever the box changes size (panel slide-in, full screen, rotation), so nothing is cut off.
  new ResizeObserver(() => { if (el.clientWidth) { map.invalidateSize(); draw(true); } }).observe(el);
  return () => draw(true);
}

/** Opportunity view: comuni with many registered cars (ACI, official) per listed mechanic (open map data).
 * Comuni under 2,000 cars are left out so tiny villages do not dominate; zero listed means "none found", not "none exist". */
export function hydrateOpportunity(root: HTMLElement): void {
  if (import.meta.env?.VITE_PULSE_STANDALONE === '1') return;
  const el = root.querySelector<HTMLElement>('[data-opportunity]');
  if (!el) return;
  loadArea(el.dataset.opportunity!).then(list => {
    const a = areaOf(list), Unit = a.unit[0].toUpperCase() + a.unit.slice(1), Noun = a.fleetNoun[0].toUpperCase() + a.fleetNoun.slice(1);
    const rows = (list.comuni ?? []).filter(c => (c.cars ?? 0) >= 2000).map(c => ({ ...c, n: c.places[a.mechanic] ?? 0 }))
      .map(c => ({ ...c, ratio: c.cars! / Math.max(1, c.n) })).sort((a, b) => b.ratio - a.ratio).slice(0, 8);
    if (rows.length < 2) return; // a ranking needs at least two areas (a US county file holds only itself)
    const fmt = (n: number) => Math.round(n).toLocaleString(numberLocale());
    el.innerHTML = `<section class="pulse-sx__card" aria-label="Where drivers have the fewest garages"><div class="pulse-sx__card-head"><h2>Where drivers have the fewest garages</h2><p>${esc(a.fleetLabel)} for every mechanic we could list. A high number can mean room for a new or bigger workshop.</p></div><div class="pulse-sx__table-wrap"><table class="pulse-sx__rank"><thead><tr><th>${Unit}</th><th>${Noun}</th><th>Checked mechanics</th><th>${Noun} per mechanic</th></tr></thead><tbody>${rows.map(c => `<tr><th scope="row">${esc(c.comune)}</th><td data-label="${Noun}">${fmt(c.cars!)}</td><td data-label="Checked mechanics">${c.n ? fmt(c.n) : 'None found'}</td><td class="pulse-sx__rank-value" data-label="${Noun} per mechanic">${c.n ? fmt(c.ratio) : '—'}</td></tr>`).join('')}</tbody></table></div><p class="pulse-sx__source">${Noun}: ${esc(a.fleetSource)}${a.unit === 'comune' ? ' (official)' : ''}. Mechanics: verified or cross-checked places${a.unit === 'comune' ? ' from open map data' : ''}, so some garages may be missing. ${a.unit === 'comune' ? 'Comuni' : `${Unit === 'County' ? 'Counties' : Unit}`} under 2,000 ${a.fleetNoun} not shown.</p></section>`;
  }).catch(() => undefined);
}
