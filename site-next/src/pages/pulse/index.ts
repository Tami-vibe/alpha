/// <reference types="vite/client" />
/**
 * Market Pulse — research dashboard.
 *
 * Ops terminal: stake KPIs → where (atlas/charts) → sector drill.
 * - Overview: balances, verified trends, atlas, sector stake (no fabricated series)
 * - Sector screens: region filter scopes figures and geo-tagged charts; compare charts = All only
 * - Every figure shows its source; CSV export; hash routing (/pulse/#fuel)
 */
import { initializePage } from '../../shared/layout';
import './style.css';
import { resolvePulseTheme } from './theme';
import { explainMetric } from '../../pulse/data-platform/schemas/metric';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import {
  GROUPS,
  DEMOGRAPHICS,
  PULSE_META,
  type PulseSection,
  type PulseEntry,
  type Region,
} from '../../data/pulse';
import {
  US_FUEL_MONTHLY,
  US_CLOTHING_MONTHLY,
  EU_ELECTRICITY_SEMESTERS,
  EU_GAS_SEMESTERS,
  FOOD_SHARE_BY_REGION,
  EU_SPENDING_SPLIT,
  EU_BEV_SHARE,
  US_REVPAR_MONTHLY,
  US_TOP_HOTEL_MARKETS,
  US_TRAVEL_SPLIT,
  US_RESTAURANT_SALES,
  US_TRAVEL_HISTORY,
  AFRICA_FUEL_BY_COUNTRY,
  GCC_RETAIL_BY_COUNTRY,
  FASHION_GROWTH_BY_REGION,
  LUXURY_MARKET_SIZE,
  GEN_SPENDING,
  GENZ_LUXURY_VS,
} from '../../data/pulse-timeseries';
import { PULSE_ICONS, renderFlag } from './icons';
import {
  lineChart,
  barChart,
  shareChart,
  dumbbellChart,
  magnitude,
  setChartText,
  syncChartPalette,
  mountPulseCharts,
  wirePulseTooltips,
  CHART_COLORS,
  type Point,
} from './charts';
import { renderAtlasMarkup, wireAtlas } from './atlas';
import {geographicSelection} from './geographic-state';
import {renderSharedGeographicControls,wireSharedGeographicControls,renderGeographicBreadcrumbs,placeKind} from './geographic-ui';
import {GEO_NODES} from '../../pulse/data-platform/schemas/hierarchy';
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {renderSectorShell,mountSectorIntelligence,sectorRowsToCsv} from './sector-intelligence';
import {renderCoverageScreen,mountCoverage} from './coverage-map';

initializePage('pulse');
initializeSecondaryNavigation();

/* ============================================================
 * Theme — adapts site `.theme-dark` / `.theme-light` (base.css)
 * ============================================================ */
const THEME_KEY = 'alpha-pulse-theme';

function currentTheme(): 'light' | 'dark' {
  return document.documentElement.classList.contains('theme-dark') ? 'dark' : 'light';
}

function applyTheme(theme: 'light' | 'dark', persist = true): void {
  document.documentElement.classList.toggle('theme-dark', theme === 'dark');
  document.documentElement.classList.toggle('theme-light', theme === 'light');
  document.documentElement.dataset.theme = theme;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* private mode */ }
  }
  syncChartPalette();
}

function initTheme(): void {
  let stored: string | null = null;
  try { stored = localStorage.getItem(THEME_KEY); } catch { stored = null; }
  applyTheme(resolvePulseTheme(stored), false);
}

initTheme();

/* ============================================================
 * Glossary — plain-English definitions for technical terms
 * ============================================================ */
const GLOSSARY: Record<string, string> = {
  RevPAR: 'Revenue Per Available Room — total hotel revenue divided by the number of rooms available.',
  SAAR: 'Seasonally Adjusted Annual Rate — monthly sales projected to a full year, removing seasonal swings.',
  PCE: 'Personal Consumption Expenditures — the official US government measure of what households spend.',
  BEV: 'Battery Electric Vehicle — an all-electric car, no gasoline engine.',
  ADR: 'Average Daily Rate — the average price paid per hotel room per night.',
  CAGR: 'Compound Annual Growth Rate — the yearly growth rate if growth were steady year to year.',
  YoY: 'Year-over-Year — compared to the same period one year ago.',
  YTD: 'Year-to-Date — from January 1st to the most recent available date.',
  MSME: 'Micro, Small and Medium Enterprises — all businesses excluding the very largest.',
  BkWh: 'Billion kilowatt-hours — a unit of electricity. One home uses about 10,000 kWh per year.',
  kWh: 'Kilowatt-hour — the unit on your electricity bill.',
};
const GLOSSARY_RE = new RegExp(`\\b(${Object.keys(GLOSSARY).join('|')})\\b`, 'g');

/** Single pass, so a definition is never re-scanned for other terms. */
function withGlossary(text: string): string {
  return escapeHtml(text).replace(GLOSSARY_RE, term =>
    `<abbr class="pulse-term" tabindex="0" data-tip="${escapeHtml(GLOSSARY[term])}">${term}<span class="sr-only"> (${escapeHtml(GLOSSARY[term])})</span></abbr>`);
}

/* ============================================================
 * Utilities
 * ============================================================ */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const REGION_LABEL: Record<Region, string> = {
  US: 'USA',
  CA: 'Canada',
  EU: 'European Union',
  LatAm: 'Latin America',
  Africa: 'Africa',
  MENA: 'Middle East',
  Global: 'Global',
};

/* Geography marks: flags come only from ISO 3166-1 codes (EU uses its reserved code), never from a currency.
 * Multi-country regions (Latin America, Africa, Middle East, GCC) have no flag and get no mark; Global gets 🌐. */
const GLOBAL_MARK = '◎';
const REGION_CODE: Partial<Record<Region, string>> = { US: 'US', CA: 'CA', EU: 'EU' };
const COUNTRY_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });
/** Category names used in chart data → ISO code. Regional groups are intentionally absent. */
const PLACE_CODE: Record<string, string> = {
  USA: 'US', CA: 'CA', EU: 'EU', China: 'CN',
  Malawi: 'MW', Rwanda: 'RW', Ghana: 'GH', Morocco: 'MA', Kenya: 'KE', 'South Africa': 'ZA', Egypt: 'EG', Libya: 'LY',
  'Saudi Arabia': 'SA', UAE: 'AE', Kuwait: 'KW', Qatar: 'QA', Oman: 'OM', Bahrain: 'BH',
};

