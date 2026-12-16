/** Bounded county audit export. Reads existing publication only. */
import {readFileSync,writeFileSync} from 'node:fs';
import {countyCoverage} from '../site-next/src/pages/pulse/county-coverage';
import {SAMPLE_COUNTIES} from './pulse-source-samples';
const counties=SAMPLE_COUNTIES.map(geoid=>{const place=JSON.parse(readFileSync(`site-next/pulse/api/v1/places/US-${geoid}.json`,'utf8'));return {geoid,name:place.node.name,...countyCoverage(place.catalog,place.providerCoverage)};});
writeFileSync('artifacts/pulse-county-reliability/county-coverage.json',JSON.stringify(counties,null,2));
const fields=['geoid','datasetId','metricId','label','unit','source','naics','vintage','records','numericRecords','firstPeriod','latestPeriod','latestProviderPeriod','availability','qualityFlag','historyGaps','connectedPairs','changeComparable','officialSourceRecords','attributedRecords','comparisonReason','limitation'] as const;
writeFileSync('artifacts/pulse-county-reliability/county-by-indicator.csv',[fields.join(','),...counties.flatMap(c=>c.indicators.map(i=>fields.map(f=>JSON.stringify(String(i[f]??''))).join(',')))].join('\n')+'\n');
console.log(counties.map(c=>({geoid:c.geoid,records:c.records,series:c.indicators.length})));
