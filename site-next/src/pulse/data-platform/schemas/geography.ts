import { PULSE_GEOGRAPHY_OVERRIDES, type PulseEntry } from '../../../data/pulse';
/**
 * Verified geographic series for the Pulse atlas + v1 geography API.
 * Adapts pulse-timeseries.ts country/region rows — never invents missing places.
 */
import {
  AFRICA_FUEL_BY_COUNTRY,
  GCC_RETAIL_BY_COUNTRY,
  FOOD_SHARE_BY_REGION,
  FASHION_GROWTH_BY_REGION,
} from '../../../data/pulse-timeseries';
import type { ForecastStatus } from './metric';

export type AtlasPlace = {
  id: string;
  label: string;
  iso?: string;
  lat: number;
  lon: number;
  value: number;
  formatted: string;
  period: string;
  source: string;
  sourceUrl?: string;
  status: ForecastStatus;
};

export type AtlasMetric = {
  id: string;
  label: string;
  unit: string;
  description: string;
  higherIs: 'costlier' | 'larger' | 'growth';
  places: AtlasPlace[];
};

/** Centroids for verified Pulse places — adapted from cinematic-globe HUBS + ISO coverage. */
const COORDS: Record<string, { lat: number; lon: number; iso?: string }> = {
  USA: { lat: 39.8, lon: -98.5, iso: 'US' },
  CA: { lat: 56.1, lon: -106.3, iso: 'CA' },
  EU: { lat: 50.1, lon: 10.4,  },
  China: { lat: 35.9, lon: 104.2, iso: 'CN' },
  LatAm: { lat: -14.2, lon: -51.9 },
  Libya: { lat: 26.3, lon: 17.2, iso: 'LY' },
  Egypt: { lat: 26.8, lon: 30.8, iso: 'EG' },
  'South Africa': { lat: -30.6, lon: 22.9, iso: 'ZA' },
  Kenya: { lat: -0.2, lon: 37.9, iso: 'KE' },
  Morocco: { lat: 31.8, lon: -7.1, iso: 'MA' },
  Ghana: { lat: 7.9, lon: -1.0, iso: 'GH' },
  Rwanda: { lat: -1.9, lon: 29.9, iso: 'RW' },
  Malawi: { lat: -13.3, lon: 34.3, iso: 'MW' },
  'Saudi Arabia': { lat: 23.9, lon: 45.1, iso: 'SA' },
  UAE: { lat: 23.4, lon: 53.8, iso: 'AE' },
  Kuwait: { lat: 29.3, lon: 47.5, iso: 'KW' },
  Qatar: { lat: 25.4, lon: 51.2, iso: 'QA' },
  Oman: { lat: 21.5, lon: 55.9, iso: 'OM' },
  Bahrain: { lat: 26.0, lon: 50.5, iso: 'BH' },
  Global: { lat: 12, lon: 20 },
};

function placeFrom(
  label: string,
  value: number,
  formatted: string,
  period: string,
  source: string,
  status: ForecastStatus = 'actual',
): AtlasPlace | null {
  const coords = COORDS[label];
  if (!coords) return null;
  return {
    id: coords.iso ?? label.toLowerCase().replace(/\s+/g, '-'),
    label,
    iso: coords.iso,
    lat: coords.lat,
    lon: coords.lon,
    value,
    formatted,
    period,
    source,
    sourceUrl: source === 'GlobalPetrolPrices' ? 'https://www.globalpetrolprices.com/gasoline_prices/' : source === 'Alpen Capital' ? 'https://alpencapital.com/research/' : source === 'McKinsey State of Fashion' ? 'https://www.mckinsey.com/industries/retail/our-insights/state-of-fashion' : 'https://www.ers.usda.gov/data-products/food-expenditure-series',
    status,
  };
}

function placesFromSeries(
  series: { x: string; y: number }[],
  format: (n: number) => string,
  period: string,
  source: string,
  status: ForecastStatus = 'actual',
): AtlasPlace[] {
  return series
    .map(point => placeFrom(point.x, point.y, format(point.y), period, source, status))
    .filter((p): p is AtlasPlace => p !== null);
}

export const ATLAS_METRICS: AtlasMetric[] = [
  {
    id: 'africa-fuel',
    label: 'Africa gasoline price',
    unit: 'USD / litre',
    description: 'Retail gasoline by country. Only countries with a verified October 2026 reading are shown.',
    higherIs: 'costlier',
    places: placesFromSeries(AFRICA_FUEL_BY_COUNTRY, n => `$${n.toFixed(2)}`, 'Oct 2026', 'GlobalPetrolPrices', 'actual'),
  },
  {
    id: 'gcc-retail',
    label: 'GCC retail market size',
    unit: 'USD billions',
    description: 'Retail market size by GCC country from the Alpen Capital baseline.',
    higherIs: 'larger',
    places: placesFromSeries(GCC_RETAIL_BY_COUNTRY, n => `$${n}B`, '2024', 'Alpen Capital', 'actual'),
  },
  {
    id: 'food-share',
    label: 'Food share of household budget',
    unit: '% of spending',
    description: 'Published country and regional food shares. US uses disposable income; other rows use household spending. No inferred country splits.',
    higherIs: 'larger',
    places: placesFromSeries(FOOD_SHARE_BY_REGION, n => `${n}%`, '2026', 'USDA ERS / national stats', 'estimate'),
  },
  {
    id: 'fashion-growth',
    label: 'Fashion growth 2026',
    unit: '% growth',
    description: 'Expected fashion market growth by region from McKinsey State of Fashion.',
    higherIs: 'growth',
    places: placesFromSeries(FASHION_GROWTH_BY_REGION, n => `${n.toFixed(1)}%`, '2026', 'McKinsey State of Fashion', 'forecast'),
  },
];

/** Source-specific scope overrides precede broad presentation regions. */
export function entryGeography(entry: PulseEntry): string {
  return PULSE_GEOGRAPHY_OVERRIDES[entry.id] ?? (entry.countries?.length === 1 ? entry.countries[0] : entry.region === 'Global' ? 'world' : entry.region ?? 'world');
}
