import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {transformSync} from 'esbuild';
const started=Date.now();
const deadline=started+55000;
const guard=()=>{if(Date.now()>deadline)throw Error('55-second watchdog exceeded');};
const root=path.resolve(import.meta.dirname,'..'), out=path.join(root,'dist');
const strip=s=>s.replace(/\/\/[#@][ \t]*sourceMappingURL=[^\r\n]*/g,'').replace(/\/\*[#@][ \t]*sourceMappingURL=[\s\S]*?\*\//g,'');
const queue=['index.html'], seen=new Set(), missing=[];
fs.rmSync(out,{recursive:true,force:true});
while(queue.length){
 guard();const file=queue.shift();if(seen.has(file))continue;
 if(/(?:\.map|\.tsx?)$/.test(file))throw Error('Forbidden runtime source: '+file);
 const source=path.join(root,file);if(!fs.existsSync(source)){missing.push(file);continue;}
 seen.add(file);let data=fs.readFileSync(source);
 if(/\.(?:html|css|js|mjs|json)$/.test(file)){
  let text=data.toString();if(/\.m?js$/.test(file))text=strip(text);
  const refs=[];
  for(const m of text.matchAll(/(?:src|href|poster)\s*=\s*["']([^"']+)["']|url\(\s*["']?([^\s)"']+)|["'`]((?:\/?assets\/|\/?experiments\/|\.\.?\/)[^"'`\s<>]+)["'`]/g))refs.push(m[1]||m[2]||m[3]);
  for(let ref of refs){
   if(/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(ref))continue;
   ref=decodeURIComponent(ref.split(/[?#]/)[0]);if(!ref)continue;
   const resolved=path.posix.normalize(ref.startsWith('/')?ref.slice(1):path.posix.join((/\.m?js$/.test(file)&&!ref.startsWith('.')?'':path.posix.dirname(file)),ref));
   // Bundled package metadata contains development paths; only assets and resource attributes are runtime references.
   if(resolved.startsWith('../'))continue;
   if(fs.existsSync(path.join(root,resolved))&&fs.statSync(path.join(root,resolved)).isFile())queue.push(resolved);
   else if(/\.(?:js|mjs|css|woff2?|ttf|otf|png|jpe?g|webp|gif|svg|mp4|webm|html|glsl|wasm)(?:$)/i.test(resolved)&&!resolved.includes('node_modules'))missing.push(resolved);
  }
  data=Buffer.from(text);
 }
 fs.mkdirSync(path.dirname(path.join(out,file)),{recursive:true});fs.writeFileSync(path.join(out,file),data);
}
let total=0,js=0;
for(const file of seen){guard();const data=fs.readFileSync(path.join(out,file));total+=data.length;
 if(/\.m?js$/.test(file)){js+=data.length;execFileSync(process.execPath,['--check',path.join(out,file)],{timeout:Math.max(1,deadline-Date.now())});if(data.toString()!==strip(fs.readFileSync(path.join(root,file),'utf8')))throw Error('Payload changed: '+file);}
 if(file.endsWith('.html'))for(const m of data.toString().matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){if(!/\bsrc\s*=/.test(m[1])&&m[2].trim()&&!/application\/(?:json|ld\+json)/.test(m[1]))transformSync(m[2],{loader:'js'});}
}
if(missing.length)throw Error('Missing referenced assets: '+[...new Set(missing)].join(', '));
console.log(JSON.stringify({totalBytes:total,javascriptBytes:js,files:[...seen].sort(),sourceMapsExposed:false,missingReferencedAssets:false,staticVerification:'PASS',browserVerification:'UNVERIFIED',elapsedSeconds:(Date.now()-started)/1000},null,2));
