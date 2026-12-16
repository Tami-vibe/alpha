/// <reference types="vite/client" />
import raw from './manifest.json?raw';
import './studio.css';
import { mountCardPalettes } from './card-palettes';
interface Usage {file:string;line:number;offset:number;selector:string|null;token:string|null;role:string;routes:string[];theme:string;state:string;definition:string;context:string}
interface ColorEntry {id:string;kind:string;originals:string[];resolvedHex:string|null;alpha:number|null;usages:Usage[]}
export const colorManifest=JSON.parse(raw) as {counts:Record<string,number>;entries:ColorEntry[]};
function luminance(rgb:number[]):number{return rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((n,c,i)=>n+c*[.2126,.7152,.0722][i],0);}
function contrast(fg:number[],bg:number[]):string{const a=luminance(fg),b=luminance(bg);return ((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)+':1';}
export function mountColorLibrary():()=>void{
 const host=document.querySelector<HTMLElement>('#brand-colors');if(!host)return()=>{};
 host.innerHTML='<div class="brand-section-heading"><p class="brand-label">Color system / Source inventory</p><h2>Brand Colors</h2><p>Source-defined colors, gradients and contextual expressions. This read-only inventory does not change the website palette.</p></div><div class="color-studio-tools"><label>Search values, tokens, roles or pages<input type="search" aria-label="Search brand colors" placeholder="Try signal, border, company or #4776ff"></label><label>Role<select aria-label="Filter color role"><option value="">All roles</option><option>background</option><option>surface</option><option>text</option><option>accent</option><option>border</option><option>icon</option><option>motion</option><option>unclassified</option></select></label></div><p class="color-studio-status" aria-live="polite"></p><p class="color-studio-note">Contrast figures compare the displayed swatch over white and Night; they are not a site-wide accessibility certification. Contextual expressions and procedural shader output have no universal HEX.</p><div class="color-studio-grid"></div>';
 const disposeCardPalettes=mountCardPalettes(host);
 const grid=host.querySelector('.color-studio-grid')!;const cards:{entry:ColorEntry;card:HTMLElement}[]=[];
 for(const entry of colorManifest.entries){
 const card=document.createElement('article');card.className='color-studio-card';card.dataset.colorId=entry.id;
 const value=entry.originals[0];let paint=value;
 if(entry.kind==='shader-color'){const channels=value.match(/[\d.]+/g)?.map(Number);paint=channels?.length===3?`rgb(${channels.map(c=>c*255).join(',')})`:'';}
 if(entry.kind==='svg-gradient'){const gradient=new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${value}</svg>`,'image/svg+xml').querySelector('linearGradient,radialGradient');if(gradient){const id=gradient.id;paint=`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="64"><defs>${gradient.outerHTML}</defs><rect width="120" height="64" fill="url(#${id})"/></svg>`)}")`;}}
 const swatches=document.createElement('div');swatches.className='color-studio-swatches';
 for(const theme of ['light','dark']){const background=document.createElement('div');background.className=`color-studio-${theme}`;const sample=document.createElement('span');sample.className='color-studio-swatch';sample.style.background=paint;background.append(sample);swatches.append(background);}
 const heading=document.createElement('h3');heading.textContent=entry.kind==='svg-gradient'?`SVG gradient ${value.match(/id="([^"]+)/)?.[1]||entry.id}`:value;const meta=document.createElement('p');const tokens=[...new Set(entry.usages.map(u=>u.token).filter(Boolean))];const count=entry.usages.length;meta.textContent=`${entry.kind} · ${count} source occurrences · ${tokens.length?'shared token + usages':'hardcoded/contextual'}`;
 const tokenText=document.createElement('code');tokenText.textContent=tokens.join(' · ')||'No semantic token declaration';
 const duplicates=document.createElement('small');duplicates.textContent=entry.originals.length>1?`Equivalent spellings: ${entry.originals.join(', ')}`:count>1?'Repeated source definition/use — review before consolidation':'Unique source occurrence';
 const ratio=document.createElement('p');ratio.className='color-studio-contrast';
 card.append(swatches,heading,meta,tokenText,duplicates,ratio);
 const detail=document.createElement('details');const summary=document.createElement('summary');summary.textContent='Source locations and context';detail.append(summary);
 for(const usage of entry.usages){const p=document.createElement('p');p.className='color-studio-location';p.textContent=`${usage.file}:${usage.line} @${usage.offset} · ${usage.role} · ${usage.theme} · ${usage.state} · ${usage.routes.join(', ')||'route not established'} · ${usage.selector||'script/inline context'}`;detail.append(p);}
 card.append(detail);grid.append(card);cards.push({entry,card});
 if(entry.kind==='literal'){
  // Resolve CSS color syntax in the actual browser, without inventing a HEX.
  const computed=getComputedStyle(swatches.querySelector('span')!).backgroundColor;const channels=computed.match(/[\d.]+/g)?.map(Number);
  if(channels&&channels.length>=3){const alpha=channels[3]??1;const rgb=channels.slice(0,3);const light=rgb.map(c=>c*alpha+255*(1-alpha));const dark=rgb.map((c,i)=>c*alpha+[8,9,13][i]*(1-alpha));ratio.textContent=`Resolved ${computed} · white ${contrast(light,[255,255,255])} · Night ${contrast(dark,[8,9,13])}`;card.dataset.resolved=computed;}
 }else ratio.textContent=entry.kind.includes('gradient')?'Gradient: original stops and transparency preserved':'Context-dependent / procedural; no single contrast ratio';
 }
 const search=host.querySelector('input')!;const role=host.querySelector('select')!;function filter(){let count=0;for(const {entry,card}of cards){const text=JSON.stringify(entry).toLowerCase();card.hidden=!text.includes(search.value.toLowerCase())||!!role.value&&!entry.usages.some(u=>u.role===role.value);if(!card.hidden)count++;}host!.querySelector('.color-studio-status')!.textContent=`${count} / ${cards.length} inventory entries · ${colorManifest.counts.usages} source occurrences`;}
 search.addEventListener('input',filter);role.addEventListener('change',filter);filter();return()=>{disposeCardPalettes();search.removeEventListener('input',filter);role.removeEventListener('change',filter);};
}
