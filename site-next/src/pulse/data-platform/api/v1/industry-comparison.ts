import type { CatalogObservation } from '../../schemas/metric';
/** Compatible cross-sectional records only; never infer temporal growth or cross-provider equivalence. */
export function getIndustryComparisonV1(reference: CatalogObservation, observations: readonly CatalogObservation[]) {
  const allowed=(row:CatalogObservation)=>row.provenance==='official-census'&&!row.partial&&row.valueNumeric!==undefined&&!!row.industry?.vintage&&(row.datasetId==='CBP'?row.status==='actual'&&!row.qualityFlag:row.datasetId==='QWI'?row.status==='estimate'&&!!row.releaseId&&['1','6','10'].includes(String(row.qualityFlag)):false);
  if(!allowed(reference))return [];
  return observations.filter(row=>allowed(row)&&row.datasetId===reference.datasetId&&row.source===reference.source&&row.sourceUrl===reference.sourceUrl&&row.metricId===reference.metricId&&row.date===reference.date&&row.unit===reference.unit&&row.releaseId===reference.releaseId&&row.industry?.classification===reference.industry?.classification&&row.industry?.code===reference.industry?.code&&row.industry?.vintage===reference.industry?.vintage&&JSON.stringify(row.industry?.dimensions)===JSON.stringify(reference.industry?.dimensions));
}
