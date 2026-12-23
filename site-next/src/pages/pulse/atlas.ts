import {chartHistory,overviewTrendGroups} from './chart-history';
import {wireGeographicSearch,placeLabel,placeKind} from './geographic-ui';
/**
 * Pulse Overview atlas — Leaflet + Natural Earth (world-atlas TopoJSON).
 * Country click resolves ISO-3166-1 alpha-2 → getCountryBundle() for all verified figures.
 * Adapts data-platform geography metrics for optional choropleth overlay.
 */
import L from 'leaflet';
import { PULSE_DATASETS } from '../../data/pulse-timeseries';
import { renderFlag, FLAG_LICENSE } from './icons';
import {comparisonMarkup} from './metric-presentation';
import {formatObservation,numberLocale} from './financial-model';
import {filterCatalog, availablePeriods, latestAvailablePeriod, type CatalogFilters} from './catalog-filters';
import { COUNTY_TABS, renderCountyDashboard, renderCountyMarket, tabId, periodOrder, type CountyTab, type CountyMetric } from './county-overview';
import { revealSelectedGeography } from './geography-navigation';
import { regionOptions, countyOptions, sourceAreaOptions, municipalityOptions } from './geographic-options';
import {geographicSelection} from './geographic-state';
import { lineChart, mountPulseCharts, hydratePulseCharts, syncChartPalette, setChartText } from './charts';
import { getCatalogV1 } from '../../pulse/data-platform/api/v1/handlers';
import { normalizeObservation, explainMetric, type CatalogObservation } from '../../pulse/data-platform/schemas/metric';
import { getHistoricalMonitor, getMarketWatch } from '../../pulse/data-platform/api/v1/market-watch';
import { GEO_NODES, getGeoSnapshot, getGeoChildren, getGeoAncestors } from '../../pulse/data-platform/schemas/hierarchy';
import 'leaflet/dist/leaflet.css';
import { feature as topoFeature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import * as isoCountries from 'i18n-iso-countries';
import countries110m from 'world-atlas/countries-110m.json';
import { ATLAS_METRICS, type AtlasMetric, type AtlasPlace } from '../../pulse/data-platform/schemas/geography';
import { getCountryBundle, listCountryIsos, countryDisplayName, type CountryBundle } from '../../pulse/data-platform/api/v1/country-bundle';

export type { AtlasMetric, AtlasPlace };
export { ATLAS_METRICS };

let retainedCountyView: {id:string;tab:CountyTab;period:string;trend:CountyMetric}|undefined;
let retainedMeasure = '';
let retainedMeasureSearch = '';
let retainedMetricId = ATLAS_METRICS[0].id;

type CountryProps = { name: string; iso?: string };
type CountryFeature = Feature<Geometry, CountryProps>;

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function scaleColor(value: number, min: number, max: number): string {
  if (max <= min) return 'var(--pulse-accent)';
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const light = Math.round(88 - t * 48);
  return `hsl(4 84% ${light}%)`;
}

function readCss(name: string, fallback: string): string {
  const styles = getComputedStyle(document.querySelector('.pulse-app') ?? document.documentElement);
  return styles.getPropertyValue(name).trim() || fallback;
}

function isoFromNumericId(id: string | number | undefined): string | undefined {
  if (id == null || id === '') return undefined;
  const alpha = isoCountries.numericToAlpha2(String(id).padStart(3, '0'));
  return alpha || undefined;
}

/** True if consecutive ring vertices jump more than 180° of longitude. */
function ringCrossesAntimeridian(ring: number[][]): boolean {
  for (let i = 1; i < ring.length; i++) {
    if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) return true;
  }
  return false;
}

/**
 * Unwrap a date-line ring so Leaflet (planar) does not draw a world-spanning band.
 * Per-ring only — keeps overseas territories (e.g. France) intact.
 */
function unwrapRing(ring: number[][]): number[][] {
  if (!ringCrossesAntimeridian(ring)) return ring;
  const eastHeavy = ring.filter(p => p[0] >= 0).length >= ring.length / 2;
  return ring.map(([lon, lat]) => {
    if (eastHeavy && lon < 0) return [lon + 360, lat];
    if (!eastHeavy && lon > 0) return [lon - 360, lat];
    return [lon, lat];
  });
}

function unwrapPolygon(polygon: number[][][]): number[][][] {
  return polygon.map(unwrapRing);
}

function unwrapGeometry(geometry: Geometry): Geometry {
  if (geometry.type === 'Polygon') {
    return { ...geometry, coordinates: unwrapPolygon(geometry.coordinates) };
  }
  if (geometry.type === 'MultiPolygon') {
    return { ...geometry, coordinates: geometry.coordinates.map(unwrapPolygon) };
  }
  return geometry;
}

function fixAntimeridian(feature: CountryFeature): CountryFeature {
  if (!feature.geometry) return feature;
  return { ...feature, geometry: unwrapGeometry(feature.geometry) };
}

export function worldCountries(): FeatureCollection<Geometry, CountryProps> {
  const topology = countries110m as unknown as Topology<{ countries: GeometryCollection }>;
  const collection = topoFeature(topology, topology.objects.countries) as FeatureCollection<Geometry, { name: string }>;
  return {
    type: 'FeatureCollection',
    features: collection.features
      // Antarctica spans every longitude — planar fill draws a world band; omit from choropleth.
      .filter(f => String(f.id ?? '').padStart(3, '0') !== '010')
      .map(f =>
        fixAntimeridian({
          ...f,
          properties: {
            name: f.properties?.name ?? 'Unknown',
            iso: isoFromNumericId(f.id as string | number | undefined),
          },
        }),
      ),
  };
}

const flag = renderFlag;

function renderPanel(bundle: CountryBundle | null, metric: AtlasMetric): string {
  if (!bundle) return `<p class="pulse-atlas__place">Explore consumer markets</p><p class="pulse-atlas__hint">Select a country on the atlas or use the geography controls. Your indicators follow your selection.</p>`;
  const overlay = bundle.atlasPoints.find(p => p.metricId === metric.id);
  return `<p class="pulse-atlas__place">${esc(bundle.name)}</p>
    <p class="pulse-atlas__value">${overlay ? esc(overlay.formatted) : bundle.figureCount}<span>${overlay ? esc(metric.unit) : 'published observations'}</span></p>
    <p class="pulse-atlas__meta">${overlay ? `${esc(overlay.period)} · ${esc(overlay.source)} · ${esc(overlay.status)}` : 'No observation for the selected overlay.'}</p>
    <p class="pulse-atlas__hint">${esc(metric.description)}</p>`;
}

export function renderAtlasMarkup(metricId = ATLAS_METRICS[0].id): string {
  const metric = ATLAS_METRICS.find(m => m.id === metricId) ?? ATLAS_METRICS[0];
  const options = ATLAS_METRICS.map(m =>
    `<option value="${esc(m.id)}"${m.id === metric.id ? ' selected' : ''}>${esc(m.label)}</option>`).join('');
  const values = metric.places.map(p => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);

  return `
    <section class="pulse-atlas" data-atlas aria-labelledby="pulse-atlas-title">
      <div class="pulse-atlas__head">
        <div>
          <h2 class="pulse-block__title" id="pulse-atlas-title">World atlas</h2>
          <p class="pulse-block__hint">Start with a country. Explore administrative levels where cataloged.</p>
        </div>
        <details class="pulse-atlas__metric"><summary>Map colors</summary><label>
          <span>Map color layer (selected legacy measures)</span>
          <select data-atlas-metric>${options}</select>
        </label></details>
      </div>
      <div class="pulse-metric-picker"><label>Find a measurement<input type="search" data-metric-search placeholder="Food, housing, transport…"></label><label>Measurement<select data-measure aria-label="Measurement"></select></label><p class="pulse-ledger-note" data-measure-help></p></div><nav class="pulse-geo-crumbs" data-geo-crumbs aria-label="Geographic hierarchy"></nav>
      <div class="pulse-geo-controls pulse-chips">
        <label class="pulse-place" data-chip="country"><span class="pulse-place__label">Country</span><span class="pulse-select-with-flag"><span data-selector-flag></span><select data-geo-country><option value="world">All countries</option>${getGeoChildren('world').map(n => `<option value="${n.id}">${esc(n.name)}</option>`).join('')}</select></span></label>
        <label class="pulse-place" data-admin1-label><span class="pulse-place__label" data-admin1-title>Region</span><select data-geo-admin1 disabled><option value="">Select a country first</option></select></label>
        <label class="pulse-place" data-admin2-label><span class="pulse-place__label" data-admin2-title>District</span><select data-geo-admin2 disabled><option value="">Select a region first</option></select></label>
        <label class="pulse-place" data-admin3-label hidden><span class="pulse-place__label">Comune</span><select data-geo-admin3 disabled><option value="">Select a province first</option></select><input type="search" class="pulse-place__search" data-geography-search data-search-target="[data-geo-admin3]" aria-label="Cerca comune" placeholder="Cerca…"></label>
        <label class="pulse-place" data-source-area-label hidden><span class="pulse-place__label" data-source-area-title>City / metro</span><select data-geo-source-area disabled><option value="">Select a country first</option></select></label>
      </div>
      <div class="pulse-atlas__body">
        <div class="pulse-atlas__map" data-atlas-map role="group" aria-label="Interactive world map"></div>
        <aside class="pulse-atlas__panel" data-atlas-panel aria-live="polite">
          ${renderPanel(null, metric)}
          <p class="pulse-atlas__legend"><span style="background:${scaleColor(min, min, max)}"></span>${esc(String(min))}
            <span style="background:${scaleColor(max, min, max)}"></span>${esc(String(max))} ${esc(metric.unit)}</p>
        </aside>
      </div>
    </section>`;
}

