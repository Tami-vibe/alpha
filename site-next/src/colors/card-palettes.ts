/// <reference types="vite/client" />
import { redesignedIcon } from '../icons/geometry';
import homeSource from '../../index.html?raw';
import { PALETTES, mountCapabilityCanvases } from '../effects/capability-canvases';
import inventorySource from './manifest.json?raw';

/** Card names, icons and gradients come from their real owners, not a second palette. */
export function mountCardPalettes(host: HTMLElement): () => void {
 const source=new DOMParser().parseFromString(homeSource,'text/html');
 const originals=[...source.querySelectorAll<HTMLAnchorElement>('#build [data-capability-grid] > a')];
 const inventory=JSON.parse(inventorySource) as {entries:{resolvedHex:string|null;usages:{token:string|null}[]}[]};
 const section=document.createElement('section');section.id='capability-card-colors';section.className='card-palette-library';
 const heading=document.createElement('h3');heading.textContent='Capability card colors';
 const intro=document.createElement('p');intro.textContent='The four cards in “What we build” on the Homepage. These previews use the same Canvas 2D renderer and palettes as the live cards. Each color fades to transparent; the blends move, so intermediate pixels have no single fixed HEX.';
 const location=document.createElement('a');location.href='/#build';location.textContent='Used on Homepage → Capabilities / What we build';location.className='brand-link';
 const grid=document.createElement('div');grid.className='card-palette-grid';section.append(heading,intro,location,grid);
 originals.forEach((original,index)=>{
  const card=document.createElement('article');card.className='card-palette-card';
  const preview=document.createElement('a');preview.href='/#build';preview.className='card-palette-preview';
  const title=original.querySelector(':scope > span > span')?.textContent||`Capability ${index+1}`;preview.setAttribute('aria-label',`${title} on the Homepage`);
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');canvas.width=canvas.height=64;
  const authored=original.querySelector<SVGSVGElement>('svg')!;const icon=redesignedIcon(authored.dataset.iconId!)??authored.cloneNode(true) as SVGSVGElement;icon.removeAttribute('class');icon.classList.add('card-palette-icon');
  const caption=document.createElement('h4');caption.textContent=title;preview.append(canvas,icon,caption);card.append(preview);
  const colors=document.createElement('ul');
  PALETTES[index].forEach(color=>{const item=document.createElement('li');const swatch=document.createElement('span');swatch.className='card-palette-chip';swatch.style.backgroundColor=color;const label=document.createElement('span');const match=inventory.entries.find(e=>e.resolvedHex?.toLowerCase()===color);const tokens=[...new Set(match?.usages.map(u=>u.token).filter((t):t is string=>!!t&&(t.includes('soft')||t==='--color-white'))??[])];label.textContent=`${color.toUpperCase()}${tokens.length?' · '+tokens.join(', '):''}`;item.append(swatch,label);colors.append(item);});
  const usage=document.createElement('p');usage.className='card-palette-source';usage.textContent=`Source: src/effects/capability-canvases.ts · PALETTES[${index}] · / #build card ${index+1}`;card.append(colors,usage);grid.append(card);
 });
 const base=document.createElement('p');base.className='card-palette-source';base.textContent='Shared card surface: --color-surface (#FAFAFA). Icons and headings: --color-ink (#000000). Description: --color-muted (#666666) in the default light theme. The original source uses literal palette values; matching soft-color tokens are shown for identification.';section.append(base);
 const tools=host.querySelector('.color-studio-tools');host.insertBefore(section,tools);
 return mountCapabilityCanvases(section,'.card-palette-preview > canvas');
}
