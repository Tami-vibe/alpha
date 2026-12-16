import { PULSE_META } from '../../../data/pulse';
/**
 * Shared Pulse metric schemas — adapted from site-next/src/data/pulse.ts types.
 * Keep this module free of UI so other apps can import the same contract.
 */
export type ForecastStatus = 'actual' | 'estimate' | 'forecast';

export type PulseMetricRecord = {
  geographyId?: string;
  id: string;
  label: string;
  value: string;
  valueNumeric?: number;
  valueUnit?: string;
  context?: string;
  region?: string;
  countries?: string[];
  source: string;
  sourceUrl: string;
  period: string;
  lastUpdated: string;
  status: ForecastStatus;
};

export type PulseMetaRecord = {
  version: string;
  apiVersion: 'v1';
  lastRefresh: string;
  nextScheduledRefresh: string;
  methodology: string;
  figureCount: number;
};

export type PulseGeographyPoint = {
  sourceUrl?: string;
  metricId: string;
  placeId: string;
  label: string;
  iso?: string;
  lat: number;
  lon: number;
  value: number;
  formatted: string;
  unit: string;
  period: string;
  source: string;
  status: ForecastStatus;
};

export function inferStatus(period: string, label: string, context = ''): ForecastStatus {
  if ((period.match(/20\d{2}/g) ?? []).some(year=>Number(year)>Number(PULSE_META.lastRefresh.slice(0,4)))) return 'forecast';
  const hay = `${period} ${label} ${context}`.toLowerCase();
  if (/\bforecast|projected|outlook|expected\b/.test(hay)) return 'forecast';
  if (/\bestimate|\bapprox|\babout\b|~/.test(hay)) return 'estimate';
  return 'actual';
}

/** One source record/cell, not an additive or deduplicated economic total. */
export type CatalogObservation = {
  metadata?: ObservationMetadata;
  providerSeriesId?: string;
  license?: { id: string; url: string; attribution: string; redistribution: 'permitted' | 'restricted' | 'unknown' };
  currency?: string; priceBasis?: 'current-prices' | 'constant-prices' | 'chain-linked' | 'not-applicable' | 'unknown';
  statisticalDefinition?: string; providerUpdatedAt?: string;
  suppressionStatus?: 'not-suppressed' | 'suppressed' | 'missing' | 'unknown';
  statisticalGeography?: { scheme: 'NUTS'; code: string; vintage: string; correspondenceUrl: string };
  releaseId?: string;
  components?: { structureClasses: Record<string, number>; reportedOnly: number | null };
  industry?: ({ classification: 'NAICS'; vintage: string | null } | { classification: 'NACE' | 'ATECO'; vintage: string }) & { code: string; sector: string; dimensions: Record<string, string> };
  publicationDateSource?: string | null;
  qualityFlag?: string | number | null;
  noiseFlag?: string | null;
  id: string; metricId: string; datasetId: string; label: string; value: string; valueNumeric?: number;
  geographyId: string; level: 'global' | 'country' | 'aggregate' | 'statistical' | 'admin1' | 'admin2' | 'admin3';
  sector: string; date: string; year: number | null; unit: string; source: string; sourceUrl: string;
  status: ForecastStatus; statusBasis: string; note: string; members?: string[];
  sourceGeoFIPS?: string; originalUnit?: string; publicationDate?: string | null; retrievedAt?: string; sourceHash?: string; geoid?: string; boundaryVintage?: string; methodology?: string; marginOfError?: number | null; revisions?: {valueNumeric:number; publicationDate?:string|null; retrievedAt?:string;sourceHash?:string}[];
  provenance: 'repository-attributed' | 'official-bea' | 'official-census' | 'official-eurostat' | 'official-istat' | 'official-infocamere' | 'official-aci' | 'official-ivass' | 'official-cciaa' | 'official-nhtsa' | 'official-fhwa' | 'official-nydmv'; cadence: string; partial: boolean; comparisonEligible?: boolean;
};