function flagOf(code: string): string { return renderFlag(code); }

function markOf(region: Region, countries?: string[]): string {
  if (countries?.length) return countries.map(flagOf).join('');
  if (region === 'Global') return GLOBAL_MARK;
  const code = REGION_CODE[region];
  return code ? flagOf(code) : '';
}

function geoName(region: Region, countries?: string[]): string {
  return countries?.length ? countries.map(c => COUNTRY_NAMES.of(c) ?? c).join(' + ') : REGION_LABEL[region];
}

/** Decorative mark; the place name beside it carries the meaning for assistive tech. */
function flagSpan(mark: string): string {
  return mark ? `<span class="pulse-flag" aria-hidden="true">${mark}</span>` : '';
}

function geoChip(region: Region, countries?: string[]): string {
  return `<span class="pulse-geo">${flagSpan(markOf(region, countries))}${escapeHtml(geoName(region, countries))}</span>`;
}

/** Prefixes chart category labels with their flag, for the plot, tooltips and data table alike. */
// Canvas labels remain plain text. SVG flags are rendered by the shared HTML component.
const withFlags = (data: Point[]): Point[] => data;

/** ISO dates are calendar days; parse as local so the label never shifts a day by timezone. */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function sourceLink(entry: PulseEntry): string {
  return `<a class="pulse-fig__source" href="${escapeHtml(entry.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.source)}<span class="sr-only"> (opens in new tab)</span> ↗</a>`;
}

function renderFigure(entry: PulseEntry, lead = false): string {
  const region = entry.region ?? 'Global';
  return `
    <li class="pulse-fig${lead ? ' pulse-fig--lead' : ''}" data-region-filter="${region}">
      <p class="pulse-fig__value">${magnitude(entry.value)}</p>
      <p class="pulse-fig__label">${escapeHtml(explainMetric(entry.label,entry.valueUnit,entry.valueNumeric).question)}</p><p class="pulse-fig__context">${escapeHtml(explainMetric(entry.label,entry.valueUnit,entry.valueNumeric).meaning)}</p><details class="pulse-table"><summary>Definition & relevance</summary><p>${withGlossary(entry.label)}. ${escapeHtml(explainMetric(entry.label,entry.valueUnit,entry.valueNumeric).why)}</p></details>
      ${entry.context ? `<p class="pulse-fig__context">${withGlossary(entry.context)}</p>` : ''}
      <p class="pulse-fig__meta">
        ${geoChip(region, entry.countries)}
        <span class="pulse-fig__period">${escapeHtml(entry.period)}</span>
        ${sourceLink(entry)}
      </p>
    </li>`;
}

function uniqueSources(entries: PulseEntry[]): Array<{ source: string; url: string }> {
  const unique = new Map<string, { source: string; url: string }>();
  for (const entry of entries) {
    if (!unique.has(entry.sourceUrl)) unique.set(entry.sourceUrl, { source: entry.source, url: entry.sourceUrl });
  }
  return Array.from(unique.values());
}

function renderSources(entries: PulseEntry[]): string {
  return uniqueSources(entries)
    .map(item => `<li><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.source)}<span class="sr-only"> (opens in new tab)</span> ↗</a></li>`)
    .join('');
}

/* ============================================================
 * CSV Export
 * ============================================================ */

