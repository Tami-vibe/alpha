/** Bounded manual source review, 2026-11-20. Additions only; legacy records remain intact. */
import type {CatalogObservation} from '../pulse/data-platform/schemas/metric';

export const WATER_SOURCE_REVIEW = {
  checkedAt:'2026-11-20',
  bmcUrl:'https://bottledwater.org/wp-content/uploads/2026/10/BMC_2025BottledWaterStats_pub26.pdf',
  factmrUrl:'https://www.factmr.com/report/still-bottled-water-market',
  // Page 3, "U.S. Bottled Water Market", same October 2026 release. No interpolation.
  bmcTable:[
    {year:2022,volume:15880.9,producer:25544.9,retail:45800.2},
    {year:2023,volume:15947.3,producer:27165.1,retail:48770.6},
    {year:2024,volume:16404.4,producer:28198.7,retail:50558.2},
    {year:2025,volume:16651.1,producer:28626.5,retail:51291.2},
  ],
};
const definitions = [
  {key:'retail',label:'Bottled water retail sales',unit:'USD millions',note:'Money spent on bottled water at U.S. retail prices. Prices include inflation; this is not a typical household bill.'},
  {key:'producer',label:'Bottled water producer revenue',unit:'USD millions',note:'Money received by bottled-water producers, before retail markups. Do not add this to retail sales.'},
  {key:'volume',label:'Bottled water consumed',unit:'million US gallons',note:'Total U.S. bottled-water volume, not dollars or tap-water use.'},
] as const;
const common = {sector:'water',provenance:'repository-attributed' as const,cadence:'year',partial:false,retrievedAt:'2026-11-20'};
export const REVIEWED_WATER_OBSERVATIONS:CatalogObservation[] = [
  ...definitions.flatMap(d=>WATER_SOURCE_REVIEW.bmcTable.map(row=>({
    ...common,id:`BMC:BW:${d.key}:${row.year}:oct2026`,metricId:`BMC:BW:${d.key}`,datasetId:'BMC_BOTTLED_WATER',
    label:d.label,value:String(row[d.key]),valueNumeric:row[d.key],unit:d.unit,originalUnit:d.unit,
    geographyId:'US',level:'country' as const,date:String(row.year),year:row.year,
    source:'Beverage Marketing Corporation / IBWA',sourceUrl:WATER_SOURCE_REVIEW.bmcUrl,
    status:'actual' as const,statusBasis:'Published historical industry totals, October 2026 table',releaseId:'BMC-BW-Oct2026',
    publicationDate:'2026-10',publicationDateSource:'PDF cover: DIGITAL | OCT 2026',
    methodology:'BMC DrinkTell U.S. bottled water; annual market totals; October 2026 same-release table, page 3',
    comparisonEligible:true,note:`${d.note} Calculated changes use the displayed source cells; the provider rounds its growth rates to one decimal place.`,
  }))),
  ...[{year:2025,value:288.7,status:'estimate' as const},{year:2026,value:304.3,status:'forecast' as const}].map(row=>({
    ...common,id:`FACTMR:STILL:VALUE:${row.year}:review20261120`,metricId:'FACTMR:STILL:VALUE',datasetId:'FACTMR_STILL_WATER',
    label:'Global still bottled water market',value:String(row.value),valueNumeric:row.value,unit:'USD billions',originalUnit:'USD billions',
    geographyId:'world',level:'global' as const,date:String(row.year),year:row.year,source:'Fact.MR',sourceUrl:WATER_SOURCE_REVIEW.factmrUrl,
    status:row.status,statusBasis:'Publisher market model; 2025 base estimate and projected 2026 value',releaseId:'FACTMR-STILL-review20261120',
    publicationDate:null,methodology:'Fact.MR still bottled water, same report accessed 2026-11-20; non-carbonated water market value',comparisonEligible:false,
    note:'Still means non-carbonated water. The 2025 figure is a market estimate; 2026 is an outlook, not measured growth. No earlier same-report observed annual value was verified in the public page. Other publishers use different market definitions.',
  })),
];

export const LEGACY_WATER_CAVEATS:Record<string,string>={
  'global-bottled-water':'The $304–406B range mixes publishers and market definitions. The cited release supports still bottled water only. It is not one measured market total or a growth interval.',
  'bottled-water-residential':'The 30% figure is a modeled 2026 end-use share for still bottled water, not all bottled water or household spending. No comparable earlier share was verified.',
  'global-water-consumption':'The article says consumption exceeds 350 billion liters annually; it does not establish an exact 2026 observation or comparable annual history. The original precise-looking value is retained here only.',
};
/** Merge reviewed additions into a stored snapshot without overwriting any stored ID. */
export function withReviewedWater(rows:CatalogObservation[],geographyId:string):CatalogObservation[]{
  const ids=new Set(rows.map(o=>o.id));
  return [...rows,...REVIEWED_WATER_OBSERVATIONS.filter(o=>o.geographyId===geographyId&&!ids.has(o.id))];
}
