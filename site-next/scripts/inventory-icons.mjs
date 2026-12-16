import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {JSDOM} from 'jsdom';
const root=path.resolve(import.meta.dirname,'..');
const pages=['home','capabilities','technology','approach','company','contact','colophon','institutions','data-security','accessibility','privacy','cookies','products','investors','brand-identity','cinematic'];
const entries=new Map();
for(const page of pages){
 const file=page==='home'?'index.html':page==='cinematic'?'experiments/cinematic-hero/index.html':`${page}/index.html`;
 const doc=new JSDOM(fs.readFileSync(path.join(root,file),'utf8')).window.document;
 for(const [ordinal,svg] of [...doc.querySelectorAll('svg')].entries()){
  const copy=svg.cloneNode(true);
  for(const node of [copy,...copy.querySelectorAll('*')])for(const attr of [...node.attributes])if(['class','style','width','height','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','opacity','fill-opacity','stroke-opacity','aria-hidden','xmlns','pathLength'].includes(attr.name)||attr.name.startsWith('data-')){if(['rect','ellipse'].includes(node.tagName)&&['width','height'].includes(attr.name))continue;node.removeAttribute(attr.name);}
  const id=svg.getAttribute('data-icon-id')||crypto.createHash('sha256').update(copy.outerHTML).digest('hex').slice(0,10);
  const view=svg.getAttribute('viewBox');const lucide=svg.getAttribute('class')?.match(/lucide-([\w-]+)/)?.[1];
  const category=svg.getAttribute('data-icon-family')==='pixel'?'Pixel / 11×11':lucide?'Interface':view==='0 0 5 5'?'Pixel 5×5':view==='0 0 8 8'?'Pixel 8×8':view==='0 0 48 48'?'Capability line':view==='0 0 12 10'?'Interface':view?.includes('472 542')?'Identity artwork':['0 0 200 120','0 0 320 200'].includes(view)?'Diagram artwork':'Experimental artwork';
  const parent=svg.closest('a,button,li,figure')||svg.parentElement;
  const label=svg.getAttribute('data-icon-name')||lucide||parent.textContent.trim().replace(/\s+/g,' ').slice(0,70)||`${category} ${id}`;
  const attrs=Object.fromEntries([...svg.attributes].map(a=>[a.name,a.value]));
  const paints=[...svg.querySelectorAll('[fill],[stroke],[style]')].map(x=>Object.fromEntries([...x.attributes].filter(a=>['fill','stroke','stroke-width','style'].includes(a.name)).map(a=>[a.name,a.value])));
  const usage={page,route:page==='home'?'/':page==='cinematic'?'/experiments/cinematic-hero/':`/${page}/`,file,ordinal,component:svg.closest('section')?.id||svg.closest('section')?.getAttribute('aria-labelledby')||svg.closest('header,footer,nav')?.tagName||'page',attributes:attrs,paints};
  if(!entries.has(id))entries.set(id,{id,name:label,category,kind:category.includes('artwork')?'artwork':'icon',source:lucide?'Lucide (inline)':category==='Interface'?'Custom SVG':'Alpha Digital',method:'svg-source',usage:[],capabilities:{size:true,color:!!svg.querySelector('[fill="currentColor"],[stroke="currentColor"]')||svg.getAttribute('stroke')==='currentColor',stroke:!!svg.querySelector('[stroke-width]')||svg.hasAttribute('stroke-width'),opacity:true,animation:!category.includes('artwork')},animationOwner:category==='Capability line'?'src/motion/home.ts':category.startsWith('Pixel')?'CSS hover / src/motion/home.ts':category==='Diagram artwork'?'src/motion/secondary.ts':category==='Identity artwork'?'src/pages/colophon/identity.ts':'source classes'});
  entries.get(id).usage.push(usage);
 }
}
const mainUsage=pages.filter(p=>p!=='cinematic').map(page=>({page,route:page==='home'?'/':`/${page}/`,file:'src/shared/secondary-navigation.ts',component:'mobile menu open state'}));
const extra=(id,name,category,method,source,usage,capabilities)=>({id,name,category,kind:'icon',method,source,usage,capabilities,animationOwner:'original owner; no override applied'});
entries.set('runtime-close',extra('runtime-close','Close menu','Interface','runtime-close','src/shared/secondary-navigation.ts',mainUsage,{size:true,color:true,stroke:true,opacity:true,animation:true}));
for(const name of ['heart','arrow','star','orbit','cube','bracket','grid'])entries.set(`sprite-${name}`,extra(`sprite-${name}`,name,'Motion sprites','sprite','src/motion/sprites.ts',[{page:'home',route:'/',file:'src/motion/sprites.ts',component:'cursor / decorations / particle packs'}],{size:true,color:true,stroke:!['heart','star','grid'].includes(name),opacity:true,animation:true}));
entries.set('cinematic-burger',extra('cinematic-burger','Cinematic hamburger','Interface','css-burger','experiments/cinematic-hero/index.html',[{page:'cinematic',route:'/experiments/cinematic-hero/',file:'experiments/cinematic-hero/index.html',component:'mobile header'}],{size:false,color:false,stroke:false,opacity:true,animation:false}));
for(const [id,glyph] of [['glyph-up-right','↗'],['glyph-down','↓']]){
 const usage=[];for(const page of ['colophon','brand-identity']){const file=`${page}/index.html`;const doc=new JSDOM(fs.readFileSync(path.join(root,file),'utf8')).window.document;for(const n of doc.querySelectorAll('a,button,span'))if([...n.childNodes].some(c=>c.nodeType===3&&c.textContent.includes(glyph)))usage.push({page,route:`/${page}/`,file,component:n.tagName});}
 entries.set(id,{...extra(id,glyph,'Interface','glyph','Text glyph',usage,{size:true,color:true,stroke:false,opacity:true,animation:true}),glyph});
}
const labels={'5b790b6396':'Primary crown-and-heart mark','0a9d86bb7d':'Light identity','5f8e08b65d':'Crystal identity','e7fd4edf65':'Neon identity','a7d6ca1ef1':'Gold identity','120ea848ca':'Mono identity','0deedb5af2':'Blueprint identity','62ab6948f7':'Lamed identity composition','0b56de1a75':'Noise overlay','e5ce42e13f':'Contact pixel symbol','536b1a4f69':'Investors pixel symbol'};
for(const [id,label] of Object.entries(labels))entries.get(id).name=label;
const all=[...entries.values()];all.push({id:'signal-plus',name:'Signal framing plus',category:'Experimental artwork',kind:'artwork',method:'glyph',glyph:'+',source:'src/motion/ColophonSignal.ts',usage:[{page:'colophon',route:'/colophon/',file:'src/motion/ColophonSignal.ts',component:'p::before / p::after'}],capabilities:{size:true,color:true,stroke:false,opacity:true,animation:false},animationOwner:'ColophonSignal'});
const result={version:1,generatedBy:'scripts/inventory-icons.mjs',counts:{icons:all.filter(x=>x.kind==='icon').length,artwork:all.filter(x=>x.kind==='artwork').length,inlineSVGInstances:all.reduce((n,e)=>n+(e.method==='svg-source'?e.usage.length:0),0)},entries:all,proceduralArtwork:[['Cinematic globe','src/effects/cinematic-globe.ts',['home','cinematic']],['Capability gradients','src/effects/capability-canvases.ts',['home']],['Scattered attention','src/effects/scattered-attention.ts',['home']],['Backdrop','src/pages/capabilities/backdrop.ts',['capabilities']],['Torus','src/pages/technology/torus.ts',['technology']],['Math studies','src/pages/colophon/math-lab.ts',['colophon','company','institutions','data-security','accessibility']],['Attractor','src/pages/investors/index.ts',['investors']],['Sphere','src/pages/colophon/particle-sphere.ts',['colophon']],['Boolean','src/pages/colophon/boolean-field.ts',['colophon']],['Particle morph','src/experiments/particle-morph/index.ts',['colophon']],['Signal','src/motion/ColophonSignal.ts',['colophon']],['Footer wordmark','src/effects/footer-wordmark.ts',pages.filter(x=>x!=='cinematic')]].map(([name,owner,pages])=>({name,owner,pages,adapter:'not supported by generic icon controls',capabilities:[]}))};
if(result.counts.icons!==48||result.counts.artwork!==17||result.counts.inlineSVGInstances!==217)throw Error(`Inventory drift: ${JSON.stringify(result.counts)}`);
fs.writeFileSync(path.join(root,'src/icons/manifest.json'),JSON.stringify(result,null,2)+'\n');console.log(result.counts);
