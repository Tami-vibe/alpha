import {GEO_NODES,getGeoAncestors,getGeoChildren} from '../../pulse/data-platform/schemas/hierarchy';
import {regionOptions,countyOptions,sourceAreaOptions,municipalityOptions} from './geographic-options';
import type {GeographicSelection} from './geographic-state';
import {revealSelectedGeography} from './geography-navigation';
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
/** Plain place labels for every selector and heading (one rule, used everywhere).
 * Type is shown only to tell same-named places apart; 'County equivalent' reads 'County' when the name already says County. */
export const placeKind=(n:{name:string;localType:string})=>n.localType==='County equivalent'&&/\bCounty$/.test(n.name)?'County':n.localType;
export const placeLabel=(n:{name:string;localType:string},siblings:readonly {name:string}[]=[])=>`${n.name}${siblings.filter(r=>r.name===n.name).length>1?` · ${placeKind(n)}`:''}`;
export function renderSharedGeographicControls(id:string):string {
  const ancestors=getGeoAncestors(id),node=ancestors.at(-1),country=node?.level==='aggregate'?node.id:node?.countryCode??'world',region=ancestors.find(n=>n.level==='admin1'),province=ancestors.find(n=>n.level==='admin2');
  const options=(rows:typeof GEO_NODES,value:string,placeholder:string)=>`<option value="">${placeholder}</option>${rows.map(n=>`<option value="${esc(n.id)}"${n.id===value?' selected':''}>${esc(placeLabel(n,rows))}</option>`).join('')}`;
  const regions=regionOptions(GEO_NODES,country),counties=countyOptions(GEO_NODES,region?.id??''),areas=sourceAreaOptions(GEO_NODES,node?.level==='statistical'?node.parentId??country:id);
  const it=country==='IT',us=country==='US',municipalities=municipalityOptions(GEO_NODES,province?.id??'');
  // Step-by-step chips: Italy is Regione › Provincia › Comune, the US is State › County. Steps without choices are not shown.
  const chip=(key:string,label:string,select:string,show=true)=>show?`<label class="pulse-place" data-chip="${key}"><span class="pulse-place__label">${label}</span>${select}</label>`:'';
  return `<div class="pulse-geo-controls pulse-chips" data-shared-geography>
    <label class="pulse-place" data-chip="country"><span class="pulse-place__label">Country</span><select data-shared-country><option value="world"${country==='world'?' selected':''}>All countries</option>${getGeoChildren('world').map(n=>`<option value="${n.id}"${n.id===country?' selected':''}>${esc(n.name)}</option>`).join('')}</select></label>
    ${chip('region',it?'Regione':us?'State':'Region',`<select data-shared-region>${options(regions,region?.id??'',it?'Tutte le regioni':us?'All states':'All regions')}</select>`,regions.length>0)}
    ${chip('county',it?'Provincia':us?'County':'District',`<select data-shared-county>${options(counties,province?.id??'',it?'Tutte le province':us?'All counties':'All districts')}</select>`,counties.length>0)}
    ${it?chip('municipality','Comune',`<select data-shared-municipality>${options(municipalities,node?.level==='admin3'?id:'','Tutti i comuni')}</select><input type="search" class="pulse-place__search" data-geography-search data-search-target="[data-shared-municipality]" aria-label="Cerca comune" placeholder="Cerca…">`,municipalities.length>0):''}
    ${areas.length?chip('area',it?'Area NUTS':'City / metro',`<select data-shared-area>${options(areas,node?.level==='statistical'?id:'','Select an area')}</select>`):''}</div>`;
}
export function wireSharedGeographicControls(root:HTMLElement,state:GeographicSelection):()=>void {
  const change=(event:Event)=>{
    const field=event.target;if(!(field instanceof HTMLSelectElement)||!field.closest('[data-shared-geography]'))return;
    const country=root.querySelector<HTMLSelectElement>('[data-shared-country]')?.value??'world';
    const region=root.querySelector<HTMLSelectElement>('[data-shared-region]')?.value;
    const province=root.querySelector<HTMLSelectElement>('[data-shared-county]')?.value;
    const selector=field.matches('[data-shared-country]')?'[data-shared-country]':field.matches('[data-shared-region]')?'[data-shared-region]':field.matches('[data-shared-county]')?'[data-shared-county]':field.matches('[data-shared-municipality]')?'[data-shared-municipality]':'[data-shared-area]';
    state.select(field.value||(field.matches('[data-shared-municipality]')?province||region||country:(field.matches('[data-shared-area],[data-shared-county]')?region||country:country)));
    root.querySelector<HTMLSelectElement>(selector)?.focus({preventScroll:true});
    requestAnimationFrame(()=>{if(root.isConnected)revealSelectedGeography(root);});
  };
  const disposeSearch=wireGeographicSearch(root);
  root.addEventListener('change',change);return()=>{root.removeEventListener('change',change);disposeSearch();};
}
export function renderGeographicBreadcrumbs(id:string,section:string,sectionId:string):string {
  const ancestors=getGeoAncestors(id).filter(n=>n.id!=='world'||id==='world');
  return `${ancestors.map(n=>`<a data-geographic-crumb="${esc(n.id)}" href="?geo=${encodeURIComponent(n.id)}#${encodeURIComponent(sectionId)}" title="${esc(n.name)}" aria-label="Select ${esc(n.name)}">${esc(n.name)}</a>`).join('<span class="pulse-topbar__sep" aria-hidden="true">→</span>')}<span class="pulse-topbar__sep" aria-hidden="true">→</span><span class="pulse-topbar__current" aria-current="page" title="${esc(section)}">${esc(section)}</span>`;
}

/** Native selects retain every cataloged option; search narrows visible choices only. */
export function wireGeographicSearch(root:HTMLElement):()=>void{
 const search=(event:Event)=>{const input=event.target;if(!(input instanceof HTMLInputElement)||!input.matches('[data-geography-search]'))return;
  const select=root.querySelector<HTMLSelectElement>(input.dataset.searchTarget??'select[data-no-such-target]');if(!select)return;
  const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
  const query=normalize(input.value.trim());for(const option of Array.from(select.options))option.hidden=!!option.value&&option.value!==select.value&&!normalize(option.textContent??'').includes(query);
 };
 root.addEventListener('input',search);return()=>root.removeEventListener('input',search);
}