function entriesToCsv(entries: PulseEntry[], sectorName: string): string {
  const header = ['sector', 'label', 'value', 'context', 'region', 'source', 'source_url', 'period', 'last_updated'];
  const rows = entries.map(e =>
    [sectorName, e.label, e.value, e.context ?? '', e.region ?? '', e.source, e.sourceUrl, e.period, e.lastUpdated]
      .map(v => `"${String(v).replace(/"/g, '""')}"`)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

function downloadCsv(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/* ============================================================
 * Charts — each one carries its own title, units, source and data table
 * ============================================================ */

type ChartSpec = {
  title: string;
  subtitle: string;
  source: string;
  note?: string;
  /** Set when the whole chart is about one place; per-category flags cover the rest. */
  geo?: Region;
  render: () => string;
  table: Array<[string, string]>;
};

const usd2 = (n: number) => `$${n.toFixed(2)}`;
const pct = (n: number) => `${n}%`;
const tableOf = (data: Point[], format: (n: number) => string): Array<[string, string]> =>
  data.map(d => [d.x, d.high !== undefined ? `${format(d.y)}–${format(d.high)}` : format(d.y)]);
const sortDesc = (data: Point[]) => [...data].sort((a, b) => b.y - a.y);
const highlightLast = (data: Point[]) => data.map((_, i) => (i === data.length - 1 ? CHART_COLORS.accent : CHART_COLORS.ink));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
const LUXURY_BARS: Point[] = [
  ...LUXURY_MARKET_SIZE.filter(d => !d.x.startsWith('2026')),
  { x: '2026 forecast', y: LUXURY_MARKET_SIZE.find(d => d.x === '2026 low')?.y ?? 0, high: LUXURY_MARKET_SIZE.find(d => d.x === '2026 high')?.y },
];
const FOOD_SORTED = withFlags(sortDesc(FOOD_SHARE_BY_REGION));
const AFRICA_SORTED = withFlags(sortDesc(AFRICA_FUEL_BY_COUNTRY));
const GCC_FLAGGED = withFlags(GCC_RETAIL_BY_COUNTRY);
const FASHION_GLOBAL = FASHION_GROWTH_BY_REGION.find(d => d.x === 'Global')?.y ?? 0;
const FASHION_MARKETS = withFlags(sortDesc(FASHION_GROWTH_BY_REGION.filter(d => d.x !== 'Global')));
const TRAVEL_TOTAL = US_TRAVEL_SPLIT.reduce((sum, d) => sum + d.value, 0);
const SHARE_COLORS = [CHART_COLORS.accent, CHART_COLORS.ink, '#8a8f98', '#d4d7dc'];

const CHARTS: Record<string, ChartSpec[]> = {
  food: [{
    title: 'Food share of household budget by region',
    subtitle: 'Comparative share, 2026 — shown under All regions only',
    source: 'USDA ERS · Statistics Canada · Eurostat · World Data Lab',
    note: 'US figure is a share of disposable income; the others are shares of household spending, so read the gap as indicative.',
    render: () => barChart({ data: FOOD_SORTED, horizontal: true, colors: FOOD_SORTED.map(d => (d.x === 'LatAm' ? CHART_COLORS.accent : CHART_COLORS.ink)), format: pct, ariaLabel: 'Food share of household budget by region, 2026' }),
    table: tableOf(FOOD_SORTED, pct),
  }],
  electricity: [{
    title: 'EU household electricity price',
    geo: 'EU',
    subtitle: '€ per kWh, half-year averages',
    source: 'Eurostat',
    render: () => lineChart({ data: EU_ELECTRICITY_SEMESTERS, format: n => `€${n.toFixed(3)}`, ariaLabel: 'EU household electricity price by half-year, 2024 to 2026' }),
    table: tableOf(EU_ELECTRICITY_SEMESTERS, n => `€${n.toFixed(3)}`),
  }, {
    title: 'EU household gas price',
    geo: 'EU',
    subtitle: '€ per kWh, half-year averages',
    source: 'Eurostat',
    render: () => lineChart({ data: EU_GAS_SEMESTERS, format: n => `€${n.toFixed(3)}`, ariaLabel: 'EU household natural gas price by half-year, 2024 to 2026' }),
    table: tableOf(EU_GAS_SEMESTERS, n => `€${n.toFixed(3)}`),
  }],
  fuel: [{
    title: 'US gasoline peaked in May, now back under $4',
    geo: 'US',
    subtitle: 'Regular gasoline, monthly average, $ per gallon, 2026',
    source: 'EIA Weekly Retail Gasoline',
    note: 'November is a partial month.',
    render: () => lineChart({ data: US_FUEL_MONTHLY, format: usd2, ariaLabel: 'US regular gasoline monthly average price, January to November 2026' }),
    table: tableOf(US_FUEL_MONTHLY, usd2),
  }, {
    title: 'Gasoline across Africa',
    geo: 'Africa',
    subtitle: 'Price per litre in US dollars, October 2026',
    source: 'GlobalPetrolPrices / FuelPredict',
    render: () => barChart({ data: AFRICA_SORTED, horizontal: true, color: CHART_COLORS.ink, reference: { value: 1.4, label: 'Africa avg $1.40' }, format: usd2, ariaLabel: 'Gasoline price per litre by African country, October 2026' }),
    table: tableOf(AFRICA_SORTED, usd2),
  }],
  water: [{
    title: 'Where an EU household budget goes',
    geo: 'EU',
    subtitle: 'Share of total household spending, January 2026',
    source: 'Eurostat',
    render: () => shareChart({ data: EU_SPENDING_SPLIT.map((d, i) => ({ ...d, color: SHARE_COLORS[i] })), format: pct, center: { value: pct(EU_SPENDING_SPLIT[0].value), label: EU_SPENDING_SPLIT[0].label }, ariaLabel: 'EU household spending split, January 2026' }),
    table: EU_SPENDING_SPLIT.map(d => [d.label, pct(d.value)]),
  }],
  auto: [{
    title: 'EU electric car share keeps climbing',
    geo: 'EU',
    subtitle: 'Battery-electric share of new car registrations, 2026',
    source: 'ACEA',
    note: 'Periods are cumulative from January.',
    render: () => barChart({ data: EU_BEV_SHARE, colors: highlightLast(EU_BEV_SHARE), format: n => `${n.toFixed(1)}%`, ariaLabel: 'EU battery-electric car market share, cumulative periods 2026' }),
    table: tableOf(EU_BEV_SHARE, n => `${n.toFixed(1)}%`),
  }],
  hotel: [{
    title: 'US hotel revenue per room peaked in June',
    geo: 'US',
    subtitle: 'RevPAR by month, $, 2026',
    source: 'STR / CoStar',
    note: 'February is not in the dataset; the line bridges the gap.',
    render: () => lineChart({ data: US_REVPAR_MONTHLY, categories: MONTHS, format: usd2, tickFormat: n => `$${n.toFixed(0)}`, ariaLabel: 'US hotel RevPAR by month, January to August 2026' }),
    table: tableOf(US_REVPAR_MONTHLY, usd2),
  }, {
    title: 'Top US hotel markets',
    geo: 'US',
    subtitle: 'RevPAR, June 2026, $',
    source: 'STR / CoStar',
    render: () => barChart({ data: US_TOP_HOTEL_MARKETS, horizontal: true, format: usd2, ariaLabel: 'Top US hotel markets by RevPAR, June 2026' }),
    table: tableOf(US_TOP_HOTEL_MARKETS, usd2),
  }],
  travel: [{
    title: 'Domestic leisure is two-thirds of US travel spend',
    geo: 'US',
    subtitle: `US travel spending by segment, 2026, total $${(TRAVEL_TOTAL / 1000).toFixed(2)}T`,
    source: 'U.S. Travel Association',
    render: () => shareChart({ data: US_TRAVEL_SPLIT.map((d, i) => ({ ...d, color: SHARE_COLORS[i] })), format: n => `$${n}B`, center: { value: `${Math.round((US_TRAVEL_SPLIT[0].value / TRAVEL_TOTAL) * 100)}%`, label: US_TRAVEL_SPLIT[0].label }, ariaLabel: 'US travel spending split by segment, 2026' }),
    table: US_TRAVEL_SPLIT.map(d => [d.label, `$${d.value}B`]),
  }, {
    title: 'US travel spending by year',
    geo: 'US',
    subtitle: '$ trillions, nominal',
    source: 'U.S. Travel Association / Tourism Economics',
    render: () => barChart({ data: US_TRAVEL_HISTORY, colors: highlightLast(US_TRAVEL_HISTORY), format: n => `$${n.toFixed(2)}T`, ariaLabel: 'US total travel spending by year, 2022 to 2026' }),
    table: tableOf(US_TRAVEL_HISTORY, n => `$${n.toFixed(2)}T`),
  }],
  restaurant: [{
    title: 'US restaurant sales keep growing',
    geo: 'US',
    subtitle: 'Industry sales, $ trillions, approximate',
    source: 'National Restaurant Association',
    render: () => barChart({ data: US_RESTAURANT_SALES, colors: highlightLast(US_RESTAURANT_SALES), format: n => `$${n.toFixed(2)}T`, ariaLabel: 'US restaurant industry sales by year, 2022 to 2026' }),
    table: tableOf(US_RESTAURANT_SALES, n => `$${n.toFixed(2)}T`),
  }],
  fashion: [{
    title: 'Expected fashion growth by market',
    subtitle: 'Forecast growth, 2026, %',
    source: 'McKinsey & BoF State of Fashion',
    note: 'Dashed line marks the global forecast.',
    render: () => barChart({ data: FASHION_MARKETS, horizontal: true, reference: { value: FASHION_GLOBAL, label: `${GLOBAL_MARK} Global ${FASHION_GLOBAL.toFixed(1)}%` }, format: n => `${n.toFixed(1)}%`, ariaLabel: 'Expected 2026 fashion growth by market against the global forecast' }),
    table: tableOf(withFlags(FASHION_GROWTH_BY_REGION), n => `${n.toFixed(1)}%`),
  }, {
    title: 'US clothing-store sales',
    geo: 'US',
    subtitle: 'Monthly, seasonally adjusted, $ billions, 2026',
    source: 'US Census via FRED',
    render: () => lineChart({ data: US_CLOTHING_MONTHLY, format: n => `$${n.toFixed(1)}B`, ariaLabel: 'US clothing-store monthly sales, January to July 2026' }),
    table: tableOf(US_CLOTHING_MONTHLY, n => `$${n.toFixed(1)}B`),
  }],
  luxury: [{
    title: 'Personal luxury returns to growth in 2026',
    geo: 'Global',
    subtitle: 'Global personal luxury goods market, € billions',
    source: 'Bain & Altagamma',
    note: '2026 is a forecast range; the lighter cap spans low to high.',
    render: () => barChart({ data: LUXURY_BARS, colors: highlightLast(LUXURY_BARS), format: n => `€${n}B`, ariaLabel: 'Global personal luxury goods market, 2024, 2025 and 2026 forecast range' }),
    table: tableOf(LUXURY_BARS, n => `€${n}B`),
  }, {
    title: 'GCC retail market by country',
    geo: 'MENA',
    subtitle: '$ billions, 2024 baseline',
    source: 'Alpen Capital',
    render: () => barChart({ data: GCC_FLAGGED, horizontal: true, format: n => `$${n}B`, ariaLabel: 'GCC retail market size by country, 2024' }),
    table: tableOf(GCC_FLAGGED, n => `$${n}B`),
  }],
  demographics: [{
    title: 'Gen Z and Millennials drive the next decade',
    geo: 'Global',
    subtitle: 'Global consumer spending by generation, $ trillions',
    source: 'World Data Lab × NIQ',
    note: 'Shows the four generations in the source table; 2036 is a forecast.',
    render: () => dumbbellChart({
      rows: GEN_SPENDING.series.map(s => ({ label: s.label, from: s.values[0], to: s.values[1] })),
      fromLabel: GEN_SPENDING.categories[0],
      toLabel: `${GEN_SPENDING.categories[1]} forecast`,
      highlight: 'Gen Z',
      format: n => `$${n.toFixed(1)}T`,
      ariaLabel: 'Global consumer spending by generation, 2026 versus 2036 forecast',
    }),
    table: GEN_SPENDING.series.map(s => [s.label, `$${s.values[0].toFixed(1)}T → $${s.values[1].toFixed(1)}T`]),
  }, {
    title: 'Wealthy Gen Z outspend older buyers on luxury',
    geo: 'Global',
    subtitle: 'Average spend per buyer, H1 2026, $ thousands',
    source: 'Art Basel / UBS',
    render: () => barChart({ data: GENZ_LUXURY_VS, horizontal: true, colors: GENZ_LUXURY_VS.map(d => (d.x.startsWith('Gen Z') ? CHART_COLORS.accent : CHART_COLORS.context)), format: n => `$${n.toFixed(0)}k`, ariaLabel: 'Wealthy Gen Z H1 2026 luxury spending versus other generations' }),
    table: tableOf(GENZ_LUXURY_VS, n => `$${n.toFixed(1)}k`),
  }],
};

function renderChartCard(spec: ChartSpec): string {
  const rows = spec.table.map(([k, v]) => `<tr><th scope="row">${renderFlag(PLACE_CODE[k])}${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('');
  // Cross-region charts (no geo) only belong under "All regions"; scoped charts follow their geo.
  const regionFilter = spec.geo ?? '_compare';
  return `
    <figure class="pulse-chart-card" data-region-filter="${regionFilter}">
      <figcaption class="pulse-chart-card__head">
        ${spec.geo ? geoChip(spec.geo) : '<span class="pulse-geo">Compare</span>'}
        <h3 class="pulse-chart-card__title">${escapeHtml(explainMetric(spec.title,spec.subtitle).question)}</h3>
        <p class="pulse-chart-card__subtitle">${withGlossary(spec.subtitle)}</p>
      </figcaption>
      <p class="pulse-chart-card__subtitle">${escapeHtml(explainMetric(spec.title,spec.subtitle).meaning)}</p><div class="pulse-chart-card__plot">${spec.render()}</div>
      <div class="pulse-chart-card__foot">
        <p>Source: ${escapeHtml(spec.source)}${spec.note ? ` · ${escapeHtml(spec.note)}` : ''}</p>
        <details class="pulse-table">
          <summary>View data table</summary>
          <table><caption class="sr-only">${escapeHtml(spec.title)}</caption><tbody>${rows}</tbody></table>
        </details>
      </div>
    </figure>`;
}

/* ============================================================
 * Layout metrics — charts are drawn at their real pixel width
 * ============================================================ */

type Metrics = { chartWidth: number; fullWidth: number; split: boolean; desktop: boolean };

function measure(): Metrics {
  const desktop = window.innerWidth >= 1024;
  const style = mainContainer ? getComputedStyle(mainContainer) : null;
  const inner = (mainContainer?.clientWidth ?? 800) - (style ? parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) : 0);
  const split = inner >= 980;
  const cardPadding = window.innerWidth < 640 ? 40 : 56;
  const column = split ? (inner - 24) / 2 : inner;
  return { chartWidth: Math.max(260, Math.floor(column - cardPadding)), fullWidth: Math.max(260, Math.floor(inner - cardPadding)), split, desktop };
}

/* ============================================================
 * Screen renderers
 * ============================================================ */

type ScreenGroup = 'overview' | 'essentials' | 'discretionary' | 'demographics' | 'methodology';
type Screen = { id: string; group: ScreenGroup; label: string; icon: string };

const ALL_SECTIONS: PulseSection[] = GROUPS.flatMap(g => g.sections);
const ALL_ENTRIES: PulseEntry[] = [...ALL_SECTIONS.flatMap(s => s.entries), ...DEMOGRAPHICS.entries];

function buildScreenList(): Screen[] {
  const essentials = GROUPS.find(g => g.id === 'essentials')?.sections ?? [];
  const discretionary = GROUPS.find(g => g.id === 'discretionary')?.sections ?? [];
  return [
    { id: 'coverage', group: 'overview', label: 'Coverage map', icon: 'earth' },
    { id: 'overview', group: 'overview', label: 'Overview', icon: 'dashboard' },
    ...essentials.map(s => ({ id: s.id, group: 'essentials' as const, label: s.title, icon: s.icon })),
    ...discretionary.map(s => ({ id: s.id, group: 'discretionary' as const, label: s.title, icon: s.icon })),
    { id: 'demographics', group: 'demographics', label: 'Who is spending', icon: 'users' },
    { id: 'methodology', group: 'methodology', label: 'Methodology', icon: 'book' },
  ];
}

const REGION_ORDER: Region[] = ['US', 'CA', 'EU', 'LatAm', 'Africa', 'MENA', 'Global'];

function renderRegionFilter(entries: PulseEntry[]): string {
  const counts = new Map<string, number>();
  for (const e of entries) counts.set(e.region ?? 'Global', (counts.get(e.region ?? 'Global') ?? 0) + 1);
  if (counts.size < 2) return '';
  const button = (value: string, label: string, count: number, mark = '') =>
    `<button type="button" class="pulse-filter__btn" data-region="${value}" aria-pressed="${value === activeRegion}">${flagSpan(mark)}${escapeHtml(label)} <span class="pulse-filter__count">${count}</span></button>`;
  return `
    <div class="pulse-filter" role="group" aria-label="Show figures for region">
      ${button('All', 'All regions', entries.length)}
      ${REGION_ORDER.filter(r => counts.has(r)).map(r => button(r, REGION_LABEL[r], counts.get(r) ?? 0, markOf(r))).join('')}
    </div>`;
}

function renderScreenHead(eyebrow: string, title: string, icon: string, summary: string, family: string | null = null): string {
  return `
    <header class="pulse-screen__head"${family ? ` data-family="${family}"` : ''}>
      <div class="pulse-screen__title-row">
        ${icon ? `<span class="pulse-screen__icon" aria-hidden="true">${icon}</span>` : ''}
        <div class="pulse-screen__titles">
          <p class="pulse-screen__eyebrow">${family ? '<span class="pulse-family" aria-hidden="true"></span>' : ''}${escapeHtml(eyebrow)}</p>
          <h1 class="pulse-screen__title" tabindex="-1">${escapeHtml(title)}</h1>
        </div>
      </div>
      <p class="pulse-screen__summary">${withGlossary(summary)}</p>
    </header>`;
}

function renderCharts(id: string, metrics: Metrics): string {
  const specs = CHARTS[id] ?? [];
  if (specs.length === 0) return '';
  const split = metrics.split && specs.length > 1;
  return `<section class="pulse-charts${split ? ' is-split' : ''}" aria-label="Charts">${specs.map(s => renderChartCard(s)).join('')}</section>`;
}

function renderFigureBlocks(entries: PulseEntry[]): string {
  const lead = entries.slice(0, 3);
  const rest = entries.slice(3);
  return `
    <section class="pulse-terminal" aria-label="Industry stake and where spending concentrates">
      <div class="pulse-terminal__stake" data-figure-group aria-labelledby="key-figures">
        <div class="pulse-block__head">
          <h2 class="pulse-block__title" id="key-figures">At stake</h2>
          <p class="pulse-block__count" data-filter-count aria-live="polite">${entries.length} figures</p>
        </div>
        <ul class="pulse-figs pulse-figs--lead">${lead.map(e => renderFigure(e, true)).join('')}</ul>
      </div>
      <div class="pulse-terminal__where"><!--charts--></div>
    </section>
    ${rest.length ? `
    <section class="pulse-block" data-figure-group aria-labelledby="more-figures">
      <h2 class="pulse-block__title" id="more-figures">More figures</h2>
      <ul class="pulse-figs">${rest.map(e => renderFigure(e)).join('')}</ul>
    </section>` : ''}
    <details class="pulse-sources">
      <summary>All sources (${uniqueSources(entries).length})</summary>
      <ul>${renderSources(entries)}</ul>
    </details>`;
}

/** Category families are told apart by neutral marker styles (solid, soft, outline), not hues. */
type Family = 'essentials' | 'discretionary' | 'people';
const familyOf = (screenId: string): Family | null =>
  screenId === 'demographics' ? 'people'
    : (GROUPS.find(g => g.sections.some(s => s.id === screenId))?.id as Family | undefined) ?? null;

function renderOverviewScreen(): string {
  const genz = DEMOGRAPHICS.entries.find(e => e.id === 'genz-spend');

  const row = (family: Family, id: string, title: string, icon: string, entry?: PulseEntry, count = 0) => `
    <li><a class="pulse-row" href="#${id}" data-family="${family}">
      <span class="pulse-chip" aria-hidden="true">${PULSE_ICONS[icon] ?? ''}</span>
      <span class="pulse-row__title">${escapeHtml(title)}</span>
      ${entry ? `<span class="pulse-row__value">${magnitude(entry.value)}</span><span class="pulse-row__label">${flagSpan(markOf(entry.region ?? 'Global', entry.countries))}${escapeHtml(entry.label)}</span>` : ''}
      <span class="pulse-row__count">${count} figures<span aria-hidden="true"> →</span></span>
    </a></li>`;
  const group = (family: Family, title: string, hint: string, body: string) => `
    <div class="pulse-group" data-family="${family}">
      <div class="pulse-group__head">
        <h3 class="pulse-eyebrow"><span class="pulse-family" aria-hidden="true"></span>${escapeHtml(title)}</h3>
        ${hint ? `<p class="pulse-block__hint">${escapeHtml(hint)}</p>` : ''}
      </div>
      ${body}
    </div>`;

  const foodCompare = `<div class="pulse-food-ledger" role="list" aria-label="Food budget comparison">${FOOD_SORTED.map(d => `<div role="listitem"><span>${renderFlag(PLACE_CODE[d.x])}${escapeHtml(d.x)}</span><strong>${pct(d.y)}</strong><meter min="0" max="50" value="${d.y}" aria-label="${escapeHtml(d.x)} food share">${pct(d.y)}</meter></div>`).join('')}</div><p class="pulse-ledger-note">2026 estimates · USDA ERS / national statistics. US: share of disposable income; others: household spending. Different denominators, not a like-for-like ranking.</p>`;

  return `
    <header class="pulse-ops">
      <div class="pulse-ops__head">
        <h1 class="pulse-ops__title" tabindex="-1">Consumer intelligence</h1>
        <p class="pulse-ops__meta">${ALL_ENTRIES.length} verified figures · ${escapeHtml(PULSE_META.lastRefresh)} refresh</p>
      </div>
      <div data-geo-identity class="pulse-geo-identity" aria-live="polite"></div>
      <div data-county-geography hidden></div>
      <div class="pulse-ops__kpis" data-geo-kpis aria-label="Selected geography indicators" aria-live="polite"></div>
    </header>

    <section data-county-dashboard hidden aria-label="County intelligence"></section>
    <details class="pulse-geography-tools" data-geography-tools open>
    <summary>Geography & measurement tools</summary>
    <section class="pulse-ops__grid" aria-label="Markets and geography">
      <div class="pulse-ops__atlas" data-atlas-host>${renderAtlasMarkup()}</div>
      <aside class="pulse-market-module" aria-label="Market comparison">
        <div class="pulse-block__head"><h2 class="pulse-block__title">Market watch</h2><span class="pulse-block__hint" data-market-scope>World</span></div>
        <div data-market-ranking></div>
      </aside>
    </section>
    </details>

    <section class="pulse-block pulse-catalog-workspace" data-catalog-workspace aria-label="Consumer data explorer"></section>
    <section class="pulse-ops__compare" aria-label="Food budget comparison">
      <div class="pulse-block__head"><h2 class="pulse-block__title">Food budget snapshot</h2><span class="pulse-block__hint">Regional context · 2026</span></div>
      <div data-geo-food>${foodCompare}</div>
    </section>

    <section class="pulse-block" data-sector-section aria-labelledby="explore">
      <div class="pulse-block__head">
        <h2 class="pulse-block__title" id="explore">Sector library</h2>
        <p class="pulse-block__hint">Browse all coverage in a separate sector view</p>
      </div>
      <div class="pulse-explore" data-geo-sectors>
        ${GROUPS.map(g => group(g.id as Family, g.title, '', `<ul class="pulse-rows">${g.sections.map(s => row(g.id as Family, s.id, s.title, s.icon, s.entries[0], s.entries.length)).join('')}</ul>`)).join('')}
        ${group('people', 'People', '', `<ul class="pulse-rows">${row('people', 'demographics', DEMOGRAPHICS.title, DEMOGRAPHICS.icon, genz, DEMOGRAPHICS.entries.length)}</ul>`)}
      </div>
    </section>
  `;
}

function renderSectorScreen(section: PulseSection, groupLabel: string, metrics: Metrics): string {
  return renderSectorShell(section.id,selectedGeography.getId());
}

function renderDemographicsScreen(metrics: Metrics): string {
  return renderSectorShell('demographics',selectedGeography.getId());
}

function renderMethodologyScreen(): string {
  return `
    ${renderSectionGeography()}
    ${renderScreenHead('About the data', 'Methodology', PULSE_ICONS.book, PULSE_META.methodology)}
    <section class="pulse-block" aria-labelledby="cadence">
      <h2 class="pulse-block__title" id="cadence">Update cadence</h2>
      <dl class="pulse-facts">
        <div><dt>Last refresh</dt><dd>${formatDate(PULSE_META.lastRefresh)}</dd></div>
        <div><dt>Next scheduled refresh</dt><dd>${formatDate(PULSE_META.nextScheduledRefresh)}</dd></div>
        <div><dt>Figures tracked</dt><dd>${ALL_ENTRIES.length}</dd></div>
        <div><dt>Reusable API</dt><dd><a class="pulse-fig__source" href="/pulse/api/v1/meta.json">/pulse/api/v1/</a> — versioned JSON for Pulse and other products</dd></div>
        <div><dt>Rule</dt><dd>If a number is not verifiable, it is not published. Forecasts and estimates are labelled explicitly.</dd></div>
      </dl>
    </section>
    <section class="pulse-block" aria-labelledby="all-sources">
      <h2 class="pulse-block__title" id="all-sources">All sources (${uniqueSources(ALL_ENTRIES).length})</h2>
      <ul class="pulse-sources__list">${renderSources(ALL_ENTRIES)}</ul>
    </section>
  `;
}

/* ============================================================
 * Routing + render pipeline
 * ============================================================ */

const screens = buildScreenList();
const sidebarContainer = document.querySelector<HTMLElement>('[data-pulse-sidebar]');
const mainContainer = document.querySelector<HTMLElement>('[data-pulse-main]');
const topbarContainer = document.querySelector<HTMLElement>('[data-pulse-topbar]');

const sidebarLink = (s: Screen) =>
  `<a class="pulse-sidebar__link" data-screen="${s.id}" href="#${s.id}"><span class="pulse-sidebar__icon" aria-hidden="true">${PULSE_ICONS[s.icon] ?? ''}</span>${escapeHtml(s.label)}</a>`;

if (sidebarContainer) {
  const group = (label: string, ids: ScreenGroup[]) => {
    const family = ids[0] === 'demographics' ? 'people' : ids[0] === 'essentials' || ids[0] === 'discretionary' ? ids[0] : '';
    return `
      <div class="pulse-sidebar__group"${family ? ` data-family="${family}"` : ''}>
        <p class="pulse-sidebar__group-label">${family ? '<span class="pulse-family" aria-hidden="true"></span>' : ''}${label}</p>
        ${screens.filter(s => ids.includes(s.group)).map(sidebarLink).join('')}
      </div>`;
  };
  sidebarContainer.innerHTML = `
    <button type="button" class="pulse-sidebar__toggle" aria-expanded="false" aria-controls="pulse-nav">
      <span class="pulse-sidebar__icon" aria-hidden="true" data-nav-icon></span>
      <span class="pulse-sidebar__current" data-nav-current></span>
      <span class="pulse-sidebar__hint">Sections<span class="pulse-sidebar__chev" aria-hidden="true"></span></span>
    </button>
    <nav class="pulse-sidebar__nav" id="pulse-nav" aria-label="Pulse sections">
      ${group('Dashboard', ['overview'])}
      ${group('Essentials', ['essentials'])}
      ${group('Discretionary', ['discretionary'])}
      ${group('People', ['demographics'])}
      ${group('About', ['methodology'])}
    </nav>
  `;
  const toggle = sidebarContainer.querySelector<HTMLButtonElement>('.pulse-sidebar__toggle');
  const setOpen = (open: boolean) => {
    sidebarContainer.classList.toggle('is-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
  };
  toggle?.addEventListener('click', () => setOpen(!sidebarContainer.classList.contains('is-open')));
  sidebarContainer.addEventListener('click', e => { if ((e.target as Element).closest('.pulse-sidebar__link')) setOpen(false); });
  sidebarContainer.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sidebarContainer.classList.contains('is-open')) { setOpen(false); toggle?.focus(); }
  });
}

function updateNavToggle(screen: Screen | undefined): void {
  if (!sidebarContainer || !screen) return;
  const icon = sidebarContainer.querySelector<HTMLElement>('[data-nav-icon]');
  const current = sidebarContainer.querySelector<HTMLElement>('[data-nav-current]');
  if (icon) icon.innerHTML = PULSE_ICONS[screen.icon] ?? '';
  if (current) current.textContent = screen.label;
}

function resolveScreen(id: string, metrics: Metrics): { html: string; title: string; entries: PulseEntry[] } {
  if (id === 'coverage') return { html: renderCoverageScreen(), title: 'Coverage map', entries: [] };
  if (id === 'demographics') return { html: renderDemographicsScreen(metrics), title: 'Who is spending', entries: [] };
  if (id === 'methodology') return { html: renderMethodologyScreen(), title: 'Methodology', entries: [] };
  for (const group of GROUPS) {
    const section = group.sections.find(s => s.id === id);
    if (section) return { html: renderSectorScreen(section, group.title, metrics), title: section.title, entries: [] };
  }
  return { html: renderOverviewScreen(), title: 'Overview', entries: [] };
}

let currentScreenId = '';
let currentEntries: PulseEntry[] = [];
let activeRegion = 'All';
let lastMetrics: Metrics | null = null;
let disposeCharts: (() => void) | null = null;
let disposeAtlas: (() => void) | null = null;
let disposeGeographyControls:(()=>void)|null=null;
let disposeSector:(()=>void)|null=null;
let disposeCoverage:(()=>void)|null=null;
let sectorExportRows:CatalogObservation[]=[];
const selectedGeography=geographicSelection();
function renderSectionGeography():string {
  const node=GEO_NODES.find(n=>n.id===selectedGeography.getId())!;
  return `<section class="pulse-sector-geography" aria-label="Selected geographic scope"><h2>${escapeHtml(node.name)}</h2><p>${escapeHtml(placeKind(node))} · ${escapeHtml(node.geoid??node.id)}</p>${renderSharedGeographicControls(node.id)}</section>`;
}

/* Simple mode (default) shows numbers and plain words; details mode adds periods, methods and caveats.
 * Phones always get simple mode (CSS). The choice is a per-browser convenience, so storage may fail safely. */
type PulseMode='simple'|'details';
function readMode():PulseMode{try{return localStorage.getItem('pulse-mode')==='details'?'details':'simple';}catch{return 'simple';}}
function applyMode(mode:PulseMode):void{document.querySelector('.pulse-app')?.setAttribute('data-pulse-mode',mode);try{localStorage.setItem('pulse-mode',mode);}catch{/* private mode: keep in-page only */}}
applyMode(readMode());

function updateTopbar(screenId: string, title: string): void {
  if (!topbarContainer) return;
  const groupLabel = screenId === 'overview' ? ''
    : screenId === 'demographics' ? 'People'
    : screenId === 'methodology' ? 'About'
    : (GROUPS.find(g => g.sections.some(s => s.id === screenId))?.title ?? '');
  const theme = currentTheme();
  const themeIcon = theme === 'dark' ? PULSE_ICONS.sun : PULSE_ICONS.moon;
  const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  topbarContainer.innerHTML = `
    <nav class="pulse-topbar__crumb" aria-label="Breadcrumb">
      ${renderGeographicBreadcrumbs(selectedGeography.getId(),title,screenId)}
    </nav>
    <div class="pulse-topbar__meta">
      <span class="pulse-topbar__verified">Catalog baseline <strong>${formatDate(PULSE_META.lastRefresh)}</strong></span>
      <button type="button" class="pulse-topbar__mode" data-mode-toggle aria-pressed="${readMode()==='details'}" title="Show periods, methods and source details"><span class="pulse-topbar__mode-track" aria-hidden="true"></span>Details</button>
      <button type="button" class="pulse-topbar__theme" data-theme-toggle aria-label="${themeLabel}" title="${themeLabel}">${themeIcon}</button>
      ${sectorExportRows.length||currentEntries.length ? `<button type="button" class="pulse-topbar__export" data-export-csv>Export CSV<span class="sr-only"> for ${escapeHtml(title)}</span></button>` : ''}
    </div>
  `;
  if(selectedGeography.getNotice())topbarContainer.insertAdjacentHTML('afterbegin',`<p role="alert">${escapeHtml(selectedGeography.getNotice())}</p>`);
  topbarContainer.querySelectorAll<HTMLAnchorElement>('[data-geographic-crumb]').forEach(link=>link.addEventListener('click',event=>{
    event.preventDefault();const id=link.dataset.geographicCrumb!;selectedGeography.select(id);
    if(event.detail===0)topbarContainer.querySelector<HTMLAnchorElement>(`[data-geographic-crumb="${id}"]`)?.focus({preventScroll:true});
  }));
  topbarContainer.querySelector<HTMLButtonElement>('[data-mode-toggle]')?.addEventListener('click', event => {
    const button=event.currentTarget as HTMLButtonElement,next:PulseMode=button.getAttribute('aria-pressed')==='true'?'simple':'details';
    applyMode(next);button.setAttribute('aria-pressed',String(next==='details'));
  });
  topbarContainer.querySelector<HTMLButtonElement>('[data-theme-toggle]')?.addEventListener('click', () => {
    applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    mountScreen(currentScreenId || 'overview', false);
  });
  topbarContainer.querySelector<HTMLButtonElement>('[data-export-csv]')?.addEventListener('click', () => {
    downloadCsv(`pulse-${selectedGeography.getId()}-${screenId}-${PULSE_META.lastRefresh}.csv`,sectorExportRows.length?sectorRowsToCsv(sectorExportRows):entriesToCsv(currentEntries, title));
  });
}

function applyRegion(region: string): void {
  if (!mainContainer) return;
  activeRegion = region;
  mainContainer.querySelectorAll<HTMLButtonElement>('.pulse-filter__btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.region === region)));
  let visibleFigures = 0;
  mainContainer.querySelectorAll<HTMLElement>('[data-region-filter]').forEach(item => {
    const scope = item.dataset.regionFilter ?? '';
    const match = region === 'All' || scope === region;
    item.hidden = !match;
    if (match && item.classList.contains('pulse-fig')) visibleFigures++;
  });
  mainContainer.querySelectorAll<HTMLElement>('[data-figure-group]').forEach(group => {
    group.hidden = !group.querySelector('.pulse-fig[data-region-filter]:not([hidden])');
  });
  mainContainer.querySelectorAll<HTMLElement>('.pulse-charts').forEach(section => {
    section.hidden = !section.querySelector('.pulse-chart-card:not([hidden])');
  });
  mainContainer.querySelectorAll<HTMLElement>('.pulse-terminal__where').forEach(pane => {
    pane.hidden = !pane.querySelector('.pulse-chart-card:not([hidden])');
  });
  const countEl = mainContainer.querySelector<HTMLElement>('[data-filter-count]');
  if (countEl) {
    countEl.textContent = region === 'All'
      ? `${visibleFigures} figures`
      : `${visibleFigures} of ${currentEntries.length} figures · ${REGION_LABEL[region as Region] ?? region}`;
  }
}

function mountScreen(id: string, moveFocus: boolean): void {
  if (!mainContainer) return;
  if (id !== currentScreenId) activeRegion = 'All';
  const metrics = measure();
  lastMetrics = metrics;
  const tablet = window.innerWidth >= 640;
  syncChartPalette();
  setChartText(metrics.desktop ? 18 : tablet ? 15 : 13, metrics.desktop ? 18 : tablet ? 16 : 14);
  disposeCharts?.();
  disposeAtlas?.();
  disposeGeographyControls?.();
  disposeSector?.();
  disposeCoverage?.(); disposeCoverage=null;
  sectorExportRows=[];
  mainContainer.classList.remove('pulse-county-mode');
  const { html, title, entries } = resolveScreen(id, metrics);
  const sameScreen = id === currentScreenId;
  currentScreenId = id;
  currentEntries = entries;
  mainContainer.innerHTML = `<div class="pulse-screen${sameScreen ? '' : ' is-entering'}" data-screen-id="${id}">${html}</div>`;
  disposeAtlas = wireAtlas(mainContainer);
  disposeGeographyControls=wireSharedGeographicControls(mainContainer,selectedGeography);

  document.querySelectorAll<HTMLElement>('.pulse-sidebar__link').forEach(link => {
    const active = link.dataset.screen === id;
    link.classList.toggle('is-active', active);
    if (active) {
      link.setAttribute('aria-current', 'page');
      link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else link.removeAttribute('aria-current');
  });
  updateNavToggle(screens.find(s => s.id === id));

  updateTopbar(id, title);
  // Coverage map: a ready place opens its first ready industry for that place.
  if(id==='coverage')disposeCoverage=mountCoverage(mainContainer,(geoId,sector)=>{selectedGeography.select(geoId);window.location.hash=sector;});
  disposeSector=mountSectorIntelligence(mainContainer,id,selectedGeography.getId(),rows=>{sectorExportRows=rows;updateTopbar(id,title);});
  mainContainer.querySelectorAll<HTMLButtonElement>('.pulse-filter__btn').forEach(btn =>
    btn.addEventListener('click', () => applyRegion(btn.dataset.region ?? 'All')));
  if (activeRegion !== 'All') applyRegion(activeRegion);

  document.title = `${title} · Market Pulse · Alpha Digital`;
  if (moveFocus) {
    window.scrollTo({ top: 0 });
    mainContainer.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }

  disposeCharts = id === 'methodology' ? mountPulseCharts(mainContainer) : null;
}

function handleHashChange(moveFocus = true): void {
  selectedGeography.sync();
  const hash = window.location.hash.replace('#', '').trim();
  mountScreen(screens.some(s => s.id === hash) ? hash : hash ? 'overview' : 'coverage', moveFocus); // no hash: start on the Coverage map
}

if (mainContainer) wirePulseTooltips(mainContainer);
window.addEventListener('hashchange', () => handleHashChange(true));
selectedGeography.subscribe(()=>{
  const hash=window.location.hash.slice(1)||'coverage';
  if(hash!==currentScreenId)return;
  if(currentScreenId==='overview')updateTopbar(currentScreenId,'Overview');
  else mountScreen(currentScreenId,false);
});

let resizeTimer = 0;
window.addEventListener('resize', () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    const next = measure();
    if (!lastMetrics || (Math.abs(next.chartWidth - lastMetrics.chartWidth) < 24 && next.split === lastMetrics.split && next.desktop === lastMetrics.desktop)) return;
    mountScreen(currentScreenId, false);
  }, 150);
});

handleHashChange(false);
document.fonts?.ready.then(() => mountScreen(currentScreenId, false));
