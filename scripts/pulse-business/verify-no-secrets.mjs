import { readdir,writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve,join } from 'node:path';
const secrets=[...new Set(['CENSUS_API_KEY','BEA_API_KEY','FRED_API_KEY'].map(name=>process.env[name]).filter(Boolean))];
const tokens=[...new Set(secrets.flatMap(secret=>[secret,encodeURIComponent(secret)]))].map(value=>Buffer.from(value));
if(!tokens.length)throw new Error('No configured provider credentials available for leak verification');
const overlap=Math.max(...tokens.map(token=>token.length));let count=0;
async function files(root){const result=[];for(const entry of await readdir(root,{withFileTypes:true})){if(entry.name.startsWith('.pulse-'))continue;const path=join(root,entry.name);if(entry.isDirectory())result.push(...await files(path));else if(entry.isFile())result.push(path);}return result;}
for(const root of ['site-next/pulse/api/v1','site-next/dist','site-next/src/data/pulse-nationwide/business'])for(const path of await files(root)){
 let tail=Buffer.alloc(0);
 for await(const chunk of createReadStream(path,{highWaterMark:1024*1024})){const data=Buffer.concat([tail,chunk]);if(tokens.some(token=>data.includes(token))){console.error('FAIL: a provider credential was found in an output; value withheld');process.exit(1);}tail=data.subarray(Math.max(0,data.length-overlap));}
 count++;
}
const result={status:'PASS',configuredProviderSecrets:secrets.length,filesChecked:count,matches:0,credentialValuesPrinted:false};await writeFile('artifacts/pulse-mission-2b/secret-scan.json',JSON.stringify(result,null,2)+'\n');console.log(result);
