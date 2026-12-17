import { withSignalMotion, signalMotionLabel, pixelStyles, type PixelStyle } from './signal-motion';
import './motion.css';
import './studio.css';
import rawManifest from './manifest.json?raw';
export interface Usage { page: string; route: string; file: string; ordinal?: number; component: string; attributes?: Record<string,string>; paints?: Record<string,string>[] }
export interface InventoryEntry { id: string; name: string; category: string; kind: 'icon'|'artwork'; source: string; method: string; glyph?: string; usage: Usage[]; capabilities: Record<string,boolean>; animationOwner: string }
export const iconManifest = JSON.parse(rawManifest) as {counts:{icons:number;artwork:number;inlineSVGInstances:number};entries:InventoryEntry[];proceduralArtwork:{name:string;owner:string;pages:string[]}[]};
import catalog from './official-catalog.json';
import { officialIcons } from './geometry';
import { comparisonEntries, comparisonGroups, comparisonRow, comparisonSearch, role } from './comparisons';
// Historical icon placements on the retired directory have no public target.
for (const entry of iconManifest.entries) entry.usage = entry.usage.filter(u => u.route !== '/products/');
type Asset = typeof catalog[number];
export function mountIconLibrary():()=>void {
 const host=document.querySelector<HTMLElement>('#icon-library');if(!host)return()=>{};
 host.innerHTML=`<div class="brand-section-heading"><p class="brand-label">Brand identity / Icon transitions</p><h2>Icon Studio</h2><p>Every Alpha icon, its replacement and the idea it represents. Compare the saved Alpha designs with the official assets, then follow each icon to its website locations.</p></div>
 <div class="icon-studio-views" role="group" aria-label="Studio view"><button type="button" data-view="comparisons" aria-pressed="true">Alpha → Replacement</button><button type="button" data-view="gallery" aria-pressed="false">Browse asset gallery</button></div>
 <fieldset class="icon-studio-controls"><legend>Compare & preview</legend>
 <label>Replacement source <select data-control="source"><option value="line">Line / Lucide</option><option value="pixel" selected>Pixel / HackerNoon</option></select></label>
 <label>Category <select data-control="category"><option value="all">All categories</option>${comparisonGroups.map(c=>`<option>${c}</option>`).join('')}</select></label>
 <label>Pixel style <select data-control="style">${Object.entries(pixelStyles).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label>
 <label>Size <input data-control="size" type="range" min="24" max="96" step="24" value="72"><output>72 px</output></label>
 <label>Color <input data-control="color" type="color" value="#252522"></label>
 <label>Motion <select data-control="motion"><option value="signal" selected>Outline pixel chase</option><option value="none">Still</option><option value="lift">Lift on hover / focus</option><option value="flicker">Soft flicker</option></select></label>
 <label>Cycle <input data-control="duration" type="range" min="1600" max="10000" step="200" value="4000"><output>4000 ms</output></label><button type="button" data-reset>Reset</button>
 <p>Preview controls do not change website settings. Pixel style draws the same grid as squares, small dots or terminal symbols. One red cell follows the outline; interior details stay black. Line assets use a stroke pulse. Reduced motion follows your device settings.</p></fieldset>
 <label class="icon-studio-search">Find an Alpha icon, meaning or website location<input type="search" placeholder="Try Software, Security or Homepage" aria-label="Search icon inventory"></label>
 <p class="icon-studio-source"></p><p class="icon-studio-status" aria-live="polite"></p><div class="icon-studio-grid icon-comparisons"></div><button type="button" class="icon-studio-more">Show more icons</button>
 <details class="icon-studio-procedural"><summary>Existing artwork and rendering owners</summary>${iconManifest.proceduralArtwork.map(a=>`<p>${a.name}: ${a.owner}; ${a.pages.join(', ')}</p>`).join('')}</details>`;
 const controls=host.querySelector<HTMLFieldSetElement>('fieldset')!;
 const search=host.querySelector<HTMLInputElement>('input[type=search]')!;
 const grid=host.querySelector<HTMLElement>('.icon-studio-grid')!;
 const more=host.querySelector<HTMLButtonElement>('.icon-studio-more')!;
 const select=(key:string)=>controls.querySelector<HTMLInputElement|HTMLSelectElement>(`[data-control="${key}"]`)!;
 let limit=48;let view='comparisons';
 const entries=comparisonEntries(iconManifest.entries);
 const motionObserver=new IntersectionObserver(changes=>{for(const change of changes)change.target.classList.toggle('icon-motion-paused',!change.isIntersecting);},{rootMargin:'160px'});
 function observeCards(){motionObserver.disconnect();for(const card of grid.children){card.classList.add('icon-motion-paused');motionObserver.observe(card);}}
 const usages=(asset:Asset)=>iconManifest.entries.filter(e=>asset.inventoryIds.includes(e.id)).flatMap(e=>e.usage);
 function render(){
  const source=select('source').value, category=select('category').value,style=select('style').value as PixelStyle,query=search.value.trim().toLowerCase();
  if(view==='comparisons'){
   const filtered=entries.filter(e=>(category==='all'||role(e).category===category)&&comparisonSearch(e,source).includes(query));
   grid.classList.add('icon-comparisons');grid.replaceChildren(...filtered.slice(0,limit).map(e=>comparisonRow(e,source,entries.indexOf(e),style)));
   host!.querySelector('.icon-studio-status')!.textContent=`${Math.min(limit,filtered.length)} of ${filtered.length} Alpha icon roles${filtered.length?'':'. Try another name, meaning or location.'}`;
   host!.querySelector('.icon-studio-source')!.innerHTML='Original Alpha designs are preserved from the pre-HackerNoon site backup. Replacements use outlined pixel assets with separated squares and a single red contour accent, plus refined archived Alpha symbols. <a href="/credits/">Source & license records ↗</a>';
   more.hidden=limit>=filtered.length;observeCards();return;
  }
  grid.classList.remove('icon-comparisons');
  const filtered=catalog.filter(a=>a.source===source&&(category==='all'||a.category===category)&&`${a.name} ${a.category} ${usages(a).map(u=>u.page+' '+u.file).join(' ')}`.toLowerCase().includes(query));
  grid.replaceChildren();
  for(const asset of filtered.slice(0,limit)){
   const card=document.createElement('article');card.className='icon-studio-card icon-studio-symbol';card.tabIndex=0;card.dataset.assetId=asset.id;
   const preview=document.createElement('div');preview.className='icon-studio-preview';
   const svg=new DOMParser().parseFromString(withSignalMotion(asset.markup,asset.name,true,asset.source,style),'image/svg+xml').documentElement;svg.setAttribute('aria-hidden','true');svg.setAttribute('class','icon-studio-svg');svg.setAttribute('data-icon-family',asset.source);preview.append(document.importNode(svg,true));
   const name=document.createElement('h3');name.textContent=asset.name;
   const meta=document.createElement('p');meta.textContent=signalMotionLabel(asset.name,asset.source)+' · '+(asset.source==='pixel'?'HackerNoon · CC BY 4.0':'Lucide · ISC / MIT');
   const details=document.createElement('details');details.className='icon-studio-locations';const summary=document.createElement('summary');const current=asset.inventoryIds.some(id=>officialIcons[id]?.source===asset.source&&officialIcons[id]?.name===asset.name);
   summary.textContent=current?'Website usage locations':'Equivalent website roles';details.append(summary);
   if(!current&&usages(asset).length){const note=document.createElement('p');note.textContent='Alternative source for these roles. Current website icons use the other source.';details.append(note);}
   const seen=new Set<string>();for(const use of usages(asset)){const key=use.route+use.component;if(seen.has(key))continue;seen.add(key);const a=document.createElement('a');a.href=use.route;a.textContent=use.page+' · '+use.component;const file=document.createElement('code');file.textContent=use.file;a.append(file);details.append(a);}
   if(!seen.size){const p=document.createElement('p');p.textContent='Available asset; no current website placements.';details.append(p);}
   const sourceLink=document.createElement('a');sourceLink.href=asset.source==='pixel'?'https://github.com/hackernoon/pixel-icon-library':'https://lucide.dev';sourceLink.textContent='Official source';
   const license=document.createElement('a');license.href='/credits/';license.textContent='Credits & license terms';
   card.append(preview,name,meta,details,sourceLink,document.createElement('br'),license);card.dataset.preview='ready';grid.append(card);
  }
  host!.querySelector('.icon-studio-status')!.textContent=`${Math.min(limit,filtered.length)} of ${filtered.length} matching assets${filtered.length?'':'. Try another search or source.'}`;
  host!.querySelector('.icon-studio-source')!.innerHTML=source==='pixel'?'Pixel icons by <a href="https://hackernoon.com">HackerNoon</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Original geometry; presentation color, scale and optional motion adjusted.':'Line icons by <a href="https://lucide.dev">Lucide contributors</a>, ISC; Feather-derived icons retain MIT notices. <a href="/credits/">Full credits</a>.';
  more.hidden=limit>=filtered.length;observeCards();
 }
 function appearance(){
  host!.dataset.motion=select('motion').value;
  for(const key of ['size','color','duration']){const value=select(key).value;host!.style.setProperty('--icon-'+key,value+(key==='size'?'px':key==='duration'?'ms':''));const output=select(key).parentElement?.querySelector('output');if(output)output.textContent=value+(key==='size'?' px':' ms');}
 }
 function change(event:Event){appearance();const key=(event.target as HTMLElement).dataset.control;if(key==='source'||key==='category'){limit=48;render();}else if(key==='style')render();}
 function filter(){limit=48;render();}
 function loadMore(){limit+=48;render();}
 function changeView(event:Event){const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-view]');if(!button)return;view=button.dataset.view!;for(const b of host!.querySelectorAll<HTMLButtonElement>('[data-view]'))b.setAttribute('aria-pressed',String(b===button));select('category').innerHTML='<option value="all">All categories</option>'+(view==='comparisons'?comparisonGroups:[...new Set(catalog.map(a=>a.category))]).map(c=>`<option>${c}</option>`).join('');search.value='';limit=48;render();}
 host.querySelector('.icon-studio-views')!.addEventListener('click',changeView);
 function reset(){for(const input of controls.querySelectorAll<HTMLInputElement>('input'))input.value=input.defaultValue;select('source').value='pixel';select('category').value='all';select('style').value='square';select('motion').value='signal';search.value='';limit=48;appearance();render();}
 controls.addEventListener('input',change);search.addEventListener('input',filter);more.addEventListener('click',loadMore);controls.querySelector('[data-reset]')!.addEventListener('click',reset);appearance();render();
 return()=>{motionObserver.disconnect();host.querySelector('.icon-studio-views')!.removeEventListener('click',changeView);controls.removeEventListener('input',change);search.removeEventListener('input',filter);more.removeEventListener('click',loadMore);controls.querySelector('[data-reset]')!.removeEventListener('click',reset);};
}
