import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {isNumericObservation,observationOrder} from './financial-model';
export interface CatalogFilters {sector?:string;status?:string;date?:string;search?:string}
export function filterCatalog(rows:CatalogObservation[],filters:CatalogFilters):CatalogObservation[] {
  const search=filters.search?.trim().toLowerCase();
  return rows.filter(o=>(!filters.sector||o.sector===filters.sector)&&(!filters.status||o.status===filters.status)&&(!filters.date||o.date===filters.date)&&(!search||JSON.stringify(o).toLowerCase().includes(search)));
}
export function availablePeriods(rows:CatalogObservation[],filters:CatalogFilters):string[] {
  return [...new Set(filterCatalog(rows,{...filters,date:''}).sort((a,b)=>observationOrder(b)-observationOrder(a)).map(o=>o.date))];
}
export function latestAvailablePeriod(rows:CatalogObservation[],filters:CatalogFilters):string|undefined {
  return filterCatalog(rows,{...filters,date:''}).filter(isNumericObservation).sort((a,b)=>observationOrder(b)-observationOrder(a))[0]?.date;
}