/** Plain-language interpretation; original scientific labels and units remain authoritative. */
export function explainMetric(label: string, unit = '', value?: number) {
  const text = `${label} ${unit}`.toLowerCase();
  if (/stable-job average monthly earnings/.test(text)) return {question:'What do stable jobs pay each month?',meaning:'Average monthly earnings for workers who held the job throughout the quarter. This is not income for all residents or all households.',why:'The QWI workforce definition and quality flag matter when comparing wages.'};
  if (/hires during quarter/.test(text)) return {question:'How much hiring happened this quarter?',meaning:'Hires during this quarter, not net job growth. A person can be hired more than once.',why:'Hiring shows job-market activity; it does not by itself show whether total jobs increased.'};
  if (/retail business sales and receipts/.test(text)) return {question:'How much revenue do local retail businesses report?',meaning:'Sales and receipts of retail businesses in this county. USD thousands means each unit is $1,000. This includes business revenue, not just local households’ purchases.',why:'Retail revenue can include visitors and business customers; do not call it county consumer spending.'};
  if (/chamber registrations/.test(text)) return {question:'How many chamber registrations happened this quarter?',meaning:'Movimprese iscrizioni: administrative registrations in the business registry for the quarter. These are not ISTAT statistical enterprise births.',why:'Shows registry inflow; do not treat registrations as verified business births.'};
  if (/chamber closures/.test(text)) return {question:'How many chamber closures happened this quarter?',meaning:'Movimprese cessazioni non d’ufficio: closures excluding office-driven cancellations. These are not ISTAT statistical enterprise deaths.',why:'Shows registry outflow under the chamber definition only.'};
  if (/active firms/.test(text)) return {question:'How many firms are active here?',meaning:'Movimprese active firm stock (attive) at quarter end for the selected geography.',why:'A stock count, not quarterly openings or statistical births.'};
  if (/registered firms/.test(text)) return {question:'How many firms are registered here?',meaning:'Movimprese registered firm stock (registrate) at quarter end for the selected geography.',why:'Registry stock, distinct from active firms and from statistical enterprise counts.'};
  if (/retail establishments/.test(text)) return {question:'How many retail business locations are here?',meaning:'The number of retail establishments in the Economic Census, not households or necessarily distinct companies.',why:'Describes local business activity for the stated census year.'};
  if (/retail employees/.test(text)) return {question:'How many employees do retail businesses report?',meaning:'Employees reported by retail establishments for the Economic Census reference period. This is not an annual average of jobs or a count of employed residents.',why:'Keep this measure separate from BEA jobs and QWI employment.'};
  if (/rent .*% of income|cash-rent households/.test(text)) return {question:label,meaning:'Counts renting households in the stated rent-to-income range. The value is a household count, not a percentage of all households.',why:'Gross rent includes the utilities counted by ACS. Unknown income burdens are not assumed to be affordable.'};
  if (/population/.test(text)) return {question:'How many people live here?',meaning:'The published resident population estimate for the stated year. This counts people, not spending.',why:'Population growth can change demand for homes, shops and services.'};
  if (/median household income/.test(text)) return {question:'What is the income of a household in the middle?',meaning:'Half of households have more income and half have less. This is income before spending, not a consumer spending estimate.',why:'Income helps explain affordability. Survey estimates have margins of error.'};
  if (/personal income/.test(text)) return {question:text.includes('per capita')?'How much income is there per resident?':'How much income do residents receive altogether?',meaning:text.includes('per capita')?'Total personal income divided by population. It is not median household income or a typical family’s pay.':'Total income received by residents, including earnings, benefits and investment income. It is not household purchases.',why:'Dollar growth can reflect inflation as well as real changes; use the stated units and years.'};
  if (/gdp/.test(text)) return {question:'How much does the local economy produce?',meaning:text.includes('chained')?'The value of local production, adjusted for inflation using chained 2017 dollars. This is not household spending.':'The value of local production at current prices, including inflation. This is not household spending.',why:'Production growth describes the economy, not how much each family can afford.'};
  if (/employment|retail trade|hiring/.test(text)) return {question:text.includes('retail')?'How many jobs are in retail businesses?':'How many jobs are based here?',meaning:'Jobs are not the same as employed residents. A person may hold more than one job. Retail jobs do not measure retail sales.',why:'Compare only the same provider, geography, industry and time definition.'};
  if (/gross rent/.test(text)) return {question:'What is the monthly rent for a home in the middle?',meaning:'Half of rented homes cost more and half cost less, including the utilities counted by this survey. It is not every renter’s bill.',why:'Rent estimates help explain housing costs; median rent divided by median income is not a measured household burden.'};
  const everyday = label.toLowerCase().replace(/yoy/g,'year-over-year').replace('per capita personal consumption expenditures','all goods and services').replace('personal consumption expenditures','all goods and services').replace('food and beverages purchased for off-premises consumption','groceries').replace('furnishings and durable household equipment','furniture and household equipment').replace('durable goods','long-lasting goods').replace('nondurable goods','everyday goods');
  if (/^us consumer spending$/i.test(label)) return {question:'How fast is US consumer spending running?',meaning:'An annualized spending pace, not the amount spent in September. T means trillion dollars. Includes spending on people’s behalf.',why:'Tracks spending pace; it is not an average family budget or a forecast.'};
  if (/world consumer|world consumer spend/.test(text)) return {question:'How much do consumers spend worldwide?',meaning:'Total worldwide consumer spending for the stated year. T means trillion: one million million dollars.',why:'Shows the size of the consumer economy, not spending by an average family.'};
  if (/gen z global spending/.test(text)) return {question:'How much does Gen Z spend worldwide?',meaning:'Total spending attributed to Gen Z by this source. T means trillion dollars; this is not spending per young person.',why:'Shows the size of a consumer group. See the source for its age-group definition.'};
  if (/food-at-home/.test(text)) return {question:'How much is spent on food to eat at home?',meaning:'Total area spending on food bought to eat at home. B means billion dollars, not a household grocery bill.',why:'Separates groceries from meals bought away from home.'};
  if (/total food spending/.test(text)) return {question:'How much is spent on food altogether?',meaning:'Total area food spending, including food at home and away from home. T means trillion dollars.',why:'Shows the food market’s size, not the cost for one family.'};
  if (/apparel market/.test(text)) return {question:'How large is worldwide clothing spending?',meaning:'The source’s total apparel market estimate. T means trillion dollars. An estimate is not a precise count of every purchase.',why:'Shows market size, not the cost of one person’s clothes.'};
  if (/personal luxury/.test(text)) return {question:'How large is the luxury goods market?',meaning:'Total luxury goods market value, not spending per person. B means billion euros; forecasts describe expected outcomes.',why:'Shows market size. Different forecast ranges should not be treated as observed changes.'};
  if (/residential share of bottled water/.test(text)) return {question:'How much bottled water is used by homes?',meaning:'About 30 out of every 100 units of the source’s bottled-water market measure are attributed to homes. This is not a household budget share.',why:'Separates residential use from other customers; check the source’s market basis.'};
  if (/bottled water market/.test(text)) return {question:'How large is worldwide bottled-water spending?',meaning:'A range of market-size forecasts from the listed sources. B means billion dollars. The range is not a measured price change.',why:'Shows estimated market size and uncertainty, not an average water bill.'};
  if (/food.*by region/.test(text)) return {question:'How much goes to food in each area?',meaning:'US food share uses after-tax income; the other areas use household spending. These percentages have different denominators and are not a like-for-like ranking.',why:'The definition of the total matters as much as the percentage.'};
  if (text.includes('disposable income')) return {question:'How much after-tax income goes to food?', meaning:`About $${value ?? 11} of every $100 of after-tax income goes toward food across this area. This is not every family's budget.`, why:'Shows how much income is left for other needs.'};
  if (text.includes('food') && (text.includes('share') || text.includes('%'))) return {question:'How much of spending goes to food?',meaning:`About ${value ?? 'the shown number of'} out of every 100 spending dollars go to food across this area. The denominator is spending, not income.`,why:'Helps compare food pressure only when definitions match.'};
  if (text.includes('per person')) return {question:`How much is spent per person on ${everyday}?`,meaning:'Total spending divided by population. Includes spending on people’s behalf; this is not a typical person’s bill.',why:'Helps compare areas of different population sizes. Current prices include inflation.'};
  if (text.includes('current prices')) return {question:`How much do residents spend on ${everyday}?`,meaning:'Total spending by or on behalf of all residents. B means billion dollars; T means trillion dollars. Original data are in USD millions. This is not a household average.',why:'Shows the size of spending. Growth can reflect prices, population and purchases, not just more goods.'};
  if (text.includes('revpar')) return {question:'How much hotel revenue does each available room earn?',meaning:'Room revenue divided by all available room-nights, including empty rooms. This is not the price guests pay.',why:'Shows how room prices and occupancy work together.'};
  if (text.includes('adr')) return {question:'What is the average price of a rented hotel room?',meaning:'Room revenue divided by rented room-nights. Empty rooms are excluded.',why:'Describes sold-room prices, not every hotel or traveler’s bill.'};
  if (text.includes('saar') || text.includes('new-vehicle sales pace')) return {question:'How fast are vehicle sales running?',meaning:'Sales adjusted for seasonal patterns and expressed as a yearly pace. It is not a full year of sales or a forecast.',why:'Helps compare sales pace across months.'};
  if (/gasoline|fuel price/.test(text)) return {question:'What does gasoline cost?',meaning:`The published area price in ${unit || 'the stated currency and fuel unit'}. It is not every station’s price.`,why:'Fuel prices affect transport budgets.'};
  if (/electricity|natural gas|household gas/.test(text)) return {question:label.includes('gas') ? 'What does household gas energy cost?' : 'What does household electricity cost?',meaning:'The published area energy price per stated unit. A full bill also depends on how much energy is used.',why:'Helps understand energy costs; prices alone do not measure total household spending.'};
  if (/growth|change|yoy/.test(text)) return {question:`How is ${label.toLowerCase()} changing?`,meaning:'A rate of change over the stated comparison period, not the total amount spent. Estimates and forecasts are labeled separately.',why:'Shows direction only within a matching definition and period.'};
  return {question:label,meaning:`${unit ? `Measured in ${unit}. ` : ''}Read this as the published area or source-group figure, not a typical family’s budget.`,why:'Use the date, source and definition before comparing figures.'};
}

