import { mountGoldClifford } from './gold-clifford';
import { mountNeonParticles } from './neon-particles';
import { mountChladniLogo } from './chladni-logo';
import { mountLogoShimmer } from './logo-shimmer';
/** One interactive terminal treatment; other cards keep their original SVG designs. */
export function mountTerminalIdentity():()=>void {
 const section=document.querySelector('section[aria-labelledby="variants-title"]');
 const cards=[...section?.querySelectorAll<HTMLElement>('.identity-grid > div')??[]];
 const card=cards[4],svg=card?.querySelector<SVGSVGElement>('svg');
 const source=document.querySelector<SVGPathElement>('.brand-mark > svg path')??svg?.querySelector<SVGPathElement>('path');
 const context=document.createElement('canvas').getContext('2d');
 if(!card||!svg||!source||!context)return()=>{};
 const path=new Path2D(source.getAttribute('d')!);
 const pre=document.createElement('pre');pre.className='terminal-identity';pre.setAttribute('role','img');pre.setAttribute('aria-label','Alpha crown and heart rendered with terminal symbols');
 const controls=document.createElement('div');controls.className='terminal-symbol-controls';
 controls.innerHTML='<label>Terminal symbol <select aria-label="Terminal symbol"><option value="█">█ Block</option><option value="#"># Hash</option><option value="@">@ At</option><option value="+">+ Plus</option><option value="01">01 Binary</option><option value="custom">Custom</option></select></label><label class="terminal-custom" hidden>Symbol <input aria-label="Custom terminal symbol" maxlength="2" value="/" spellcheck="false"></label>';
 const select=controls.querySelector('select')!,input=controls.querySelector('input')!;
 function paint(){const custom=select.value==='custom';(controls.querySelector('.terminal-custom') as HTMLElement).hidden=!custom;const chars=custom?(input.value||'#'):select.value;const rows:string[]=[];
  for(let y=0;y<60;y++){let row='';for(let x=0;x<80;x++){const px=x*452/80,py=y*522/60;row+=context!.isPointInPath(path,px,py,'evenodd')?chars[(x+y)%chars.length]:' ';}rows.push(row);}
  pre.textContent=rows.join('\n');pre.dataset.symbol=chars;binary.dataset.symbol=chars;digits.querySelectorAll('text').forEach(text=>{text.setAttribute('stroke',chars==='█'?'none':'#fff');text.setAttribute('stroke-width','2.5');text.setAttribute('paint-order','stroke');});
 }
 const artwork=document.createElement('div');artwork.className='terminal-artwork';
 const binary=document.createElementNS('http://www.w3.org/2000/svg','svg');binary.setAttribute('viewBox','-10 -10 472 542');binary.setAttribute('class','terminal-boolean');binary.setAttribute('aria-hidden','true');
 
 const digits=document.createElementNS('http://www.w3.org/2000/svg','g');digits.style.fontFamily='"Geist Mono", monospace';
 cards[0].querySelectorAll('[data-col]').forEach(column=>{const copy=column.cloneNode(true) as SVGGElement;copy.querySelector('rect')?.setAttribute('fill-opacity','0');const text=copy.querySelector('text');if(text){text.setAttribute('fill','#faf8f3');}digits.append(copy);});binary.append(digits);
 const defs=document.createElementNS('http://www.w3.org/2000/svg','defs'),clip=document.createElementNS('http://www.w3.org/2000/svg','clipPath');clip.id='terminal-logo-silhouette';const silhouette=source.cloneNode(true) as SVGPathElement;silhouette.setAttribute('clip-rule','evenodd');clip.append(silhouette);defs.append(clip);binary.prepend(defs);digits.setAttribute('clip-path','url(#terminal-logo-silhouette)');
 const symbols=document.createElementNS('http://www.w3.org/2000/svg','foreignObject');symbols.setAttribute('x','0');symbols.setAttribute('y','0');symbols.setAttribute('width','452');symbols.setAttribute('height','522');symbols.append(pre);binary.prepend(symbols);artwork.append(binary);
 card.classList.add('terminal-logo-card');const oldDisplay=svg.style.display;svg.style.display='none';svg.before(artwork,controls);paint();
 const caption=card.querySelector('span.absolute');const oldCaption=caption?.textContent;if(caption)caption.textContent='Terminal';
 controls.addEventListener('input',paint);
 // Shimmer a stationary logo silhouette without globe geography or rotation.
 const globeCard=cards[1];let disposeGlobe:(()=>void)|undefined;
 const backdrop=document.createElement('div');backdrop.className='identity-country-background';backdrop.setAttribute('aria-hidden','true');
 const mask=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -10 472 542"><path fill="white" fill-rule="evenodd" d="${source.getAttribute('d')}"/></svg>`;
 backdrop.style.maskImage=`url("data:image/svg+xml,${encodeURIComponent(mask)}")`;backdrop.style.maskSize='100% 100%';backdrop.style.maskRepeat='no-repeat';
 
 globeCard?.classList.add('country-logo-card');globeCard?.prepend(backdrop);
 const globeCaption=globeCard?.querySelector('span.absolute');const oldGlobeCaption=globeCaption?.textContent;if(globeCaption)globeCaption.textContent='Shimmer';
 if(globeCard)disposeGlobe=mountLogoShimmer(backdrop,source.getAttribute('d')!);
 const disposeGold=cards[3]?mountGoldClifford(cards[3]):()=>{};
 const disposeNeon=cards[2]?mountNeonParticles(cards[2]):()=>{};
 const disposeChladni=cards[5]?mountChladniLogo(cards[5],source.getAttribute('d')!):()=>{};
 const description=section?.querySelector('h2 + p');const previous=description?.textContent;if(description)description.textContent='Six distinct identity studies: original SVG treatments, an integrated terminal mark, adjustable shimmer, and an animated Chladni square field.';
 return()=>{disposeGold();disposeNeon();disposeChladni();disposeGlobe?.();backdrop.remove();globeCard?.classList.remove('country-logo-card');if(globeCaption)globeCaption.textContent=oldGlobeCaption??'';controls.removeEventListener('input',paint);artwork.remove();controls.remove();svg.style.display=oldDisplay;card.classList.remove('terminal-logo-card');if(caption)caption.textContent=oldCaption??'';if(description)description.textContent=previous??'';};
}
