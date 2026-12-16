/** Source-specific sector selection. Broad NAICS/ATECO context is labeled, never renamed as a narrow industry. ATECO is never treated as NAICS. */
import {LEGACY_WATER_CAVEATS} from '../../data/pulse-reviewed-water';
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {exactSeries,isNumericObservation,observationOrder,sameSeries} from './financial-model';
export interface SectorPolicy {id:string;title:string;legacy:string[];specific:string[];context:string[];atecoSpecific?:string[];atecoContext?:string[];meaning:string;missing:string;missingIT?:string;metrics?:string[]}
export const SECTOR_POLICIES:SectorPolicy[]=[
 {id:'food',title:'Food & Beverages',legacy:['food','Food'],specific:['311','3121','445'],context:[],atecoSpecific:['C10','C11'],atecoContext:[],meaning:'Food & Beverages is food and drink bought to take home: grocery, convenience, specialty food and liquor stores (NAICS 445) and the companies that make food and drinks (NAICS 311, 3121; ATECO C10, C11). Restaurants, bars and cafés are on the Restaurant & Foodservice page. Business counts are not household food spending.',missing:'County grocery sales and household food spending are not integrated.',missingIT:'Food shops (ATECO G47.2) are not in the stored Movimprese extract; Italy shows food and drink makers only. Restaurants, bars and cafés are on the Restaurant & Foodservice page.'},
 {id:'electricity',title:'Electricity & Utilities',legacy:['electricity'],specific:['2211'],context:['22'],atecoSpecific:['D','D35'],atecoContext:[],meaning:'Utilities (NAICS 22) includes electricity, gas, water and sewage. ATECO D is electricity, gas, steam and air conditioning supply. Firm counts are not electricity use or a household bill.',missing:'County electricity prices, use and household bills are not integrated.'},
 {id:'fuel',title:'Fuel & Gasoline',legacy:['fuel'],specific:['447','4571','211','3241'],context:[],atecoSpecific:['B06','C19'],atecoContext:['B'],meaning:'Fuel prices and fuel-industry activity have different definitions. ATECO B06 is crude petroleum and natural gas extraction; C19 is coke and refined petroleum. Retail trade as a whole is not gasoline sales.',missing:'County gasoline prices, fuel sales and fuel-specific employment are not integrated.'},
 {id:'water',title:'Water & Necessities',legacy:['water'],specific:['2213'],context:['22'],atecoSpecific:['E36'],atecoContext:['E'],meaning:'Water-specific activity uses NAICS 2213. ATECO E36 is water collection, treatment and supply; Settore E also includes sewerage and waste and is broader context. Housing and rent are excluded.',missing:'County water prices, household water use and consumer necessity spending are not integrated.'},
 {id:'auto',title:'Automotive',legacy:['auto'],specific:['441'],context:[],atecoSpecific:['C29'],atecoContext:[],meaning:'ACI PRA first registrations are new factory registrations (gross of km0), not dealer sales. Ownership transfers net of minivolture measure the used market, not new sales. Radiazioni are deregistrations. Movimprese ATECO C29 counts vehicle manufacturers only — not autofficine, carrozzerie, gommisti or dealers.',missing:'No free official source publishes car sales by state or county. Counts a source does not publish for a place are shown as not published, never estimated.',missingIT:'Car service businesses (autofficine, carrozzerie, gommisti) are counted by province and region, not by comune. Motor-vehicle trade (ATECO G45) and dealer sales are not in the stored Movimprese 2026 extract.'},
 {id:'hotel',title:'Hotels & Accommodation',legacy:['hotel'],specific:['721'],context:['72'],atecoSpecific:['I55'],atecoContext:['I'],meaning:'Accommodation and food services (NAICS 72) includes restaurants. ATECO I55 is accommodation; Settore I also includes restaurants. These firm counts do not isolate occupancy or room revenue.',missing:'County hotel-only occupancy, room rates and RevPAR are not integrated.'},
 {id:'travel',title:'Travel',legacy:['travel','Food & Travel'],specific:['481','5615'],context:['48-49','72'],atecoSpecific:['H51','O79'],atecoContext:['H','I'],meaning:'Transportation and warehousing (NAICS 48–49) includes freight. ATECO H is transport and storage; H51 air transport and O79 travel agencies are narrower. Neither is a tourism-spending total.',missing:'County visitor spending, trips and travel-only sales are not integrated.'},
 {id:'restaurant',title:'Restaurant & Foodservice',legacy:['restaurant'],specific:['722'],context:['72'],atecoSpecific:['I56'],atecoContext:['I'],meaning:'NAICS 72 combines accommodation with food services. ATECO I56 is food and beverage service; Settore I also includes lodging. Firm counts do not measure restaurant revenue or household dining spending.',missing:'County restaurant-only sales and employment are not isolated in the stored NAICS 72 totals.'},
 {id:'fashion',title:'Fashion & Apparel',legacy:['fashion','Retail','Retail business activity'],specific:['448','458'],context:['44-45'],atecoSpecific:['C13','C14','C15'],atecoContext:['G','C'],meaning:'Retail trade (NAICS 44–45) covers many industries. ATECO C13–C15 are textiles, apparel and leather manufacturing; Settore G is all wholesale and retail. These are not apparel-only sales.',missing:'County apparel-only sales, employment and establishments are not isolated in broad retail totals.'},
 {id:'luxury',title:'Personal Luxury',legacy:['luxury'],specific:[],context:[],atecoSpecific:[],atecoContext:[],meaning:'Luxury has no single comparable NAICS or ATECO sector. Global market estimates cannot be assigned to a county.',missing:'No county luxury-specific series is integrated.'},
 {id:'demographics',title:'Who is spending',legacy:['demographics','Income','Population','Income & population'],specific:[],context:[],metrics:['CENSUS:POPEST2025:POP','ACS1:B19013_001E','ACS5:B19013_001E','ACS1:B01003_001E','ACS5:B01003_001E','BEA:CAINC1:'],meaning:'Population and income describe residents and resources. Income is not expenditure; county consumer spending is not available.',missing:'County consumer expenditure is not published by the integrated sources.'},
];
export const sectorPolicy=(id:string)=>SECTOR_POLICIES.find(p=>p.id===id);
const matches=(code:string,prefix:string)=>code===prefix||(!prefix.includes('-')&&code.startsWith(prefix));
const atecoHit=(o:CatalogObservation,codes:string[]|undefined)=>!!o.industry?.code&&o.industry.classification==='ATECO'&&!!codes?.some(code=>o.industry!.code===code);
export function sectorRows(rows:readonly CatalogObservation[],geographyId:string,section:string):CatalogObservation[]{
 const policy=sectorPolicy(section);if(!policy)return [];
 return rows.filter(o=>o.geographyId===geographyId&&(policy.legacy.includes(o.sector)||policy.metrics?.some(m=>o.metricId.startsWith(m))||
   // Specific codes match their sub-industries (721 → 721110); context codes are the broad aggregate itself (72 ≠ 7211 hotels on the Food page).
   (!!o.industry?.code&&o.industry.classification==='NAICS'&&(policy.specific.some(code=>matches(o.industry!.code,code))||policy.context.includes(o.industry.code)))||
   atecoHit(o,policy.atecoSpecific)||atecoHit(o,policy.atecoContext)));
}
export function sectorScope(o:CatalogObservation,section:string):'specific'|'broad context'{
 const p=sectorPolicy(section);
 if(atecoHit(o,p?.atecoContext)||(o.industry?.code&&p?.context.includes(o.industry.code))||(section==='fashion'&&o.sector==='Retail business activity'))return 'broad context';
 return 'specific';
}
const names:Record<string,string>={'22':'Utilities','48-49':'Transportation & warehousing','72':'restaurants and hotels together','44-45':'Retail trade'};
export function sectorLabel(o:CatalogObservation):string {
 const metric=o.metricId;
 const label=/^QWI:/.test(metric)?metric.includes(':Emp:')?'Workplace jobs':metric.includes(':EarnS:')?'Average monthly earnings':metric.includes(':HirA:')?'Hires':metric.includes(':Sep:')?'Separations':o.label:
 /^CBP:/.test(metric)?metric.includes(':ESTAB:')?'Employer business locations':metric.includes(':PAYANN:')?'Annual payroll':metric.includes(':EMP:')?'Employees at local businesses':o.label:
 /^ACI:PRA:/.test(metric)?o.label:/^MOVIMPRESE:/.test(metric)?(o.industry?.code==='C29'?`${o.label} · vehicle manufacturers`:`${o.label}`):o.label;
 if(!o.industry?.code||o.industry.code==='TOTAL')return label;
 if(o.industry.classification==='ATECO'&&o.industry.code==='C29')return `${o.label} · vehicle manufacturers (ATECO C29)`;
 const atecoName=o.industry.classification==='ATECO'?(o.industry.sector||o.industry.code):undefined;
 return `${label} · ${(o.industry.classification==='NAICS'?names[o.industry.code]:undefined)??(atecoName?`ATECO ${o.industry.code}`:`${o.industry.classification} ${o.industry.code}`)}`;
}
/** A monthly bulletin's release is just its own period (ACI:AUTOTREND:2026-10 for 2026-10): consecutive bulletins are one series.
 * Releases that revise the same period (different releaseId, same date) stay separate, as before. */