/** Additive canonical metadata. Null means not verified from the cached evidence. */
export type ObservationMetadata = {
  geoid: string | null; administrativeLevel: CatalogObservation['level'];
  naicsCode: string | null; naicsVintage: string | null;
  observationPeriod: string; frequency: string | null; status: ForecastStatus;
  publicationDate: string | null; retrievedAt: string | null;
  source: { id: string; url: string };
  quality: { flag: string | number | null; comparisonEligible: boolean | null; methodology: string | null };
};

export type CanonicalObservation = CatalogObservation & { metadata: ObservationMetadata };
export function normalizeObservation(row: CatalogObservation): CanonicalObservation {
  return { ...row, metadata: {
    geoid: row.geoid ?? null, administrativeLevel: row.level,
    naicsCode: row.industry && row.industry.classification !== 'NAICS' ? null : row.industry?.code ?? row.metadata?.naicsCode ?? null, naicsVintage: row.industry && row.industry.classification !== 'NAICS' ? null : row.industry?.vintage ?? row.metadata?.naicsVintage ?? null,
    observationPeriod: row.date, frequency: row.cadence === 'scalar' ? null : row.cadence,
    status: row.status, publicationDate: row.publicationDate ?? null, retrievedAt: row.retrievedAt ?? null,
    source: { id: row.source, url: row.sourceUrl },
    quality: { flag: row.qualityFlag ?? null, comparisonEligible: row.comparisonEligible ?? null, methodology: row.methodology ?? null },
  } };
}
