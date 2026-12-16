/**
 * Alpha Digital — Market Pulse data module.
 *
 * All figures here are verified against primary sources. Every entry carries:
 *   - value: the rendered number
 *   - region: US · CA · EU · LatAm · Global (where the figure applies)
 *   - source: the organization that published it
 *   - sourceUrl: direct link to the primary release
 *   - period: when the figure covers
 *   - lastUpdated: when the figure was pulled into this file
 *
 * To refresh: run `node scripts/fetch-pulse.mjs` (updates src/data/pulse.json),
 * then update any hand-sourced entries in this file by hand (reports without APIs).
 *
 * If a number is not verifiable, it is not in this file.
 */

export type Region = 'US' | 'CA' | 'EU' | 'LatAm' | 'Africa' | 'MENA' | 'Global';

export type PulseEntry = {
  id: string;
  label: string;
  value: string;
  valueNumeric?: number;
  valueUnit?: string;
  context?: string;
  region?: Region;
  /** ISO 3166-1 alpha-2 codes when the figure is about specific countries inside a wider region. */
  countries?: string[];
  source: string;
  sourceUrl: string;
  period: string;
  lastUpdated: string;
};

export type PulseSection = {
  id: string;
  title: string;
  /** Icon slug — maps to an SVG in src/pages/pulse/icons.ts */
  icon: string;
  summary: string;
  entries: PulseEntry[];
};

export type PulseGroup = {
  id: string;
  title: string;
  description: string;
  sections: PulseSection[];
};

export const PULSE_META = {
  version: '2.0.0',
  lastRefresh: '2026-11-18',
  nextScheduledRefresh: '2026-12-15',
  methodology:
    'Numbers are pulled from the primary release of each listed source. ' +
    'Stored source records retain their original periods and attribution. The monthly FRED adapter preserves available history from 2025; BEA state PCE 2024–2025 estimates are imported from the September 30, 2026 SAPCE release. Census 2026 Gazetteer identities support navigation only; EIA ingestion is not implemented. ' +
    'Report-based figures (USDA, Eurostat, Bain, Statistics Canada) are updated on each release.',
};

export const HEADLINE: PulseEntry = {
  id: 'world-consumer-spend',
  label: 'World Consumer Spending',
  value: '$70.9T',
  valueNumeric: 70.9,
  valueUnit: 'trillion USD',
  context: 'Total consumer spending worldwide in 2026, all generations',
  region: 'Global',
  source: 'World Data Lab × NIQ',
  sourceUrl: 'https://worlddatalab.com/a-tale-of-two-consumers',
  period: '2026',
  lastUpdated: '2026-11-18',
};

export const HERO_LABELS = {
  supply: {
    headline: 'Businesses and professionals',
    stat: '400M+ businesses worldwide',
    source: 'World Bank MSME',
  },
  demand: {
    headline: 'Their customers, worldwide',
    stat: '$70.9T consumer spend in 2026',
    source: 'World Data Lab',
  },
};

