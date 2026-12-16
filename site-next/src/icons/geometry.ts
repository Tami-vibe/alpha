import { withSignalMotion, type PixelStyle } from './signal-motion';
/** Compatibility adapter. Geometry comes only from pinned official packages. */
import assets from './official-runtime.json';
export const officialIcons: Record<string,{name:string;source:string;markup:string}> = assets;
export function pixelIconMarkup(id:string,studio=false,style?:PixelStyle):string {
 const asset=officialIcons[id];
 return asset ? withSignalMotion(asset.markup.replace(/\s(?:aria-hidden|data-icon-id|data-icon-family|data-icon-name)="[^"]*"/g,''),asset.name,studio,'pixel',style).replace('<svg',`<svg aria-hidden="true" data-icon-id="${id}" data-icon-family="${asset.source}" data-icon-name="${asset.name}"`) : '';
}
export function pixelIconBody(id:string):string {return pixelIconMarkup(id).replace(/^[\s\S]*?<svg[^>]*>/,'').replace(/<\/svg>[\s\S]*$/,'');}
export function redesignedIcon(id:string):SVGSVGElement|null {
 const markup=pixelIconMarkup(id);if(!markup)return null;
 const svg=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;
 svg.classList.add('icon-studio-svg');return document.importNode(svg,true) as unknown as SVGSVGElement;
}