export function wireAtlas(root: HTMLElement): () => void {
  const host = root.querySelector<HTMLElement>('[data-atlas]');
  const mapEl = root.querySelector<HTMLElement>('[data-atlas-map]');
  const panel = root.querySelector<HTMLElement>('[data-atlas-panel]');
  const select = root.querySelector<HTMLSelectElement>('[data-atlas-metric]');
  if (!host || !mapEl || !panel) return () => undefined;
  const selection=geographicSelection();

  let metricId = retainedMetricId;
  if (select) select.value = metricId;
  let selectedIso: string | null = null;
  let selectedId = 'world';
  const countrySelect = host.querySelector<HTMLSelectElement>('[data-geo-country]')!;
  const admin1 = host.querySelector<HTMLSelectElement>('[data-geo-admin1]')!;
  const admin2 = host.querySelector<HTMLSelectElement>('[data-geo-admin2]')!;
  const admin3 = host.querySelector<HTMLSelectElement>('[data-geo-admin3]')!;
  const sourceArea = host.querySelector<HTMLSelectElement>('[data-geo-source-area]')!;
  let geoLayer: L.GeoJSON | null = null;
  let localLayer: L.GeoJSON | null = null;
  let boundaryRevision = 0;
  const boundaryCache = new Map<string,FeatureCollection>();
  let disposed = false;
  let revealFrame = 0;
  let disposeTrends: (() => void) | null = null;
  let catalogRows: CatalogObservation[] = [];
  let focusedMeasure = retainedMeasure;
  let countyTab: CountyTab = 'Overview';
  let countyMode = false;
  let countyPeriod = '';
  let countyTrend: CountyMetric = 'gdp';
  let selectionNotice = '';
  const disposeGeographicSearch=wireGeographicSearch(root);
  const geoControls = host.querySelector<HTMLElement>('.pulse-geo-controls')!;
  const geoControlsParent = geoControls.parentElement!;
  const marketModule = root.querySelector<HTMLElement>('.pulse-market-module')!;
  const marketParent = marketModule.parentElement!;
  host.querySelector<HTMLInputElement>('[data-metric-search]')!.value = retainedMeasureSearch;
  const measureKey = (o: CatalogObservation) => `${o.metricId}|${o.unit}`;
  let activeCatalog = getCatalogV1().observations;
  const catalogRequest = new AbortController();
  const catalogLoads = new Set<string>();
  type ProviderCoverage={metricId:string;datasetId:string;latestPublishedPeriod:string;latestAvailablePeriod:string|null;availability:string;flag:string|number|null};
  const providerCoverage=new Map<string,ProviderCoverage[]>();
  const foodHost = root.querySelector<HTMLElement>('[data-geo-food]');
  const worldFood = foodHost?.innerHTML ?? '';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // No raster tiles / no attribution chrome — Natural Earth polygons only (public domain).
  const map = L.map(mapEl, {
    worldCopyJump: false,
    zoomAnimation: !reducedMotion.matches,
    fadeAnimation: false,
    markerZoomAnimation: false,
    minZoom: 0,
    zoomSnap: 0.25,
    maxZoom: 12,
    zoomControl: true,
    attributionControl: false,
  }).setView([20, 10], 1.5);

  const countries = worldCountries();
  const availableIsos = new Set(listCountryIsos());

  const metricOf = () => ATLAS_METRICS.find(m => m.id === metricId) ?? ATLAS_METRICS[0];

  const valueByIso = (): Map<string, number> => {
    const mapValues = new Map<string, number>();
    for (const place of metricOf().places) {
      if (place.iso) mapValues.set(place.iso.toUpperCase(), place.value);
    }
    return mapValues;
  };

  const paint = () => {
    const values = valueByIso();
    const nums = [...values.values()];
    const min = nums.length ? Math.min(...nums) : 0;
    const max = nums.length ? Math.max(...nums) : 1;
    const empty = readCss('--pulse-map-empty', '#c9cdd3');
    const stroke = readCss('--pulse-map-stroke', 'rgba(0,0,0,.2)');
    const land = readCss('--pulse-map-land', '#e8eaee');

    const style = (feat?: Feature) => {
      const iso = (feat as CountryFeature)?.properties?.iso?.toUpperCase();
      const isSelected = selectedIso!=='IT' && selectedId === selectedIso && iso === selectedIso;
      const value = iso ? values.get(iso) : undefined;
      return {
        fillColor: isSelected ? readCss('--pulse-accent', '#f24646') : value != null && !selectedIso ? scaleColor(value, min, max) : (iso && availableIsos.has(iso) ? land : empty),
        fillOpacity: isSelected ? .48 : 1,
        color: isSelected ? readCss('--pulse-accent', '#f24646') : stroke,
        weight: isSelected ? 3 : .8,
        className: isSelected ? 'pulse-country is-selected' : 'pulse-country', opacity: 1,
      };
    };
    if (geoLayer) {
      geoLayer.setStyle(style);
      geoLayer.eachLayer(layer => {
        const polygon = layer as L.Polygon & { feature: CountryFeature };
        const path = polygon.getElement();
        const active = selectedIso!=='IT' && selectedId === selectedIso && polygon.feature.properties.iso === selectedIso;
        path?.classList.toggle('is-selected', active);
        path?.setAttribute('aria-pressed', String(active));
        if (active) polygon.bringToFront();
      });
      return;
    }
    geoLayer = L.geoJSON(countries as FeatureCollection, {
      style,
      onEachFeature: (feat, layer) => {
        const props = (feat as CountryFeature).properties;
        const iso = props?.iso;
        const name = props?.name ?? 'Unknown';
        layer.bindTooltip(iso ? `${name} (${iso})` : name, { sticky: true });
        layer.on({
          click: () => {
            if (iso) choose(iso.toUpperCase());
          },
          mouseover: (e) => {
            const target = e.target as L.Path;
            target.setStyle({ weight: iso === selectedIso ? 3.5 : 1.8 });
            target.bringToFront();
          },
          mouseout: () => { paint(); },
        });
      },
    }).addTo(map);

    geoLayer.eachLayer(layer => {
      const polygon = layer as L.Polygon & { feature: CountryFeature };
      const iso = polygon.feature.properties.iso;
      const path = polygon.getElement();
      if (!path || !iso) return;
      path.setAttribute('data-country', iso);
      path.setAttribute('role', 'button');
      path.setAttribute('aria-label', `Select ${polygon.feature.properties.name}`);
      path.setAttribute('tabindex', '0');
      path.setAttribute('aria-pressed', String(selectedIso!=='IT' && selectedId === selectedIso && iso === selectedIso));
      path.addEventListener('keydown', (event: Event) => {
        const key = (event as KeyboardEvent).key;
        if (key === 'Enter' || key === ' ') { L.DomEvent.stop(event); choose(iso); }
      });
    });
    requestAnimationFrame(() => { if (!disposed) map.invalidateSize(); });
  };

  function options(select: HTMLSelectElement, children: typeof GEO_NODES, title: string) {
    select.innerHTML = `<option value="">${children.length ? title : 'No subdivisions cataloged'}</option>` + children.map(n => `<option value="${n.id}">${esc(placeLabel(n, children))}</option>`).join('');
    select.disabled = !children.length;
  }
  function update() {
    const snapshot = getGeoSnapshot(selectedId)!;
    snapshot.catalog = activeCatalog.filter(o=>o.geographyId === selectedId);
    const crumb = host!.querySelector<HTMLElement>('[data-geo-crumbs]')!;
    crumb.innerHTML = snapshot.ancestors.map(n => `<button type="button" data-geo-id="${n.id}" ${n.id === selectedId ? 'aria-current="location"' : ''}>${esc(n.name)}</button>`).join('<span aria-hidden="true"> / </span>');
    const isWorld = snapshot.node.level === 'global';
    const isAdmin = snapshot.node.level.startsWith('admin') || snapshot.node.level === 'statistical';
    const count = snapshot.catalog.length;
    const nextCountyMode = (snapshot.node.level === 'admin2' && snapshot.node.countryCode === 'US') || (snapshot.node.countryCode === 'IT' && (snapshot.node.level === 'admin1' || snapshot.node.level === 'admin2'));
    const geographyTools = root.querySelector<HTMLDetailsElement>('[data-geography-tools]')!;
    const countyGeography = root.querySelector<HTMLElement>('[data-county-geography]')!;
    if (nextCountyMode !== countyMode) {
      const saved=retainedCountyView?.id===selectedId?retainedCountyView:undefined;
      countyTab = saved?.tab??'Overview';
      if(saved){countyPeriod=saved.period;countyTrend=saved.trend;}
      geographyTools.open = !nextCountyMode;
    }
    countyMode = nextCountyMode;
    root.classList.toggle('pulse-county-mode', countyMode);
    countyGeography.hidden = !countyMode;
    const controlsParent = countyMode ? countyGeography : geoControlsParent;
    if (geoControls.parentElement !== controlsParent) {
      const focused = document.activeElement;
      controlsParent.append(geoControls);
      if (focused instanceof HTMLElement && geoControls.contains(focused)) focused.focus({preventScroll:true});
    }
    const overviewTitle = root.querySelector<HTMLElement>('.pulse-ops__title');
    if (overviewTitle) overviewTitle.textContent = countyMode ? 'Economic intelligence' : 'Consumer intelligence';
    const search = host!.querySelector<HTMLInputElement>('[data-metric-search]')!.value.toLowerCase();
    const picker = host!.querySelector<HTMLSelectElement>('[data-measure]')!;
    const measures = [...new Map(snapshot.catalog.map(o=>[measureKey(o),o])).values()].filter(o=>`${o.label} ${o.sector} ${o.unit}`.toLowerCase().includes(search));
    const subjectOf = (o:CatalogObservation) => ({food:'Food',electricity:'Utilities',fuel:'Transport',water:'Housing & Utilities',auto:'Transport',hotel:'Travel',travel:'Travel',restaurant:'Food',fashion:'Retail',luxury:'Retail',demographics:'People & spending'}[o.sector] ?? o.sector);
    const subjects = [...new Set(measures.map(subjectOf))].sort();
    picker.innerHTML = '<option value="">Overview: all measurements</option>' + subjects.map(subject=>`<optgroup label="${esc(subject)}">${measures.filter(o=>subjectOf(o)===subject).map(o=>`<option value="${esc(measureKey(o))}">${esc(PULSE_DATASETS.find(d=>d.id===o.datasetId && d.places)?.label ?? o.label)} · ${esc(o.unit)}${snapshot.catalog.some(r=>measureKey(r)===measureKey(o)) ? '' : ' · unavailable here'}</option>`).join('')}</optgroup>`).join('');
    if (focusedMeasure && !measures.some(o=>measureKey(o)===focusedMeasure)) { const current=activeCatalog.find(o=>measureKey(o)===focusedMeasure); if(current) picker.innerHTML += `<option value="${esc(focusedMeasure)}">Current selection: ${esc(current.label)} · ${esc(current.unit)}</option>`; }
    picker.value = focusedMeasure;
    const featured = ['ACS1:B01003_001E','ACS1:B19013_001E','Census:QWI:Emp','ACS1:B25064_001E','Census:Economic Census:RCPTOT','BEA:CAGDP1:1','BEA:CAINC1:2','BEA:CAINC1:3','BEA:CAINC1:1','BEA:CAGDP1:1','BEA:CAEMP25N:10','BEA:CAEMP25N:700','BEA:SAPCE1:1','BEA:SAPCE2:1','BEA:SAPCE1:9','BEA:SAPCE1:15','BEA:SAPCE1:17','BEA:SAPCE1:16','ACS5:B01003_001E','ACS5:B19013_001E','ACS5:B25064_001E','ACS5:B25001_001E'];
    const focusedRows = focusedMeasure ? snapshot.catalog.filter(o=>measureKey(o)===focusedMeasure) : snapshot.catalog;
    host!.querySelector<HTMLElement>('[data-measure-help]')!.textContent = `${measures.length} catalog measurements match; ${measures.filter(o=>snapshot.catalog.some(r=>measureKey(r)===measureKey(o))).length} available for ${snapshot.node.name}. Map colors are a separate, limited overlay; the catalog includes every supported measure.`;
    disposeTrends?.();
    disposeTrends = null;
    const identity = root.querySelector<HTMLElement>('[data-geo-identity]');
    if (identity) identity.innerHTML = `<span class="pulse-geo-flag" aria-hidden="true">${flag(snapshot.node.countryCode ?? snapshot.node.id)}</span><div><h2>${esc(snapshot.node.name)}</h2><p>${esc(placeKind(snapshot.node))} · ${count ? `${count} source record${count === 1 ? '' : 's'}` : 'No source records'}</p></div><span class="pulse-availability">${count ? 'Data available' : 'Data unavailable'}</span>`;
    const overviewMeta = root.querySelector<HTMLElement>('.pulse-ops__meta');
    if (overviewMeta) overviewMeta.textContent = `${count} source records in view${snapshot.catalog.some(o=>o.publicationDate) ? ` · Latest documented publication ${snapshot.catalog.map(o=>o.publicationDate??'').sort().at(-1)}` : ' · Publication dates vary by source'}`;
    const italy=snapshot.node.countryCode==='IT';
    select?.closest<HTMLElement>('details')?.toggleAttribute('hidden',italy);
    const missingGDP=(providerCoverage.get(selectedId)??[]).find(c=>c.datasetId?.startsWith('nama_10')&&c.latestAvailablePeriod&&c.latestAvailablePeriod<c.latestPublishedPeriod);
    if(italy&&missingGDP&&overviewMeta)overviewMeta.textContent+=` · Latest numeric GDP ${missingGDP.latestAvailablePeriod}; ${missingGDP.latestPublishedPeriod} has no published value for this area.`;
    const points = snapshot.atlasPoints.filter(p => p.metricId === metricId);
    panel!.innerHTML = `<p class="pulse-atlas__meta">${esc(metricOf().label)} · ${esc(isWorld ? 'World coverage' : snapshot.node.name)} · ${esc(metricId === 'food-share' && selectedIso === 'US' ? '% of disposable income' : metricOf().unit)}</p>`;
    if(italy)panel!.innerHTML=`<p class="pulse-atlas__meta">${esc(snapshot.node.name)} · Confini ISTAT 2026</p><p>Il rosso indica l’area selezionata, non la crescita economica. Il PIL mantiene la geografia e il periodo pubblicati da Eurostat.</p>`;
    if (!italy && !isWorld && !points.length) panel!.innerHTML += `<p class="pulse-atlas__empty">No verified ${esc(metricOf().label.toLowerCase())} observation for ${esc(snapshot.node.name)}.</p>`;
    if (selectedIso && !countries.features.some(f => f.properties.iso === selectedIso)) panel!.innerHTML += `<p class="pulse-atlas__empty">Country outline unavailable at this map resolution. The map shows world context; data remains filtered to ${esc(snapshot.node.name)}.</p>`;
    if (!italy && isAdmin) panel!.innerHTML += `<p class="pulse-atlas__hint">${snapshot.node.countryCode==='US'&&snapshot.node.level.startsWith('admin') ? 'Official Census TIGER boundary cache. Red marks the selected location, not an economic value. Neighboring areas remain neutral.' : 'Local boundary unavailable. The map provides context without highlighting a parent as this location.'}</p>`;
    panel!.innerHTML += `<p class="pulse-atlas__hint">${italy ? 'Confini: ISTAT 2026 · WGS84' : isAdmin ? 'Boundary: Census TIGER cache where available' : 'Map: Natural Earth'} · <span class="pulse-selected-key"></span> Selected location · Grey: context only</p>`;
    if (isWorld) {
      const values = metricOf().places.filter(p => p.iso).map(p => p.value);
      if (values.length) panel!.innerHTML += `<p class="pulse-atlas__legend"><span style="background:${scaleColor(Math.min(...values), Math.min(...values), Math.max(...values))}"></span>${Math.min(...values)}<span style="background:${scaleColor(Math.max(...values), Math.min(...values), Math.max(...values))}"></span>${Math.max(...values)} ${esc(metricId === 'food-share' && selectedIso === 'US' ? '% of disposable income' : metricOf().unit)}</p>`;
    }
    panel!.innerHTML += `<details class="pulse-geo-observations"><summary>Sources & coverage</summary><p><a href="${esc(snapshot.node.sourceUrl)}" target="_blank" rel="noopener noreferrer">Geographic reference ↗</a> · <a href="/pulse/api/v1/places/${selectedId}.json">Data API ↗</a></p><p>Administrative catalog: partial. Missing observations are never inherited.</p><details><summary>SVG flags: flag-icons (MIT)</summary><pre class="pulse-license">${esc(FLAG_LICENSE)}</pre></details>${snapshot.metrics.length ? `<ul class="pulse-atlas__list">${snapshot.metrics.map(m => `<li><strong>${esc(m.value)}</strong> ${esc(m.label)}<br>${esc(m.period)} · ${esc(m.status)}<br><a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.source)} ↗</a></li>`).join('')}</ul>` : ''}</details>`;
    const empty = (label: string) => `<div class="pulse-scope-empty"><strong>${esc(label)}</strong><p>${count ? 'No matching observations in this module for' : 'No stored observations at this level for'} ${esc(snapshot.node.name)}.</p><button type="button" data-geo-id="${snapshot.node.parentId ?? 'world'}">${isAdmin ? 'Back to parent geography' : 'Explore world coverage'} →</button></div>`;
    const kpis = root.querySelector<HTMLElement>('[data-geo-kpis]');
    const observations = [...snapshot.atlasPoints.slice().sort((a, b) => Number(b.metricId === metricId) - Number(a.metricId === metricId)).map(p => ({ value: p.formatted, label: p.metricId === 'food-share' && selectedIso === 'US' ? 'Food share of disposable income' : ATLAS_METRICS.find(m => m.id === p.metricId)?.label ?? p.metricId, source: p.source, period: p.period, status: p.status, sourceUrl: p.sourceUrl ?? '' })), ...snapshot.metrics.slice().sort((a, b) => { const priority = ['world-spend', 'genz-spend', 'global-apparel']; return (priority.indexOf(a.id) < 0 ? 99 : priority.indexOf(a.id)) - (priority.indexOf(b.id) < 0 ? 99 : priority.indexOf(b.id)); })];
    if (focusedMeasure) observations.splice(0);
    if (!observations.length) observations.push(...[...focusedRows].reverse().sort((a,b)=>(featured.indexOf(a.metricId)<0 ? 99 : featured.indexOf(a.metricId))-(featured.indexOf(b.metricId)<0 ? 99 : featured.indexOf(b.metricId)) || (b.year ?? 0)-(a.year ?? 0)).filter((o,i,a)=>a.findIndex(r=>measureKey(r)===measureKey(o))===i).slice(0,6).map(o=>({value:o.currency ? formatObservation(o) : o.provenance!=='repository-attributed' ? o.unit.toLowerCase().includes('thousands') ? `$${(o.valueNumeric!*1000).toLocaleString('en-US',{notation:'compact',maximumFractionDigits:3})}${o.unit.includes('chained')?' (2017 prices)':''}` : /persons|jobs|employees|establishments|households|hires/.test(o.unit) ? `${o.valueNumeric!.toLocaleString(numberLocale())} ${o.unit==='persons'||o.unit==='Number of persons'?'people':o.unit.replace('Number of ','')}` : o.unit.startsWith('USD millions') ? `$${(o.valueNumeric! * 1e6).toLocaleString('en-US',{notation:'compact',maximumFractionDigits:3})}` : o.unit.includes('per person')||/per capita/i.test(o.label) ? `$${o.valueNumeric!.toLocaleString(numberLocale())}/person` : o.unit==='USD / month' ? `$${o.valueNumeric!.toLocaleString(numberLocale())}/month` : o.label==='Median household income' ? `$${o.valueNumeric!.toLocaleString(numberLocale())}/year` : `${Number.isFinite(o.valueNumeric) ? o.valueNumeric!.toLocaleString(numberLocale(),{maximumFractionDigits:3}) : o.value} ${o.unit}` : o.datasetId === 'pulse' ? o.value : `${Number.isFinite(o.valueNumeric) ? o.valueNumeric!.toLocaleString(numberLocale(),{maximumFractionDigits:3}) : o.value} ${o.unit}`,label:o.label,source:o.source,period:o.date,status:o.status,sourceUrl:o.sourceUrl})));
    if (kpis) kpis.innerHTML = observations.length ? observations.filter(m => !isWorld || !['World Consumer Spending','World consumer spend'].includes(m.label)).slice(0, 6).map(m => `<article class="pulse-kpi"><span class="pulse-kpi__label">${esc(explainMetric(m.label,focusedRows.find(o=>o.label===m.label && o.date===m.period)?.unit ?? '').question)}</span><strong class="pulse-kpi__value">${esc(m.value)}</strong><span class="pulse-kpi__change">${esc(m.period)} · ${esc(m.status)}${focusedRows.find(o=>o.label===m.label && o.date===m.period)?.publicationDate ? ` · Published ${esc(focusedRows.find(o=>o.label===m.label && o.date===m.period)!.publicationDate!)}` : ''}</span>${(()=>{const row=focusedRows.find(o=>o.label===m.label&&o.date===m.period);return row?.provenance==='official-eurostat'?comparisonMarkup(row,focusedRows):'';})()}<p class="pulse-kpi__meaning">${esc(explainMetric(m.label,focusedRows.find(o=>o.label===m.label && o.date===m.period)?.unit ?? '').meaning)}</p><details class="pulse-kpi__details"><summary>What this means</summary><p>${esc(m.label)}. ${esc(explainMetric(m.label,focusedRows.find(o=>o.label===m.label && o.date===m.period)?.unit ?? '').why)} ${esc(focusedRows.find(o=>o.label===m.label && o.date===m.period)?.note ?? '')} Retrieved ${esc(focusedRows.find(o=>o.label===m.label && o.date===m.period)?.retrievedAt?.slice(0,10) ?? 'repository snapshot')}. Actual means a reported observation; estimate means a calculated best available value; forecast means an expected future outcome.</p></details><span class="pulse-kpi__source">${m.sourceUrl ? `<a href="${esc(m.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.source)} ↗</a>` : esc(m.source)}</span></article>`).join('') : empty('Consumer indicators unavailable');
    setChartText(10, 11);
    const workspace = root.querySelector<HTMLElement>('[data-catalog-workspace]');
    if (workspace) {
      const groups = new Map(overviewTrendGroups(focusedRows.filter(o=>o.datasetId !== 'pulse' && !o.date.includes('low') && !o.date.includes('high') && (['month','semester','year','quarter','cumulative'].includes(o.cadence) || o.datasetId === 'CHINA_LUXURY_SHARE'))).map((points,i)=>[`${points[0].metricId}#${i}`,points]));
      for(const points of groups.values()) points.sort((a,b)=>(a.year??0)-(b.year??0)||periodOrder(a)-periodOrder(b)||a.date.localeCompare(b.date));
      const trends = [...groups.values()].filter(a=>a.length>1).sort((a,b)=>(featured.indexOf(a[0].metricId)<0 ? 99 : featured.indexOf(a[0].metricId))-(featured.indexOf(b[0].metricId)<0 ? 99 : featured.indexOf(b[0].metricId))).slice(0,6);
      const sectors = [...new Set(snapshot.catalog.map(o=>o.sector))];
      const unavailableProviderCells=(providerCoverage.get(selectedId)??[]).filter(cell=>cell.availability!=='available');
      const missing=[!snapshot.catalog.some(o=>['ACS1:B19013_001E','ACS5:B19013_001E'].includes(o.metricId))?'median household income':'',!snapshot.catalog.some(o=>['ACS1:B25064_001E','ACS5:B25064_001E'].includes(o.metricId))?'housing costs':'',!snapshot.catalog.some(o=>o.metricId==='Census:Economic Census:RCPTOT')?'retail receipts':''].filter(Boolean);
      const longRun=[...groups.values()].filter(a=>a.length>2&&a.every(o=>o.provenance==='official-bea'&&o.statusBasis===a[0].statusBasis&&o.geographyId===selectedId&&o.unit===a[0].unit)).slice(0,7).map(a=>{const sorted=a.slice().sort((x,y)=>(x.year??0)-(y.year??0));const first=sorted[0],last=sorted.at(-1)!;return {first,last,change:first.valueNumeric ? (last.valueNumeric!-first.valueNumeric)/Math.abs(first.valueNumeric)*100:null};});
      workspace.innerHTML = `<div data-catalog-history>${isAdmin && count ? `<div class="pulse-catalog-heading"><h2 class="pulse-block__title">${esc(snapshot.node.name)} economic intelligence</h2><span>${esc(snapshot.node.geoid ?? '')} · exact GEOID</span></div><p class="pulse-ledger-note">Economic indicators describe people, income, jobs and production. ${italy?(snapshot.catalog.some(o=>o.datasetId==='ISTAT:HH-CONSUMPTION-2025')?'ISTAT household spending is shown only where this release publishes the geography.':'Household spending is not published for this geography in the cached ISTAT release.'):'County consumer spending is not available.'} These sources are published periodically, not live.</p>${snapshot.node.countryCode==='US' && snapshot.node.level==='admin2' && missing.length ? `<p class="pulse-ledger-note">Not currently cached: ${esc(missing.join(', '))}. Census APIs require server credentials; personal income and retail jobs are not substitutes.</p>` : ''}${longRun.length ? `<details class="pulse-coverage"><summary>Historical change · published years only</summary><table class="pulse-monitor"><thead><tr><th>Indicator</th><th>Comparison period</th><th>Change</th></tr></thead><tbody>${longRun.map(({first,last,change})=>`<tr><td>${esc(explainMetric(last.label,last.unit).question)}</td><td>${esc(first.date)} → ${esc(last.date)}<small>${(last.year??0)-(first.year??0)} years · ${esc(last.unit)}</small></td><td>${change===null?'Unavailable':`${change>0?'+':''}${change.toFixed(1)}%`}<small>${esc(last.source)} · published ${esc(last.publicationDate??'date unavailable')}</small></td></tr>`).join('')}</tbody></table><p>No interpolation. Dollar changes retain their stated price basis; population change is not consumer-spending growth.</p></details>` : ''}` : ''}${trends.length ? `<div class="pulse-block__head"><h2 class="pulse-block__title">Historical signals</h2><span class="pulse-block__hint">${esc(snapshot.node.name)} · source periods preserved</span></div><div class="pulse-trend-grid">${trends.map(a=>`<article class="pulse-mini-trend"><h3>${esc(explainMetric(a[0].label,a[0].unit).question)}</h3><p>${esc(explainMetric(a[0].label,a[0].unit).meaning)}</p>${lineChart({data:a.map(o=>({x:o.date + (o.status === 'forecast' ? ' forecast' : ''),y:o.valueNumeric!})),height:180,historical:true,...(a[0].provenance==='official-eurostat'||a[0].cadence==='quarter'?{categories:chartHistory(a).categories,connectedIntervals:chartHistory(a).connectedIntervals}:{}),connect:a[0].datasetId !== 'CHINA_LUXURY_SHARE' && a[0].cadence !== 'cumulative',categories:a[0].provenance==='official-eurostat'||a[0].cadence==='quarter'?chartHistory(a).categories:a.every(o=>o.provenance!=='repository-attributed'&&/^20\d{2}$/.test(o.date)) ? Array.from({length:a.at(-1)!.year!-a[0].year!+1},(_,i)=>String(a[0].year!+i)) : a[0].cadence === 'month' && !a[0].date.includes('-') ? ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].slice(0,['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(a.at(-1)!.date.slice(0,3))+1).map(m=>`${m} 2026`) : undefined,forecastFrom:a.findIndex(o=>o.status === 'forecast') < 0 ? undefined : a.findIndex(o=>o.status === 'forecast'),format:n=>formatObservation({...a[0],valueNumeric:n}),ariaLabel:`${a[0].label}, ${snapshot.node.name}, ${a[0].unit}`})}<p>${esc(a[0].unit)} · <a href="${esc(a[0].sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(a[0].source)} ↗</a></p><p>${esc(a[0].note)}</p><p>Published ${esc(a.at(-1)!.publicationDate ?? 'date unavailable')} · Retrieved ${esc(a.at(-1)!.retrievedAt?.slice(0,10) ?? 'repository snapshot')}</p></article>`).join('')}</div>` : ''}
      </div><div data-catalog-explorer><div class="pulse-catalog-heading"><h2 class="pulse-block__title">Data explorer</h2><a href="/pulse/api/v1/places/${encodeURIComponent(selectedId)}.json">Data API ↗</a></div>
      <p class="pulse-ledger-note">${count} source records for ${esc(snapshot.node.name)}. Source periods and attribution preserved. Records may overlap; do not sum across measures.${snapshot.catalog.some(o=>o.provenance==='official-census') ? ' This product uses the Census Bureau Data API but is not endorsed or certified by the Census Bureau.' : ''}${snapshot.node.level==='admin2'&&snapshot.node.countryCode==='US' ? ' County consumer expenditure is unsupported by these sources. Geographic coverage, published periods and suppression differ by provider; missing values are not zero.' : ''}</p>
      <div class="pulse-sector-tabs" aria-label="Available spending categories"><button type="button" data-catalog-sector="">All categories · ${count}</button>${sectors.map(sector=>`<button type="button" data-catalog-sector="${esc(sector)}">${esc(sector)} · ${snapshot.catalog.filter(o=>o.sector===sector).length}</button>`).join('')}</div>
      <div class="pulse-catalog-filters"><label>Search records<input type="search" data-catalog-search placeholder="Metric, source, unit or period"></label><label>Category<select data-catalog-filter="sector"><option value="">All</option>${sectors.map(v=>`<option>${esc(v)}</option>`).join('')}</select></label><label>Status<select data-catalog-filter="status"><option value="">All</option><option>actual</option><option>estimate</option><option>forecast</option></select></label><label>Period<select data-catalog-filter="date"><option value="">All periods</option>${[...new Set(snapshot.catalog.map(o=>o.date))].map(v=>`<option>${esc(v)}</option>`).join('')}</select></label></div>
      <div class="pulse-filter-recovery"><button type="button" data-catalog-clear>Clear Filters</button><button type="button" data-catalog-latest>Latest Available</button><p data-catalog-notice role="status"></p></div><p data-catalog-count class="pulse-ledger-note" aria-live="polite"></p><div class="pulse-catalog-table" role="region" tabindex="0" aria-label="Scrollable source observation table"><table><thead><tr><th>Metric / category</th><th>Value / unit</th><th>Geography</th><th>Period / status</th><th>Source</th></tr></thead><tbody data-catalog-rows></tbody></table></div>
      <details class="pulse-coverage"><summary>Geographic coverage & drill-down (${snapshot.children.length} cataloged children)</summary><p>Administrative catalog is partial. Source-defined hotel markets are statistical areas, not counties. No automatic parent-to-child inheritance.</p>${unavailableProviderCells.length ? `<p>${unavailableProviderCells.length} provider measures have missing, suppressed or unavailable latest cells.</p><ul>${unavailableProviderCells.slice(0,12).map(cell=>`<li>${esc(cell.metricId)} · ${esc(cell.latestPublishedPeriod)} · ${esc(cell.availability)}${cell.flag!==null ? ` · source flag ${esc(String(cell.flag))}` : ''}${cell.latestAvailablePeriod ? ` · latest numeric period ${esc(cell.latestAvailablePeriod)}` : ''}</li>`).join('')}</ul>` : ''}<div>${snapshot.children.map(n=>`<button type="button" data-geo-id="${n.id}">${renderFlag(n.countryCode ?? n.id)}${esc(placeLabel(n, snapshot.children))}</button>`).join('')}</div></details></div>`;
      if (countyMode) for (const article of workspace.querySelectorAll('.pulse-mini-trend')) {
        const details = document.createElement('details');
        details.className = 'pulse-county-explanation';
        details.innerHTML = '<summary>Definition & source</summary>';
        for (const paragraph of article.querySelectorAll(':scope > p')) details.append(paragraph);
        article.append(details);
      }
      catalogRows = focusedRows;
      renderCatalogRows();
      syncChartPalette();

    }
    const ranking = root.querySelector<HTMLElement>('[data-market-ranking]');
    const scope = root.querySelector<HTMLElement>('[data-market-scope]');
    if (scope) scope.textContent = snapshot.node.name;
    const rows = focusedMeasure ? [] : getMarketWatch(snapshot, metricOf());
    if (ranking) ranking.innerHTML = `<p class="pulse-market-caption">${esc(italy?'GDP at current market prices':metricOf().label)}</p>` + (rows.length ? `<table class="pulse-monitor"><thead><tr><th scope="col">Market / period</th><th scope="col">Value</th><th scope="col">Change</th></tr></thead><tbody>${rows.map(p => `<tr><td><button type="button" data-geo-id="${p.iso}"><span aria-hidden="true">${flag(p.iso)}</span> ${esc(countryDisplayName(p.iso!))}</button><small>${esc(p.period)} · ${esc(p.status)}</small></td><td><strong>${esc(p.formatted)}</strong><small>${esc(p.unit)}</small></td><td class="pulse-change-neutral"><span aria-hidden="true">—</span><span class="sr-only">Change unavailable.</span><small>No comparison</small></td></tr>`).join('')}</tbody></table><p class="pulse-ledger-note">${esc(rows[0].source)} · ${esc(metricOf().description)}</p>` : empty('Market observation unavailable'));
    const history = getHistoricalMonitor({...snapshot,catalog:focusedRows}).sort((a,b)=>(featured.indexOf(a.latest.metricId)<0?99:featured.indexOf(a.latest.metricId))-(featured.indexOf(b.latest.metricId)<0?99:featured.indexOf(b.latest.metricId))).slice(0,8);
    if (ranking && history.length && !isWorld) ranking.innerHTML = `<p class="pulse-market-caption">${esc(snapshot.node.name)} · latest stored periods</p><table class="pulse-monitor"><thead><tr><th>Series / period</th><th>Value</th><th>Change</th></tr></thead><tbody>${history.map(({latest,previous,change,direction})=>`<tr><td>${renderFlag(snapshot.node.countryCode ?? snapshot.node.id)}<strong>${esc(latest.label)}</strong><small>${esc(latest.date)} · ${esc(latest.status)}${latest.partial ? ' · partial' : ''}</small></td><td><strong>${latest.valueNumeric!.toLocaleString(numberLocale(),{maximumFractionDigits:3})}</strong><small>${esc(latest.unit)}</small></td><td class="pulse-change-${direction}"><strong>${change === null ? '—' : `${direction === 'up' ? '↑' : direction === 'down' ? '↓' : '→'} ${change > 0 ? '+' : ''}${change.toFixed(2)}%`}</strong><small>${change === null ? latest.comparisonEligible === false ? 'Source reconciliation required' : 'No comparable actual pair' : `vs ${esc(previous!.date)}`}</small></td></tr>`).join('')}</tbody></table><p class="pulse-ledger-note">Changes require matching consecutive complete periods. Estimates must share a verified statistical basis and release. Forecasts, partial months and cumulative windows do not imply observed movement.</p>`;
    // Reuse the existing Market Watch, controls, detailed history and explorer.
    // Only US county Overview receives the summary-first presentation.
    const countyDashboard = root.querySelector<HTMLElement>('[data-county-dashboard]')!;
    countyDashboard.hidden = !countyMode;
    if (countyMode) {
      countyDashboard.innerHTML = renderCountyDashboard(snapshot.catalog, countyTab, {period:countyPeriod,trend:countyTrend,geographyName:snapshot.node.name,coverage:providerCoverage.get(selectedId)});
      countyDashboard.querySelector('[data-county-market]')!.append(marketModule);
      if (ranking) ranking.innerHTML = renderCountyMarket(snapshot.catalog, {period:countyPeriod});
    } else {
      marketParent.append(marketModule);
      countyDashboard.innerHTML = '';
    }
    applyCountyTab();
    disposeTrends = mountPulseCharts(root);
    if (foodHost) {
      const catalogFood = snapshot.catalog.find(o=>o.datasetId === 'FOOD_SHARE_BY_REGION');
      const food = snapshot.atlasPoints.find(p => p.metricId === 'food-share') ?? (catalogFood ? { formatted:`${catalogFood.value}%`, value:catalogFood.valueNumeric!, period:catalogFood.date, source:catalogFood.source, status:catalogFood.status } : null);
      foodHost.innerHTML = isWorld ? worldFood : food ? `<div class="pulse-food-ledger"><div><span>${flag(selectedIso ?? undefined)} ${esc(snapshot.node.name)}</span><strong>${esc(food.formatted)}</strong><meter min="0" max="50" value="${food.value}" aria-label="${esc(snapshot.node.name)} food share">${esc(food.formatted)}</meter></div></div><p class="pulse-ledger-note">${esc(food.period)} · ${esc(food.source)} · ${esc(food.status)} · ${esc(explainMetric('Food share',selectedIso === 'US' ? '% of disposable income' : '% of spending',food.value).meaning)}</p>` : empty('Food budget data unavailable');
    }
    const foodContext = root.querySelector<HTMLElement>('.pulse-ops__compare .pulse-block__hint');
    if (foodContext) foodContext.textContent = isWorld ? 'Regional context · 2026' : snapshot.node.name;
    const sectors = root.querySelector<HTMLElement>('[data-sector-section]');
    if (sectors) sectors.hidden = !isWorld;
    // Keep every data region explicitly scoped for diagnostics and accessibility.
    for (const el of [kpis, ranking, foodHost]) if (el) el.dataset.geography = selectedId;
  }

  function applyCountyTab() {
    for (const tab of COUNTY_TABS) {
      const button = root.querySelector<HTMLButtonElement>(`[data-county-tab="${tab}"]`);
      if (button) { button.setAttribute('aria-selected', String(countyTab === tab)); button.tabIndex = countyTab === tab ? 0 : -1; }
      const selector = tab === 'Trends' ? '[data-catalog-history]' : tab === 'Data Explorer' ? '[data-catalog-explorer]' : `#county-panel-${tabId(tab)}`;
      const panel = root.querySelector<HTMLElement>(selector);
      if (!panel) continue;
      if (countyMode) {
        panel.id = `county-panel-${tabId(tab)}`;
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', `county-tab-${tabId(tab)}`);
      } else { panel.removeAttribute('role'); panel.removeAttribute('aria-labelledby'); }
      panel.hidden = countyMode && countyTab !== tab;
    }
    const workspace = root.querySelector<HTMLElement>('[data-catalog-workspace]');
    if (workspace) workspace.hidden = countyMode && !['Trends','Data Explorer'].includes(countyTab);
    const crumb = document.querySelector<HTMLElement>('.pulse-topbar__current');
    if (crumb && countyMode) { crumb.textContent = countyTab; crumb.title = countyTab; }
    // Do not dispose/remount here: dispose clears pending builders and blanks existing canvas slots.
    if (countyMode && (countyTab === 'Business Activity' || countyTab === 'Trends')) {
      hydratePulseCharts(root);
      syncChartPalette();
    }
  }
  function activateCountyTab(tab: CountyTab) { countyTab = tab; applyCountyTab(); }
  function onCountyKey(event: KeyboardEvent) {
    const tab = (event.target as Element).closest<HTMLButtonElement>('[data-county-tab]');
    if (!tab || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    const index = COUNTY_TABS.indexOf(tab.dataset.countyTab as CountyTab);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? COUNTY_TABS.length-1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + COUNTY_TABS.length) % COUNTY_TABS.length;
    activateCountyTab(COUNTY_TABS[next]);
    root.querySelector<HTMLButtonElement>(`[data-county-tab="${countyTab}"]`)?.focus();
  }
  root.addEventListener('keydown', onCountyKey);
  const onGeographyToggle = () => map.invalidateSize();
  root.querySelector('[data-geography-tools]')?.addEventListener('toggle', onGeographyToggle);

  function catalogFilters(): CatalogFilters {
    return {
      search: root.querySelector<HTMLInputElement>('[data-catalog-search]')?.value ?? '',
      sector: root.querySelector<HTMLSelectElement>('[data-catalog-filter=sector]')?.value ?? '',
      status: root.querySelector<HTMLSelectElement>('[data-catalog-filter=status]')?.value ?? '',
      date: root.querySelector<HTMLSelectElement>('[data-catalog-filter=date]')?.value ?? '',
    };
  }
  function renderCatalogRows() {
    const table = root.querySelector<HTMLElement>('[data-catalog-rows]');
    if (!table) return;
    const source = catalogRows;
    const filters = catalogFilters();
    const period = root.querySelector<HTMLSelectElement>('[data-catalog-filter=date]');
    const periods = availablePeriods(source,filters);
    if (period) {
      period.innerHTML = '<option value="">All periods</option>' + (filters.date && !periods.includes(filters.date) ? `<option value="${esc(filters.date)}" disabled>${esc(filters.date)} (not available for these filters)</option>` : '') + periods.map(date=>`<option>${esc(date)}</option>`).join('');
      period.value = filters.date ?? '';
    }
    const rows = filterCatalog(source,filters);
    const notice = root.querySelector<HTMLElement>('[data-catalog-notice]');
    if (notice) notice.textContent = filters.date && !periods.includes(filters.date) ? `Period ${filters.date} is not available for the selected category, status or search. No other period has been substituted. Choose an available period, Latest Available, or Clear Filters.` : selectionNotice;
    root.querySelector<HTMLElement>('[data-catalog-count]')!.textContent = `${Math.min(rows.length,rows.length>10000?500:rows.length)} of ${source.length} source records shown${rows.length>10000 ? `; ${rows.length} match — narrow the existing filters to inspect more` : ''}`;
    table.innerHTML = rows.length ? rows.slice(0,rows.length>10000?500:rows.length).map(o=>`<tr data-observation-id="${esc(o.id)}"><td><strong>${esc(explainMetric(o.label,o.unit,o.valueNumeric).question)}</strong><small>${esc(o.label)} · ${esc(o.sector)} · ${esc(o.metricId)}</small></td><td><strong>${esc(formatObservation(o))}</strong><small>${esc(o.unit)}</small></td><td>${renderFlag(o.geographyId)}${esc(getGeoAncestors(o.geographyId).at(-1)?.name ?? o.geographyId)}<small>${esc(o.level)}${o.members?.length ? ` · scope: ${esc(o.members.join(', '))}` : ''}</small></td><td>${esc(o.date)}<small>${esc(o.status)}${o.partial ? ' · partial' : ''}</small></td><td><a href="${esc(o.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(o.source)} ↗</a><details><summary>Meaning, method & source</summary><p>Raw value: ${esc(o.value)} · Original unit: ${esc(o.originalUnit ?? o.unit)}</p><p>Published ${esc(o.publicationDate??'date unavailable')}${o.providerUpdatedAt?` · Provider dataset updated ${esc(o.providerUpdatedAt)}`:''} · Retrieved ${esc(o.retrievedAt??'repository snapshot')} · ${esc(o.methodology??'Original source definition')}</p><p>${esc(explainMetric(o.label,o.unit,o.valueNumeric).meaning)}</p><p>${esc(explainMetric(o.label,o.unit,o.valueNumeric).why)}</p><p>${esc(o.note)}</p><p>${esc(o.statusBasis)}</p>${o.license?`<p><a href="${esc(o.license.url)}">${esc(o.license.id)}</a> · ${esc(o.license.attribution)}</p>`:''}${o.qualityFlag!==undefined ? `<p>Provider quality flag: ${esc(String(o.qualityFlag))}</p>` : ''}${o.marginOfError!==undefined ? `<p>Margin of error: ${o.marginOfError===null?'not available':`±${o.marginOfError}`} (ACS 90% confidence where published).</p>` : ''}<code>${esc(o.id)}</code></details></td></tr>`).join('') : '<tr><td colspan="5">No source records match this selection. The selected filters have no stored match. No other geography or period has been substituted. Use Clear Filters or Latest Available above.</td></tr>';
  }
  async function loadLocalBoundary(id: string, animate: boolean) {
    const revision=++boundaryRevision;
    localLayer?.remove(); localLayer=null;
    const node=GEO_NODES.find(n=>n.id===id)!;
    const declared=node.boundary;
    const local=!!declared || node.countryCode==='US' && node.level.startsWith('admin');
    for(const attribute of ['selectedGeoid','selectedGeography','selectedBounds','boundaryVintage'])delete mapEl!.dataset[attribute];
    if (!local && id!=='US'){mapEl!.dataset.boundaryStatus='unavailable';return;}
    const path=declared?.path ?? (node.level==='admin2' ? node.geoid?.slice(0,2) : 'states');
    if (!path) return;
    mapEl!.dataset.boundaryStatus='loading';
    try {
      let collection=boundaryCache.get(path);
      if (!collection) {
        if(declared&&!/^\/pulse\/api\/v1\/boundaries\/IT\/[a-z0-9-]+\.json$/.test(path))throw new Error('Untrusted boundary path');
        const response=await fetch(declared ? path : `/pulse/api/v1/boundaries/${path}.json`);
        if(!response.ok) throw new Error('Boundary unavailable');
        const result=await response.json();
        if(result.type!=='FeatureCollection' || !result.features?.length) throw new Error('Invalid boundary collection');
        collection=result; boundaryCache.set(path,result);
      }
      if(disposed || revision!==boundaryRevision) return;
      // Alaska crosses the antimeridian: place its eastern islands in the same longitude interval.
      const features=JSON.parse(JSON.stringify(collection)) as FeatureCollection;
      const unwrap=(coordinates: unknown): unknown => Array.isArray(coordinates) ? typeof coordinates[0]==='number' ? [coordinates[0]>0 ? coordinates[0]-360 : coordinates[0],coordinates[1]] : coordinates.map(unwrap) : coordinates;
      for(const feature of features.features) if(node.countryCode==='US' && String(feature.properties?.STATE ?? feature.properties?.GEOID)==='02' && 'coordinates' in feature.geometry) feature.geometry.coordinates=unwrap(feature.geometry.coordinates) as never;
      localLayer=L.geoJSON(features,{
        style:feature=>{const active=local && (feature?.properties?.geographyId ? feature.properties.geographyId===node.id : feature?.properties?.GEOID===node.geoid);return {color:active ? node.level==='admin2' ? '#b92535' : '#f24646' : readCss('--pulse-map-stroke','#777'),weight:active ? 3.5 : .7,fillColor:active ? node.level==='admin2' ? '#b92535' : '#f24646' : readCss('--pulse-map-land','#e8eaee'),fillOpacity:active ? .55 : .3};},
        onEachFeature:(feature,layer)=>{
          const geoid=String(feature.properties?.GEOID ?? '');
          const target=feature.properties?.geographyId ? GEO_NODES.find(n=>n.id===feature.properties?.geographyId) : GEO_NODES.find(n=>n.geoid===geoid && n.countryCode===node.countryCode);
          layer.bindTooltip(String(feature.properties?.NAME ?? geoid),{sticky:true});
          if(target) layer.on('click',()=>choose(target.id));
          layer.on('add',()=>{const element=(layer as L.Polygon).getElement();if(!element || !target)return;element.setAttribute('data-geoid',geoid);element.setAttribute('data-geography-id',target.id);element.setAttribute('role','button');element.setAttribute('tabindex','0');element.setAttribute('aria-label',`Select ${target.name}`);element.setAttribute('aria-pressed',String(target.id===id));element.addEventListener('keydown',event=>{if(['Enter',' '].includes((event as KeyboardEvent).key)){event.preventDefault();choose(target.id);}});});
        },
      }).addTo(map);
      let matched=false;
      localLayer.eachLayer(layer=>{if(((layer as L.Polygon & {feature:Feature}).feature.properties?.geographyId ? (layer as L.Polygon & {feature:Feature}).feature.properties?.geographyId===node.id : (layer as L.Polygon & {feature:Feature}).feature.properties?.GEOID===node.geoid) && local){matched=true;const polygon=layer as L.Polygon;polygon.bringToFront();const settings={padding:[24,24] as L.PointTuple,maxZoom:node.level==='admin3' ? 13 : node.level==='admin2' ? 10 : node.level==='admin1' ? 7 : 6,duration:.55,animate:animate&&!reducedMotion.matches};map.stop();if(settings.animate)map.flyToBounds(polygon.getBounds(),settings);else map.fitBounds(polygon.getBounds(),settings);mapEl!.dataset.selectedGeoid=node.geoid!;mapEl!.dataset.selectedGeography=node.id;mapEl!.dataset.selectedBounds=polygon.getBounds().toBBoxString();mapEl!.dataset.boundaryVintage=String((collection as FeatureCollection & {boundaryVintage?:string}).boundaryVintage??'unavailable');}});
      mapEl!.dataset.boundaryStatus=local ? matched ? 'ready' : 'unavailable' : 'ready';
      if(local&&!matched) throw new Error('Selected polygon absent');
    } catch {
      if(disposed || revision!==boundaryRevision)return;
      mapEl!.dataset.boundaryStatus='unavailable';
      panel!.insertAdjacentHTML('beforeend','<p class="pulse-atlas__empty">Official local boundary unavailable in this cache. No parent polygon is highlighted as this location.</p>');
    }
  }
  function choose(id: string, animate = true) {
    const snapshot = getGeoSnapshot(id);
    if (!snapshot) return;
    const geographyChanged = id !== selectedId;
    if (id !== selectedId) {
      countyPeriod = '';
      countyTrend = 'gdp';
      focusedMeasure = ''; retainedMeasure = ''; retainedMeasureSearch = '';
      host!.querySelector<HTMLInputElement>('[data-metric-search]')!.value = '';
      selectionNotice = `Geography changed to ${snapshot.node.name}. Showing latest available series; previous filters cleared.`;
    }
    selectedId = id;
    selectedIso = snapshot.node.level === 'aggregate' ? null : snapshot.node.countryCode ?? null;
    countrySelect.value = snapshot.node.level === 'aggregate' ? snapshot.node.id : selectedIso ?? 'world';
    const selectorFlag = root.querySelector<HTMLElement>('[data-selector-flag]');
    if (selectorFlag) selectorFlag.innerHTML = renderFlag(snapshot.node.countryCode ?? snapshot.node.id); 
    const italian=snapshot.node.countryCode==='IT';
    // Titles/search live in geoControls, which county mode moves out of host.
    geoControls.querySelector<HTMLElement>('[data-source-area-title]')!.textContent=italian?'Area NUTS':'City / metro';
    geoControls.querySelector<HTMLElement>('[data-admin1-title]')!.textContent=italian?'Regione':snapshot.node.countryCode==='US'?'State':'Region';
    geoControls.querySelector<HTMLElement>('[data-admin2-title]')!.textContent=italian?'Provincia':snapshot.node.countryCode==='US'?'County':'District';
    const countryId=snapshot.node.level==='aggregate'?snapshot.node.id:selectedIso??'';
    options(admin1, regionOptions(GEO_NODES,countryId), countryId==='IT'?'Tutte le regioni':countryId==='US'?'All states':'All provinces / regions');
    const first = snapshot.ancestors.find(n => n.level === 'admin1');
    admin1.value = first?.id ?? '';
    options(admin2, countyOptions(GEO_NODES,admin1.value), countryId==='IT'?'Tutte le province':countryId==='US'?'All counties / equivalents':'All districts');
    admin2.value = snapshot.ancestors.find(n=>n.level==='admin2')?.id ?? '';
    options(admin3,municipalityOptions(GEO_NODES,admin2.value),'Tutti i comuni');
    admin3.value=snapshot.node.level==='admin3'?id:'';
    admin3.closest<HTMLElement>('[data-admin3-label]')!.hidden=countryId!=='IT';
    const sourceAreas=sourceAreaOptions(GEO_NODES,snapshot.node.level==='statistical'?snapshot.node.parentId??countryId:selectedId);
    options(sourceArea,sourceAreas,'Select a city or source area');
    sourceArea.value=snapshot.node.level==='statistical'?id:'';
    sourceArea.closest<HTMLElement>('[data-source-area-label]')!.hidden=!sourceAreas.length;
    const applicable = snapshot.atlasPoints.map(p => p.metricId);
    if (snapshot.node.level === 'country' && applicable.length && !applicable.includes(metricId)) {
      metricId = applicable[0]; retainedMetricId = metricId; if (select) select.value = metricId;
    }
    update();
    selection.select(id);
    if (geographyChanged && animate) {
      cancelAnimationFrame(revealFrame);
      revealFrame = requestAnimationFrame(() => { if (!disposed) revealSelectedGeography(root); });
    }
    paint();
    map.stop();
    const move = (bounds: L.LatLngBoundsExpression) => {
      const settings = { padding: [28, 28] as L.PointTuple, maxZoom: 4.5, duration: .45, animate: animate && !reducedMotion.matches };
      if (settings.animate) map.flyToBounds(bounds, settings); else map.fitBounds(bounds, settings);
    };
    void loadLocalBoundary(id,animate);
    void loadPublishedCatalog(`/pulse/api/v1/places/${encodeURIComponent(id)}.json`, id);
    if (snapshot.node.boundary || snapshot.node.countryCode==='US' && snapshot.node.level.startsWith('admin')) return;
    if (id === 'world' || !countries.features.some(f => f.properties.iso === selectedIso)) move([[-55, -180], [80, 180]]);
    else geoLayer?.eachLayer(layer => {
      if ((layer as L.GeoJSON & { feature?: CountryFeature }).feature?.properties.iso === selectedIso) move((layer as L.Polygon).getBounds());
    });
  }
  const onCountry = () => choose(countrySelect.value);
  const onAdmin1 = () => choose(admin1.value || countrySelect.value || 'world');
  const onAdmin3 = () => choose(admin3.value || admin2.value || admin1.value || selectedIso || 'world');
  const onAdmin2 = () => choose(admin2.value || admin1.value || selectedIso || 'world');
  const onSourceArea = () => choose(sourceArea.value || admin1.value || selectedIso || 'world');
  const onNavigate = (event: Event) => {
    const target = event.target as Element;
    if (target.closest('[data-county-latest]')) { countyPeriod = ''; update(); return; }
    if (target.closest('[data-catalog-clear]')) {
      focusedMeasure = ''; retainedMeasure = '';
      selectionNotice = 'Filters cleared. Showing all stored observations for the selected geography.';
      update(); return;
    }
    if (target.closest('[data-catalog-latest]')) {
      const source = catalogRows;
      const date = latestAvailablePeriod(source,catalogFilters());
      if (date) {
        root.querySelector<HTMLSelectElement>('[data-catalog-filter=date]')!.value = date;
        selectionNotice = `Latest matching numeric period selected: ${date}. Category and search are unchanged.`;
      } else selectionNotice = 'No numeric observation matches this category, status and search. Clear Filters to recover; missing or suppressed values are not zero.';
      renderCatalogRows(); return;
    }
    const countyButton = (event.target as Element).closest<HTMLButtonElement>('[data-county-tab], [data-county-open]');
    if (countyButton) {
      const tab = countyButton.dataset.countyTab ?? countyButton.dataset.countyOpen;
      if (COUNTY_TABS.includes(tab as CountyTab)) {
        activateCountyTab(tab as CountyTab);
        if (countyButton.dataset.countyOpen) root.querySelector<HTMLButtonElement>(`[data-county-tab="${tab}"]`)?.focus();
      }
    }
    const sectorButton = (event.target as Element).closest<HTMLButtonElement>('[data-catalog-sector]');
    if (sectorButton) { const filter = root.querySelector<HTMLSelectElement>('[data-catalog-filter=sector]'); if (filter) filter.value = sectorButton.dataset.catalogSector ?? ''; renderCatalogRows(); }
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-geo-id]');
    if (button) {
      const keyboard = (event as MouseEvent).detail === 0;
      choose(button.dataset.geoId!);
      if (keyboard) host!.querySelector<HTMLButtonElement>('[data-geo-crumbs] [aria-current]')?.focus({ preventScroll: true });
    }
  };
  root.addEventListener('click', onNavigate);
  const onCatalogFilter = (event: Event) => {
    const target = event.target as Element;
    if (target.matches('[data-county-period]')) { countyPeriod = (target as HTMLSelectElement).value; update(); return; }
    if (target.matches('[data-county-trend]')) { countyTrend = (target as HTMLSelectElement).value as CountyMetric; update(); return; }
    if (target.matches('[data-county-period]')) { countyPeriod=(target as HTMLSelectElement).value; update(); return; }
    if (target.matches('[data-county-trend]')) { countyTrend=(target as HTMLSelectElement).value as CountyMetric; update(); return; }
    if (target.matches('[data-metric-search]')) { retainedMeasureSearch=(target as HTMLInputElement).value; update(); return; }
    if (target.matches('[data-measure]')) { focusedMeasure=(target as HTMLSelectElement).value; retainedMeasure=focusedMeasure; update(); return; }
    if (target.matches('[data-catalog-search], [data-catalog-filter]')) renderCatalogRows();
  };
  root.addEventListener('input', onCatalogFilter);
  root.addEventListener('change', onCatalogFilter);
  countrySelect.addEventListener('change', onCountry);
  admin1.addEventListener('change', onAdmin1);
  admin2.addEventListener('change', onAdmin2);
  admin3.addEventListener('change', onAdmin3);
  sourceArea.addEventListener('change', onSourceArea);
  const onMetric = () => { metricId = select?.value || ATLAS_METRICS[0].id; retainedMetricId = metricId; update(); paint(); };
  select?.addEventListener('change', onMetric);
  const unsubscribeGeography=selection.subscribe(()=>{if(selection.getId()!==selectedId)choose(selection.getId(),false);});
  choose(selection.getId(), false);
  async function loadPublishedCatalog(path: string, geographyId?: string) {
    if (catalogLoads.has(path)) return;
    catalogLoads.add(path);
    try {
      // ponytail: per-place files only; the full catalog is a publishing artifact and is not served to browsers.
      const response=await fetch(path,{signal:catalogRequest.signal});if(!response.ok)throw new Error('Published catalog unavailable');
      const data: {catalog?: CatalogObservation[]; observations?: CatalogObservation[];providerCoverage?:ProviderCoverage[]}=await response.json();
      const coverageChanged=!!geographyId&&Array.isArray(data.providerCoverage)&&JSON.stringify(providerCoverage.get(geographyId))!==JSON.stringify(data.providerCoverage);
      if(geographyId&&Array.isArray(data.providerCoverage))providerCoverage.set(geographyId,data.providerCoverage);
      const rows = data.catalog ?? data.observations;
      if (disposed || !Array.isArray(rows)) return;
      const published = (rows as CatalogObservation[]).filter(row => !geographyId || row.geographyId === geographyId).map(normalizeObservation);
      const merged = new Map(activeCatalog.map(row => [row.id, row]));
      let changed=false;
      for (const row of published) { if(JSON.stringify(merged.get(row.id))!==JSON.stringify(row))changed=true;merged.set(row.id,row); }
      if(!changed&&!coverageChanged)return;
      const filterState = [...root.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-catalog-search], [data-catalog-filter]')].map(e=>({selector:e.matches('[data-catalog-search]') ? '[data-catalog-search]' : `[data-catalog-filter=${e.dataset.catalogFilter}]`,value:e.value}));
      activeCatalog = [...merged.values()];
      update();
      for (const f of filterState) { const field=root.querySelector<HTMLInputElement|HTMLSelectElement>(f.selector); if (field) field.value=f.value; }
      renderCatalogRows();
    } catch { catalogLoads.delete(path); }
  }

  const themeObserver = new MutationObserver(() => { paint(); void loadLocalBoundary(selectedId,false); });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });

  const onResize = () => map.invalidateSize();
  window.addEventListener('resize', onResize);
  // The atlas is created while Geography tools are hidden; recompute once that panel is shown.
  const sizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (disposed || !mapEl?.clientWidth || !mapEl.clientHeight) return;
    map.invalidateSize();
  });
  if (mapEl && sizeObserver) sizeObserver.observe(mapEl);

  return () => {
    if(countyMode)retainedCountyView={id:selectedId,tab:countyTab,period:countyPeriod,trend:countyTrend};
    unsubscribeGeography();
    disposeGeographicSearch();
    cancelAnimationFrame(revealFrame);
    root.removeEventListener('click', onNavigate);
    root.removeEventListener('keydown', onCountyKey);
    root.querySelector('[data-geography-tools]')?.removeEventListener('toggle', onGeographyToggle);
    countrySelect.removeEventListener('change', onCountry);
    admin1.removeEventListener('change', onAdmin1);
    admin2.removeEventListener('change', onAdmin2);
    admin3.removeEventListener('change', onAdmin3);
    sourceArea.removeEventListener('change', onSourceArea);
    select?.removeEventListener('change', onMetric);
    window.removeEventListener('resize', onResize);
    sizeObserver?.disconnect();
    themeObserver.disconnect();
    root.removeEventListener('input', onCatalogFilter);
    root.removeEventListener('change', onCatalogFilter);
    catalogRequest.abort();
    disposeTrends?.();
    disposed = true;
    boundaryRevision++; localLayer?.remove();
    map.stop();
    map.remove();
  };
}