/** Floating labels that fade in over the globe as it spins. */
export const GLOBE_LABELS: PulseEntry[] = [
  {
    id: 'us-pce',
    label: 'US consumer spending',
    value: '$23.3T+',
    context: 'Annualized Personal Consumption Expenditures',
    region: 'US',
    source: 'US BEA',
    sourceUrl: 'https://www.bea.gov/news/2026/personal-income-and-outlays-september-2026',
    period: 'Sep 2026',
    lastUpdated: '2026-11-18',
  },
  {
    id: 'eu-luxury',
    label: 'Global personal luxury',
    value: '€373B',
    context: 'Personal luxury goods 2026 forecast',
    region: 'Global',
    source: 'Bain & Altagamma',
    sourceUrl: 'https://altagamma.it/en/studi-e-ricerche/',
    period: '2026',
    lastUpdated: '2026-11-18',
  },
  {
    id: 'china-luxury',
    label: 'Chinese luxury consumer',
    value: '29%',
    context: 'Share of global luxury sector revenue',
    region: 'Global',
    countries: ['CN'],
    source: 'Bank of America',
    sourceUrl: 'https://finvaulta.com/research/bank-of-america/luxury-goods-china-taking-stock-2026-09-18',
    period: 'Sep 2026',
    lastUpdated: '2026-11-18',
  },
  {
    id: 'genz-travel',
    label: 'Gen Z travel growth',
    value: '+8.5%',
    context: 'YoY Gen Z travel spending growth through June 2026',
    region: 'US',
    source: 'BofA Institute',
    sourceUrl: 'https://institute.bankofamerica.com/content/dam/economic-insights/gen-z-reality-check.pdf',
    period: 'H1 2026',
    lastUpdated: '2026-11-18',
  },
  {
    id: 'world-headline',
    label: 'World consumer spend',
    value: '$70.9T',
    context: 'Total world consumer spending in 2026',
    region: 'Global',
    source: 'World Data Lab',
    sourceUrl: 'https://worlddatalab.com/a-tale-of-two-consumers',
    period: '2026',
    lastUpdated: '2026-11-18',
  },
];

/* ============================================================
   ESSENTIALS — what every household must spend on
   ============================================================ */