const bulletin=(o:CatalogObservation)=>!!o.releaseId&&o.releaseId.endsWith(`:${o.date}`);
export function sectorSeries(rows:CatalogObservation[]):CatalogObservation[][] {
 const groups:CatalogObservation[][]=[];
 for(const row of rows){const group=groups.find(g=>sameSeries(g[0],row)&&(g[0].releaseId===row.releaseId||(bulletin(g[0])&&bulletin(row))));if(group)group.push(row);else groups.push([row]);}
 return groups.map(g=>g.slice().sort((a,b)=>observationOrder(a)-observationOrder(b)));
}
const moviRank=(o:CatalogObservation)=>o.metricId.endsWith(':ATTIVE')?0:o.metricId.endsWith(':REGISTRATE')?1:o.metricId.endsWith(':ISCRIZIONI')?2:o.metricId.endsWith(':CESSAZIONI')?3:o.metricId.endsWith(':SALDO')?4:5;
const aciRank=(o:CatalogObservation)=>o.metricId.endsWith(':FIRST_REG')?0:o.metricId.endsWith(':OWNERSHIP_TRANSFER')?1:o.metricId.endsWith(':DEREGISTRATION')?2:3;
const score=(o:CatalogObservation)=>o.datasetId==='BMC_BOTTLED_WATER'?(o.metricId.endsWith(':retail')?-3:o.metricId.endsWith(':volume')?-2:-1):o.datasetId==='FACTMR_STILL_WATER'?-3:o.datasetId==='ACI:AUTOTREND'?aciRank(o):o.datasetId==='MOVIMPRESE:QUARTERLY'?3+moviRank(o)+((o.industry?.code?.length??0)>1?0:0.5):o.datasetId==='QWI'?(o.metricId.includes(':Emp:')?0:o.metricId.includes(':EarnS:')?1:5):o.datasetId==='CBP'?(o.metricId.includes(':ESTAB:')?2:o.metricId.includes(':PAYANN:')?3:6):4;
export function latestSectorObservations(rows:CatalogObservation[]):CatalogObservation[]{
 return sectorSeries(rows.filter(o=>!LEGACY_WATER_CAVEATS[o.metricId])).map(group=>{const actual=group.filter(o=>o.status!=='forecast'&&isNumericObservation(o));return actual.at(-1)??group.at(-1)!;})
 .sort((a,b)=>score(a)-score(b)||observationOrder(b)-observationOrder(a)||a.metricId.localeCompare(b.metricId));
}
export function sectorHistory(rows:CatalogObservation[],current:CatalogObservation):CatalogObservation[]{return exactSeries(rows.filter(o=>o.releaseId===current.releaseId),current).filter(o=>observationOrder(o)<=observationOrder(current)).slice(-12);}
/** Plain names for the ATECO codes Pulse uses; section letters are "all … combined" context. */
export const ATECO_PLAIN:Record<string,string>={
 C10:'Food producers',C11:'Drink producers',I56:'Restaurants, bars & cafés',I55:'Hotels & other lodging',H51:'Airlines',O79:'Travel agencies & tour operators',
 C13:'Textile makers',C14:'Clothing makers',C15:'Leather & shoe makers',B06:'Oil & gas extraction',C19:'Fuel refineries',D35:'Electricity & gas suppliers',E36:'Water suppliers',C29:'Vehicle makers',
 I:'Hotels & restaurants, all combined',H:'Transport & storage, all combined',C:'Manufacturing, all combined',G:'Wholesale & retail, all combined',B:'Mining, all combined',D:'Energy suppliers, all combined',E:'Water & waste, all combined',TOTAL:'All businesses'};
/** One plain sentence per sector: what a "business" here is, and what it is not. */
export const SECTOR_COUNT_NOTE:Record<string,string>={
 food:'Companies registered with the Chamber of Commerce that make food or drinks. Restaurants, bars and cafés are on the Restaurant & Foodservice page.',
 hotel:'Companies registered with the Chamber of Commerce that provide accommodation. One company can run several hotels, so this is not the number of hotels or beds.',
 travel:'Airline companies and travel agencies registered here. This does not count airports, flights or visitors.',
 restaurant:'Companies that run restaurants, bars and cafés. One company can run several venues, so this is not the number of restaurants.',
 fashion:'Companies that make textiles, clothing, leather goods and shoes. Clothing shops are not included.',
 fuel:'Companies that extract oil and gas or refine fuel. Petrol stations are not included.',
 electricity:'Companies that supply electricity, gas and heating. This is not how much energy households use.',
 water:'Companies that collect, treat and supply water. This is not how much water households use.',
 auto:'Companies that build cars, trailers and their parts. Dealers and repair shops are not included.',
};
