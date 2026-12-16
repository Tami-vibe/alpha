import {GEO_NODES, type GeoNode} from '../../pulse/data-platform/schemas/hierarchy';
import {setNumberStyle} from './financial-model';

type BrowserPort=Pick<Window,'location'|'history'|'localStorage'|'addEventListener'|'removeEventListener'>;
export interface GeographicSelection {
  getId():string;
  getNotice():string;
  select(id:string):void;
  sync():void;
  subscribe(listener:()=>void):()=>void;
  dispose():void;
}
const STORAGE_KEY='alpha-pulse-geography';
/** One source-native identity determines all geographic ancestors. The URL wins over storage. */
export function createGeographicSelection(browser:BrowserPort,nodes:readonly GeoNode[]=GEO_NODES):GeographicSelection {
  const known=new Set(nodes.map(n=>n.id)),listeners=new Set<()=>void>();
  let id='world',notice='';
  const save=()=>{try{browser.localStorage.setItem(STORAGE_KEY,id);}catch{/* Storage is optional. */}};
  const read=(initial=false)=>{
    let requested=new URL(browser.location.href).searchParams.get('geo');
    if(requested===null&&initial){try{requested=browser.localStorage.getItem(STORAGE_KEY);}catch{/* URL-only mode. */}}
    const next=requested&&known.has(requested)?requested:'world';
    const warning=requested&&!known.has(requested)?'The requested geography is not cataloged. Global scope is shown explicitly; select a cataloged location.':'';
    const changed=next!==id||warning!==notice;id=next;notice=warning;save();
    if(initial&&requested&&known.has(requested)&&!new URL(browser.location.href).searchParams.has('geo')){
      const url=new URL(browser.location.href);url.searchParams.set('geo',id);browser.history.replaceState(null,'',url);
    }
    if(changed)listeners.forEach(listener=>listener());
  };
  read(true);
  const sync=()=>read();
  browser.addEventListener('popstate',sync);
  return {
    getId:()=>id,getNotice:()=>notice,
    select(next){
      if(!known.has(next))throw new Error('Geography is not cataloged');
      if(next===id&&!notice)return;
      const url=new URL(browser.location.href);url.searchParams.set('geo',next);
      browser.history.pushState(null,'',url);id=next;notice='';save();listeners.forEach(listener=>listener());
    },sync,
    subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
    dispose(){browser.removeEventListener('popstate',sync);listeners.clear();},
  };
}
const selections=new WeakMap<Window,GeographicSelection>();
export function geographicSelection():GeographicSelection {
  let state=selections.get(window);if(!state){
    const created=createGeographicSelection(window);state=created;selections.set(window,created);
    // First listener, so the number style is set before any view re-renders.
    const style=()=>{const n=GEO_NODES.find(x=>x.id===created.getId());setNumberStyle(n?.countryCode??n?.id);};style();created.subscribe(style);
  }return state;
}