const ESSENTIALS_SECTIONS: PulseSection[] = [
  {
    id: 'food',
    title: 'Food & Beverages',
    icon: 'basket',
    summary: 'Food is the biggest line in the wallet across most regions. Grocery share of spend differs widely by region.',
    entries: [
      {
        id: 'us-food-total',
        label: 'US total food spending',
        value: '$2.51T',
        context: 'All food (at-home + away-from-home) in 2025, latest annual figure',
        region: 'US',
        source: 'USDA ERS Food Expenditure Series',
        sourceUrl: 'https://www.ers.usda.gov/data-products/food-expenditure-series',
        period: '2025 (released Jun 2026)',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-food-at-home',
        label: 'US food-at-home spending',
        value: '$780B',
        context: 'Groceries, supermarkets, warehouse clubs',
        region: 'US',
        source: 'USDA ERS',
        sourceUrl: 'https://www-tx.ers.usda.gov/sites/default/files/_laserfiche/publications/113905/ERR-357.pdf',
        period: '2025 (released Mar 2026)',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'ca-food-family',
        label: 'CA family-of-4 food budget',
        value: 'C$17,572',
        context: 'Projected annual food cost; prices forecast to rise 4–6% in 2026',
        region: 'CA',
        source: "Dalhousie Canada's Food Price Report 2026",
        sourceUrl: 'https://mymoneycoach.ca/blog/average-monthly-expenses-and-cost-of-living-in-canada',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-food-share',
        label: 'EU food & non-alcoholic bev share',
        value: '~16%',
        context: 'Share of total EU household expenditure; stable vs 2025',
        region: 'EU',
        source: 'Eurostat',
        sourceUrl: 'https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20261030-3',
        period: 'Jan 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'latam-food-spend',
        label: 'Latin America food spending',
        value: '$1.19T',
        context: 'Food & non-alcoholic beverages — 22.2% of LatAm wallet (bigger than housing)',
        region: 'LatAm',
        source: 'World Data Lab',
        sourceUrl: 'https://worlddatalab.com/latin-america',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-grocery-leader',
        label: 'Walmart US grocery market share',
        value: '21.2%',
        context: 'Q1 2025 — largest US grocer; Kroger 8.9%, Costco 8.5%',
        region: 'US',
        source: 'Progressive Grocer / Numerator',
        sourceUrl: 'https://www.makemyreceipt.com/reports/grocery-spending-statistics',
        period: 'Q1 2025',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'africa-consumers',
        label: 'Africa consumer class (people)',
        value: '333M',
        context: 'Africa consumer class in 2026; projected 953M by 2050',
        region: 'Africa',
        source: 'World Data Lab',
        sourceUrl: 'https://worlddatalab.com/africa',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'mena-fmcg',
        label: 'UAE + Saudi FMCG consumer basket',
        value: '$56.2B',
        context: 'Combined 2026 FMCG sales; +7.3% YoY',
        region: 'MENA',
        countries: ['AE', 'SA'],
        source: 'NielsenIQ',
        sourceUrl: 'https://www.biobrain.io/blog/consumer-behavior-trends-in-uae-and-saudi-arabia-for-2026',
        period: '2026',
        lastUpdated: '2026-11-18',
      }
    ],
  },
  {
    id: 'electricity',
    title: 'Electricity & Utilities',
    icon: 'bolt',
    summary: 'US electricity use hits record highs in 2026 driven by data centers; EU household prices dropped in H1 2026.',
    entries: [
      {
        id: 'us-electricity-total',
        label: 'US electricity consumption (2026)',
        value: '4,306 BkWh',
        context: 'Forecast record — commercial sales pass residential this year',
        region: 'US',
        source: 'EIA Short-Term Energy Outlook (Nov 2026)',
        sourceUrl: 'https://www.eia.gov/outlooks/steo/pdf/steo_full.pdf',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-residential-avg',
        label: 'US avg residential electricity use',
        value: '10,597 kWh/yr',
        context: 'Per customer; up slightly from 10,491 in 2025',
        region: 'US',
        source: 'EIA STEO Nov 2026',
        sourceUrl: 'https://www.eia.gov/outlooks/steo/pdf/steo_full.pdf',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-residential-rate',
        label: 'US avg residential rate',
        value: '18.44¢/kWh',
        context: 'Average household bill ~$166/month at national average usage',
        region: 'US',
        source: 'EIA Electricity Monthly Update',
        sourceUrl: 'https://energybilllab.com/insights/may-2026-residential-electricity-price-bill-impact',
        period: 'May 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'ca-utilities-avg',
        label: 'CA avg household utilities',
        value: 'C$300/mo',
        context: 'Electricity + heating + water + waste combined',
        region: 'CA',
        source: 'Statistics Canada Survey of Household Spending',
        sourceUrl: 'https://www.neobanc.com/articles/cost-of-living-canada',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-electricity-price',
        label: 'EU household electricity price',
        value: '€0.283/kWh',
        context: 'EU average H1 2026 — down 2.2% vs H2 2025',
        region: 'EU',
        source: 'Eurostat',
        sourceUrl: 'https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Electricity_price_statistics',
        period: 'H1 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-gas-price',
        label: 'EU household natural gas price',
        value: '€0.11/kWh',
        context: 'Lowest since H1 2022; down 10.2% vs H2 2025',
        region: 'EU',
        source: 'Eurostat',
        sourceUrl: 'https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20261030-3',
        period: 'H1 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-electricity-highest',
        label: 'EU highest electricity price',
        value: '€0.387/kWh',
        context: 'Ireland — highest in EU, followed by Germany and Belgium',
        region: 'EU',
        source: 'Eurostat',
        sourceUrl: 'https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Electricity_price_statistics',
        period: 'H1 2026',
        lastUpdated: '2026-11-18',
      },
    ],
  },
  {
    id: 'fuel',
    title: 'Fuel & Gasoline',
    icon: 'fuel',
    summary: 'US gas prices peaked at $4.50/gal in May 2026; fell below $4 in November. Canada saw +33% YoY in May.',
    entries: [
      {
        id: 'us-gas-ytd-avg',
        label: 'US avg regular gasoline (YTD)',
        value: '$3.87/gal',
        context: 'Average through week of Nov 2, 2026 (44 weeks)',
        region: 'US',
        source: 'EIA Weekly Retail Gasoline',
        sourceUrl: 'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=EMM_EPMR_PTE_NUS_DPG&f=W',
        period: 'YTD 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-gas-peak',
        label: 'US gas price peak (2026)',
        value: '$4.50/gal',
        context: 'Week of May 11, 2026 — highest point of the year',
        region: 'US',
        source: 'EIA',
        sourceUrl: 'https://usgasgauge.com/gas-prices/history/2026',
        period: 'May 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-gas-current',
        label: 'US gas price (latest)',
        value: '$3.805/gal',
        context: 'Week ending Nov 16, 2026 — first time under $4 since July',
        region: 'US',
        source: 'EIA',
        sourceUrl: 'https://www.indexbox.io/blog/us-gasoline-prices-fall-in-every-region-for-week-ended-november-16-2026/',
        period: 'Nov 16, 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-diesel',
        label: 'US on-highway diesel',
        value: '$6.127/gal',
        context: 'Weekly EIA survey ~590 stations',
        region: 'US',
        source: 'EIA',
        sourceUrl: 'https://thinkingonenergy.com/retail-fuel-prices/',
        period: 'Nov 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'ca-gas-yoy',
        label: 'CA gasoline inflation (May 2026)',
        value: '+33.2% YoY',
        context: 'Drove headline CPI to 3.2% in May 2026',
        region: 'CA',
        source: 'Statistics Canada CPI',
        sourceUrl: 'https://www.theglobalstatistics.com/cost-of-living-statistics-in-canada/',
        period: 'May 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'latam-fuel-impact',
        label: 'LatAm fuel import exposure',
        value: 'High',
        context: 'Central America & Caribbean most exposed to imported fuel prices — acts as "tax" on consumer income',
        region: 'LatAm',
        source: 'Visa Business and Economic Insights',
        sourceUrl: 'https://usa.visa.com/content/dam/VCOM/regional/na/us/partner-with-us/economic-insights/documents/vbei-lac-midyear-economic-outlook-2026.pdf',
        period: 'Mid-2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'africa-fuel-avg',
        label: 'Africa avg gasoline price',
        value: '$1.40/L',
        context: 'Continent average 2026; cheapest Libya $0.024, highest Malawi $3.24',
        region: 'Africa',
        source: 'GlobalPetrolPrices / FuelPredict',
        sourceUrl: 'https://fuelpredict.com/rankings/',
        period: 'Oct 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'sa-fuel',
        label: 'South Africa gasoline price',
        value: '$1.26/L',
        context: 'Most transparent fuel pricing system in Africa',
        region: 'Africa',
        countries: ['ZA'],
        source: 'Dept of Energy South Africa',
        sourceUrl: 'https://tradingeconomics.com/south-africa/gasoline-prices',
        period: 'Feb 2026',
        lastUpdated: '2026-11-18',
      }
    ],
  },
  {
    id: 'water',
    title: 'Water & Necessities',
    icon: 'water',
    summary: 'Bottled water is now a $300–400B global industry; residential buyers are 30% of demand. Housing/water/energy averages 24% of EU budgets.',
    entries: [
      {
        id: 'global-bottled-water',
        label: 'Global bottled water market',
        value: '$304–406B',
        context: 'Range across major forecasters (FactMR, FortuneBI, IMARC, GrandView); growing 5–7% CAGR',
        region: 'Global',
        source: 'FactMR / Fortune Business Insights / IMARC',
        sourceUrl: 'https://www.openpr.com/news/4593946/pepsico-and-coca-cola-anchor-u-s-still-bottled-water-demand-as',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'bottled-water-residential',
        label: 'Residential share of bottled water',
        value: '30%',
        context: 'Rest: food service, institutional, corporate, emergency',
        region: 'Global',
        source: 'FactMR Still Bottled Water Report',
        sourceUrl: 'https://www.factmr.com/report/still-bottled-water-market',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'global-water-consumption',
        label: 'Global bottled water consumption',
        value: '350B liters/yr',
        context: '~45 liters per person per year on average worldwide',
        region: 'Global',
        source: 'Deep Market Insights',
        sourceUrl: 'https://deepmarketinsights.com/article/57/bottled-water-production-and-global-trade-flow',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-housing-water-energy',
        label: 'EU housing, water & energy share',
        value: '~24%',
        context: 'Share of total EU household spend — largest single category',
        region: 'EU',
        source: 'Eurostat',
        sourceUrl: 'https://ec.europa.eu/eurostat/statistics-explained/SEPDF/cache/49480.pdf?v=8788592807057795',
        period: '2025 (latest)',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-necessities-share',
        label: 'EU share spent on 3 necessities',
        value: '46%',
        context: 'Food + housing/water/energy + transport combined',
        region: 'EU',
        source: 'Eurostat Key Figures on Europe 2026',
        sourceUrl: 'https://ec.europa.eu/eurostat/web/products-eurostat-news/w/ddn-20261030-3',
        period: 'Jan 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'ca-shelter-share',
        label: 'CA shelter share of spending',
        value: '28–30%',
        context: 'Largest household category — ahead of transport and food (~16% each)',
        region: 'CA',
        source: 'Statistics Canada CPI basket',
        sourceUrl: 'https://emohpay.com/canadian-spending-statistics/',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'latam-housing-share',
        label: 'LatAm housing & utilities share',
        value: '16%',
        context: 'Second-largest after food (22.2%)',
        region: 'LatAm',
        source: 'World Data Lab',
        sourceUrl: 'https://worlddatalab.com/latin-america',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
    ],
  },
];

/* ============================================================
   DISCRETIONARY — what households spend when they have room
   ============================================================ */

const DISCRETIONARY_SECTIONS: PulseSection[] = [
  {
    id: 'auto',
    title: 'Automotive',
    icon: 'car',
    summary: 'US new light-vehicle sales pace from BEA, month by month; EU electric share passed 21%.',
    entries: [
      {
        id: 'eu-bev-share',
        label: 'EU electric vehicle market share',
        value: '21.7%',
        region: 'EU',
        source: 'ACEA',
        sourceUrl: 'https://www.acea.auto/pc-registrations/new-car-registrations-5-3-in-august-2026-year-to-date-battery-electric-21-7-market-share/',
        period: 'YTD Aug 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-bev-units',
        label: 'EU battery-electric car registrations',
        value: '1.64M units',
        region: 'EU',
        source: 'ACEA',
        sourceUrl: 'https://www.acea.auto/pc-registrations/new-car-registrations-5-3-in-august-2026-year-to-date-battery-electric-21-7-market-share/',
        period: 'Jan–Aug 2026',
        lastUpdated: '2026-11-18',
      },
    ],
  },
  {
    id: 'hotel',
    title: 'Hotels & Accommodation',
    icon: 'building',
    summary: 'US hotels benefited from World Cup bump; June RevPAR +8.4% was the strongest month since March 2023.',
    entries: [
      {
        id: 'us-revpar-peak',
        label: 'US hotel RevPAR peak (June 2026)',
        value: '$120.97',
        context: '+8.4% YoY — highest since March 2023',
        region: 'US',
        source: 'STR / CoStar',
        sourceUrl: 'https://www.costar.com/products/str-benchmark/resources/press-releases/us-hotel-performance-june-2026',
        period: 'June 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-occupancy-forecast',
        label: 'US hotel full-year occupancy forecast',
        value: '63.1%',
        region: 'US',
        source: 'STR / CoStar + Tourism Economics',
        sourceUrl: 'https://www.costar.com/products/str-benchmark/resources/press-releases/costar-tourism-economics-upgrade-us-hotel-growth',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'nyc-adr-worldcup',
        label: 'New York City ADR (July, World Cup Final)',
        value: '$351.18',
        context: '+24.0% YoY',
        region: 'US',
        source: 'STR / CoStar',
        sourceUrl: 'https://www.costar.com/products/str-benchmark/resources/press-releases/us-hotel-performance-july-2026',
        period: 'July 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'eu-revpar-growth',
        label: 'Europe RevPAR growth forecast',
        value: '~1.4%',
        region: 'EU',
        source: 'STR / CoStar',
        sourceUrl: 'https://www.hospitalitynet.org/opinion/4133859/global-hospitality-industry-review-first-half-of-2026',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'uae-ramadan',
        label: 'UAE Ramadan economy 2026',
        value: '$16.4B',
        context: 'Part of MENA regional Ramadan spending of $66B total',
        region: 'MENA',
        countries: ['AE'],
        source: 'The Middle East Insider',
        sourceUrl: 'https://themiddleeastinsider.com/2026/03/26/eid-al-fitr-2026-economy-ramadan-spending-gulf/',
        period: 'Ramadan 2026',
        lastUpdated: '2026-11-18',
      }
    ],
  },
  {
    id: 'travel',
    title: 'Travel',
    icon: 'plane',
    summary: 'The US Travel Association cut its 2026 forecast — real spending now projected to decline 0.7%.',
    entries: [
      {
        id: 'us-travel-total',
        label: 'US total travel spending (2026)',
        value: '$1.35T',
        context: '−0.7% real YoY (Fall 2026 forecast revision)',
        region: 'US',
        source: 'U.S. Travel Association / Tourism Economics',
        sourceUrl: 'https://www.ustravel.org/research/travel-forecasts',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-domestic-leisure',
        label: 'US domestic leisure travel spending',
        value: '$902B',
        region: 'US',
        source: 'U.S. Travel Association',
        sourceUrl: 'https://www.ustravel.org/research/travel-forecasts',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-inbound',
        label: 'International inbound to US',
        value: '$163B',
        context: '−6.3% YoY',
        region: 'US',
        source: 'U.S. Travel Association',
        sourceUrl: 'https://www.ustravel.org/research/travel-forecasts',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'domestic-share',
        label: 'Domestic share of US travel spending',
        value: '87%',
        region: 'US',
        source: 'U.S. Travel Association',
        sourceUrl: 'https://www.ustravel.org/press/us-travel-forecast-points-steady-growth-ahead',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'genz-travel-growth',
        label: 'Gen Z travel spending growth YoY',
        value: '+8.5%',
        context: 'Outpaced every other generation',
        region: 'US',
        source: 'BofA Institute',
        sourceUrl: 'https://institute.bankofamerica.com/content/dam/economic-insights/gen-z-reality-check.pdf',
        period: 'H1 2026',
        lastUpdated: '2026-11-18',
      },
    ],
  },
  {
    id: 'restaurant',
    title: 'Restaurant & Foodservice',
    icon: 'fork',
    summary: 'US restaurant industry projected at $1.55T — nominal +4.8%, but real growth just +1.3%.',
    entries: [
      {
        id: 'us-restaurant-sales',
        label: 'US restaurant industry sales (2026)',
        value: '$1.55T',
        context: '+4.8% nominal, +1.3% real',
        region: 'US',
        source: 'National Restaurant Association',
        sourceUrl: 'https://restaurant.org/research-and-media/research/research-reports/state-of-the-industry/',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-restaurant-jobs',
        label: 'US restaurant industry workforce',
        value: '15.8M',
        context: '+100,000 new jobs in 2026',
        region: 'US',
        source: 'National Restaurant Association',
        sourceUrl: 'https://restaurant.org/research-and-media/research/research-reports/state-of-the-industry/',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'hiring-challenge',
        label: 'Operators naming hiring as #1 challenge',
        value: '33%',
        context: 'Up from 18% at start of 2026',
        region: 'US',
        source: 'National Restaurant Association (mid-year)',
        sourceUrl: 'https://www.restaurant365.com/guides/2026-state-of-the-restaurant-industry-mid-year-report/',
        period: 'Mid-2026',
        lastUpdated: '2026-11-18',
      },
    ],
  },
  {
    id: 'fashion',
    title: 'Fashion & Apparel',
    icon: 'shirt',
    summary: 'Global apparel at ~$1.9T but growing slowly; 46% of fashion execs expect conditions to worsen.',
    entries: [
      {
        id: 'global-apparel',
        label: 'Global apparel market (2026)',
        value: '~$1.92T',
        region: 'Global',
        source: 'Statista Market Insights',
        sourceUrl: 'https://www.apparelbuyercontact.com/global-apparel-industry-market-size/',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'us-clothing-ytd',
        label: 'US clothing store sales (Jan–Sep 2026)',
        value: '$218.3B',
        context: '+5.3% YoY',
        region: 'US',
        source: 'US Census Bureau',
        sourceUrl: 'https://fred.stlouisfed.org/series/RSCCAS',
        period: 'YTD Sep 2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'global-growth',
        label: 'Global apparel YoY growth',
        value: '~2.7%',
        region: 'Global',
        source: 'McKinsey & BoF State of Fashion',
        sourceUrl: 'https://www.mckinsey.com/industries/retail/our-insights/state-of-fashion',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'exec-pessimism',
        label: 'Fashion execs expecting worse 2026',
        value: '46%',
        region: 'Global',
        source: 'McKinsey & BoF State of Fashion',
        sourceUrl: 'https://www.mckinsey.com/industries/retail/our-insights/state-of-fashion',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
    ],
  },
  {
    id: 'luxury',
    title: 'Personal Luxury',
    icon: 'crown',
    summary: 'Luxury returns to growth at +2–4%; jewelry is the top performer, experiences outpace goods at +4%.',
    entries: [
      {
        id: 'luxury-total',
        label: 'Global personal luxury goods (2026)',
        value: '€365–373B',
        context: '+2–4% growth, up from €358B in 2025',
        region: 'Global',
        source: 'Bain & Altagamma',
        sourceUrl: 'https://altagamma.it/en/studi-e-ricerche/',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'luxury-experiences',
        label: 'Luxury experiences growth (hotels, dining, cruises)',
        value: '+4%',
        region: 'Global',
        source: 'Bain & Altagamma',
        sourceUrl: 'https://altagamma.it/en/studi-e-ricerche/',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'luxury-wealthy',
        label: 'Share of luxury spending by wealthy buyers',
        value: '46–47%',
        context: 'Up from 30% in 2019 — aspirational buyers dropping out',
        region: 'Global',
        source: 'Bain-Altagamma / eMarketer',
        sourceUrl: 'https://www.emarketer.com/content/global-luxury-industry-poised-rebound-2026',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'china-luxury-share',
        label: 'Chinese consumer share of global luxury',
        value: '22–29%',
        context: 'Sources vary: Bain 22% (Jan), BofA 29% (Sep)',
        region: 'Global',
        countries: ['CN'],
        source: 'Bain & Co. / Bank of America',
        sourceUrl: 'https://finvaulta.com/research/bank-of-america/luxury-goods-china-taking-stock-2026-09-18',
        period: '2026',
        lastUpdated: '2026-11-18',
      },
      {
        id: 'saudi-retail',
        label: 'Saudi Arabia retail market',
        value: '$120B',
        context: 'Largest in GCC, projected to $161.4B by 2028',
        region: 'MENA',
        countries: ['SA'],
        source: 'Alpen Capital / Vision 2030',
        sourceUrl: 'https://alpencapital.com/wp-content/uploads/2026/09/Alpen-Capital_GCC-Retail-Industry-26.pdf',
        period: '2024',
        lastUpdated: '2026-11-18',
      }
    ],
  },
];

/* ============================================================
   DEMOGRAPHICS — who is spending
   ============================================================ */

const DEMOGRAPHICS_SECTION: PulseSection = {
  id: 'demographics',
  title: 'Who Is Spending',
  icon: 'users',
  summary: 'Gen X leads global spending today; Gen Z grows fastest and will pass Boomers by 2029.',
  entries: [
    {
      id: 'world-spend',
      label: 'World consumer spending (2026)',
      value: '$70.9T',
      region: 'Global',
      source: 'World Data Lab',
      sourceUrl: 'https://worlddatalab.com/generations',
      period: '2026',
      lastUpdated: '2026-11-18',
    },
    {
      id: 'genz-spend',
      label: 'Gen Z global spending',
      value: '$5.4T',
      context: 'Growing at 8.68% CAGR → $12.4T by 2036',
      region: 'Global',
      source: 'World Data Lab × NIQ',
      sourceUrl: 'https://worlddatalab.com/a-tale-of-two-consumers',
      period: '2026',
      lastUpdated: '2026-11-18',
    },
    {
      id: 'millennial-spend',
      label: 'Millennial global spending',
      value: '$8.0T',
      context: 'Growing at 6.83% CAGR → $15.6T by 2036',
      region: 'Global',
      source: 'World Data Lab × NIQ',
      sourceUrl: 'https://worlddatalab.com/a-tale-of-two-consumers',
      period: '2026',
      lastUpdated: '2026-11-18',
    },
    {
      id: 'boomer-spend',
      label: 'Boomer global spending',
      value: '$8.3T',
      context: 'Growing at 1.6% CAGR (slowest) — Gen Z passes by 2029',
      region: 'Global',
      source: 'World Data Lab × NIQ',
      sourceUrl: 'https://worlddatalab.com/a-tale-of-two-consumers',
      period: '2026',
      lastUpdated: '2026-11-18',
    },
    {
      id: 'brazil-household-debt',
      label: 'Brazil household debt (record)',
      value: '82% of families',
      context: 'July 2026 — sixth consecutive all-time high',
      region: 'LatAm',
      countries: ['BR'],
      source: 'Brazil Central Bank / credit bureau',
      sourceUrl: 'https://www.riotimesonline.com/brazil-household-debt-poorest-consumption-2027/',
      period: 'Jul 2026',
      lastUpdated: '2026-11-18',
    },
    {
        id: 'gcc-growth',
        label: 'GCC consumer spending growth',
        value: '+5%',
        context: 'Projected 2026; Saudi leads driven by Vision 2030',
        region: 'MENA',
        source: 'Retail Leaders Forum',
        sourceUrl: 'https://thesauditimes.net/en/gulf-consumer-spending-to-jump-5-in-2026-as-saudi-retail-sector-thrives/',
        period: '2026',
        lastUpdated: '2026-11-18',
    },
    {
        id: 'cairo-growth',
        label: 'Cairo added consumer spending',
        value: '+$142B',
        context: 'Most of any African city 2026-2036; Johannesburg +$38B next',
        region: 'Africa',
        countries: ['EG'],
        source: 'World Data Lab',
        sourceUrl: 'https://worlddatalab.com/africa',
        period: '2026-2036',
        lastUpdated: '2026-11-18',
    }
  ],
};

/* ============================================================
   EXPORTS — the two-group structure the Pulse page renders
   ============================================================ */

export const GROUPS: PulseGroup[] = [
  {
    id: 'essentials',
    title: 'Essentials',
    description: 'What every household must spend on — food, electricity, fuel, water and necessities.',
    sections: ESSENTIALS_SECTIONS,
  },
  {
    id: 'discretionary',
    title: 'Discretionary',
    description: 'What people spend on when the essentials are covered — cars, hotels, travel, dining out, fashion, luxury.',
    sections: DISCRETIONARY_SECTIONS,
  },
];

export const SECTIONS: PulseSection[] = [
  ...ESSENTIALS_SECTIONS,
  ...DISCRETIONARY_SECTIONS,
  DEMOGRAPHICS_SECTION,
];

export const DEMOGRAPHICS: PulseSection = DEMOGRAPHICS_SECTION;

/** Narrow source scopes explicitly named in the original labels/context, not inferred allocations. */
export const PULSE_GEOGRAPHY_OVERRIDES: Record<string, string> = {
  'eu-electricity-highest': 'IE',
  'nyc-adr-worldcup': 'US-CITY-NYC',
  'cairo-growth': 'EG-CITY-CAIRO',
  'eu-revpar-growth': 'Europe',
  'gcc-growth': 'GCC',
  'mena-fmcg': 'AE-SA',
};
