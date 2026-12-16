import './motion.css';
import { redesignedIcon } from './geometry';
/** Stable authored IDs preserve layout, animation classes, and accessible names. */
export function applyIconGeometry():void {
 for(const node of document.querySelectorAll<SVGSVGElement>('svg[data-icon-id]')){
  const replacement=redesignedIcon(node.dataset.iconId!);if(!replacement)continue;
  node.replaceChildren(...replacement.childNodes);
  for(const key of ['viewBox','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','width','height']){const value=replacement.getAttribute(key);if(value!==null)node.setAttribute(key,value);else if(key==='viewBox'||key==='fill'||key==='stroke'||key.startsWith('stroke-'))node.removeAttribute(key);}
  if(!node.hasAttribute('width')&&!node.style.width){node.setAttribute('width','24');node.setAttribute('height','24');}
  node.dataset.iconFamily=replacement.dataset.iconFamily;node.dataset.iconName=replacement.dataset.iconName;
 }
}
