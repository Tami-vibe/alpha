import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..');
const pages=['home','capabilities','technology','approach','company','contact','colophon','institutions','data-security','accessibility','privacy','cookies','products','investors','brand-identity','cinematic'];
const files=new Set();const owners=new Map();
function visit(file,page){if(!fs.existsSync(path.join(root,file)))return;let set=owners.get(file);if(!set)owners.set(file,set=new Set());if(set.has(page))return;set.add(page);files.add(file);const text=fs.readFileSync(path.join(root,file),'utf8');
 for(const match of text.matchAll(/(?:from\s*|import\s*\(?\s*|(?:src|href)=)["']([^"']+)["']/g)){
  let ref=match[1];if(ref.includes('?'))ref=ref.split('?')[0];if(!ref.startsWith('.')&&!ref.startsWith('/'))continue;
  const target=ref.startsWith('/')?ref.slice(1):path.posix.normalize(path.posix.join(path.posix.dirname(file),ref));
  for(const candidate of [target,target+'.ts',target+'.css',target+'/index.ts'])if(fs.existsSync(path.join(root,candidate))&&fs.statSync(path.join(root,candidate)).isFile()&&/\.(html|ts|css)$/.test(candidate)){visit(candidate,page);break;}
 }
}
for(const page of pages)visit(page==='home'?'index.html':page==='cinematic'?'experiments/cinematic-hero/index.html':page+'/index.html',page);
// Include unmounted source definitions too, but label them as no verified route.
function collect(dir){for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){let f=dir+'/'+e.name;if(e.isDirectory())collect(f);else if(/\.(ts|css)$/.test(f)&&!f.startsWith('src/colors/'))files.add(f);}}
collect('src');files.add('brand-identity/style.css');
const entries=new Map();
function canonical(value){let v=value.toLowerCase();if(v==='white')v='#fff';if(v==='black')v='#000';if(v==='transparent')v='#0000';if(/^#[a-f\d]{3,8}$/.test(v)){let h=v.slice(1);if(h.length<5)h=[...h].map(x=>x+x).join('');if(h.length===6)h+='ff';return {key:'#'+h,hex:'#'+h.slice(0,6),alpha:parseInt(h.slice(6),16)/255};}return {key:v,hex:null,alpha:null};}
function add(value,kind,file,index,source,property){const c=kind==='literal'?canonical(value):{key:value,hex:null,alpha:null};const key=kind+':'+c.key;let e=entries.get(key);if(!e){e={id:crypto.createHash('sha256').update(key).digest('hex').slice(0,12),kind,originals:[],resolvedHex:c.hex,alpha:c.alpha,usages:[]};entries.set(key,e);}if(!e.originals.includes(value))e.originals.push(value);
 const before=source.slice(Math.max(0,index-250),index);const brace=before.lastIndexOf('{');const boundary=before.slice(0,brace).lastIndexOf('}');let selector=brace>=0?before.slice(boundary+1,brace).trim().slice(-180):null;
 const token=before.match(/(--[\w-]+)\s*:\s*$/)?.[1]??null;
 const role=file.includes('/motion/')||file.includes('/effects/')||file.includes('experiments/')||file.includes('math-renderers')?'motion':/background/.test(property)?'background':/border|outline|line/.test(property)||token?.includes('line')?'border':/fill|stroke|stop-color/.test(property)?'icon':/color/.test(property)?'text':token?.match(/bg|surface|paper|night/)?'surface':token?.match(/blue|violet|signal|cyan/)?'accent':'unclassified';
 e.usages.push({file,line:source.slice(0,index).split('\n').length,offset:index,selector,property:property||null,token,role,routes:[...(owners.get(file)||[])],theme:selector?.includes('theme-dark')?'dark':selector?.includes('theme-light')?'light':'context-dependent',state:/hover/.test(selector||'')?'hover':/focus/.test(selector||'')?'focus':/active|pressed/.test(selector||'')?'active':'default/context',definition:token?'token':'hardcoded',context:source.slice(Math.max(0,index-65),Math.min(source.length,index+value.length+65))});}
function balanced(text,start){let depth=0;for(let i=text.indexOf('(',start);i<text.length;i++){if(text[i]==='(')depth++;if(text[i]===')'&&!--depth)return text.slice(start,i+1);}return null;}
for(const file of [...files].sort()){
 if(file.includes('src/icons/manifest')||file.startsWith('src/colors/'))continue;
 const source=fs.readFileSync(path.join(root,file),'utf8');const text=source.replace(/\/\*[\s\S]*?\*\//g,m=>' '.repeat(m.length)).replace(/(^|\n)(\s*)\/\/[^\n]*/g,m=>' '.repeat(m.length));
 for(const m of text.matchAll(/#[a-fA-F\d]{3,8}(?![\w-])|0x[a-fA-F\d]{6}\b/g)){
  if(/(?:href|id)\s*=\s*["']$/.test(text.slice(Math.max(0,m.index-15),m.index)))continue;
  const pre=text.slice(Math.max(0,m.index-100),m.index);let prop=pre.match(/([\w-]+)\s*[:=]\s*["']?\s*$/)?.[1]||'';add(m[0].startsWith('0x')?'#'+m[0].slice(2):m[0],'literal',file,m.index,source,prop);
 }
 for(const m of text.matchAll(/\b(?:rgba?|hsla?|oklch|oklab|color-mix|(?:repeating-)?(?:linear|radial|conic)-gradient)\(/g)){const value=balanced(text,m.index);if(value)add(value,/gradient/.test(m[0])?'gradient':/var\(|calc\(|color-mix/.test(value)?'derived':'literal',file,m.index,source,text.slice(Math.max(0,m.index-70),m.index).match(/([\w-]+)\s*[:=]\s*["']?\s*$/)?.[1]||'');}
 for(const m of text.matchAll(/(?:color|background(?:-color)?|fill|stroke|stop-color|border-color)\s*[:=]\s*["']?\s*(white|black|transparent|currentColor)\b/g)){let i=m.index+m[0].lastIndexOf(m[1]);add(m[1],m[1]==='currentColor'?'derived':'literal',file,i,source,m[0].split(/[:=]/)[0].trim());}
 for(const m of text.matchAll(/const\s+vec3\s+(BLUE|VIOLET|CYAN|RED|WHITE|BLACK|\w*COLOR\w*)\s*=\s*(vec3\([^)]*\))/g))add(m[2],'shader-color',file,m.index,source,m[1]);
}
for(const file of files){if(!file.endsWith('.html'))continue;const source=fs.readFileSync(path.join(root,file),'utf8');for(const m of source.matchAll(/<(linearGradient|radialGradient)\b[\s\S]*?<\/\1>/g)){add(m[0],'svg-gradient',file,m.index,source,'SVG gradient');}}
const all=[...entries.values()];const result={version:1,generatedBy:'scripts/inventory-colors.mjs',scope:{canonicalPages:pages,files:[...files].filter(x=>!x.startsWith('src/colors/')).sort(),notes:['Only explicit source-defined expressions are inventoried; pixel/procedural output has no single reliable HEX.','Computed inherited var() values and interactive combinations require browser context.','Roles and selectors are source-context classifications, not design-intent claims; unclassified entries require review.','Offsets are retained because compiled CSS/HTML often occupies one line.','Generated icon manifest and QA/build outputs excluded to avoid counting copied metadata.']},counts:{entries:all.length,usages:all.reduce((n,e)=>n+e.usages.length,0),literals:all.filter(e=>e.kind==='literal').length,gradients:all.filter(e=>e.kind==='gradient').length,derived:all.filter(e=>e.kind==='derived').length,shaderColors:all.filter(e=>e.kind==='shader-color').length,svgGradients:all.filter(e=>e.kind==='svg-gradient').length},entries:all};
fs.writeFileSync(path.join(root,'src/colors/manifest.json'),JSON.stringify(result,null,2)+'\n');console.log(result.counts);
