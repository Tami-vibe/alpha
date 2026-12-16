/** Static noise inside the original Gold SVG; resolves once to the untouched logo outline. */
export function mountGoldClifford(card:HTMLElement):()=>void {
 const svg=card.querySelector<SVGSVGElement>('svg'),shape=svg?.querySelector<SVGPathElement>('g > path'),defs=svg?.querySelector('defs');
 if(!svg||!shape||!defs)return()=>{};
 const ns='http://www.w3.org/2000/svg';
 const clip=document.createElementNS(ns,'clipPath');clip.id='gold-static-silhouette';const outline=shape.cloneNode(true) as SVGPathElement;outline.removeAttribute('mask');outline.setAttribute('fill','white');outline.setAttribute('clip-rule','evenodd');clip.append(outline);defs.append(clip);
 const texture=document.createElementNS(ns,'foreignObject');texture.setAttribute('x','-10');texture.setAttribute('y','-10');texture.setAttribute('width','472');texture.setAttribute('height','542');texture.setAttribute('clip-path','url(#gold-static-silhouette)');
 const mask=shape.getAttribute('mask');if(mask)texture.setAttribute('mask',mask);
 const host=document.createElement('div');host.style.cssText='width:100%;height:100%';
 const canvas=document.createElement('canvas');canvas.width=472;canvas.height=542;canvas.style.cssText='display:block;width:100%;height:100%';canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Fine static noise resolving to the Alpha logo outline');host.append(canvas);texture.append(host);defs.after(texture);
 const ctx=canvas.getContext('2d');if(!ctx){texture.remove();clip.remove();return()=>{};}
 const boolean=document.createElementNS(ns,'g');boolean.dataset.staticBoolean='';boolean.style.fontFamily='"Geist Mono", monospace';
 svg.querySelectorAll('defs [data-col]').forEach(column=>{const digit=column.cloneNode(true) as SVGGElement;digit.dataset.staticDigit='';digit.querySelector('rect')?.setAttribute('fill-opacity','0');boolean.append(digit);});svg.append(boolean);
 const originalStaticColor=svg.dataset.staticColor;
 const original=new Map(['fill','stroke','stroke-width','stroke-opacity','mask'].map(key=>[key,shape.getAttribute(key)]));
 shape.setAttribute('fill','none');shape.removeAttribute('mask');shape.setAttribute('stroke-width','1.8');shape.setAttribute('stroke-opacity','.08');
 const controls=document.createElement('fieldset');controls.className='identity-effect-controls gold-clifford-controls';controls.innerHTML='<legend>Static / Outline</legend><label>Color <select aria-label="Static effect color"><option value="gold">Gold</option><option value="electric">Electric</option><option value="custom">Custom</option></select></label><label data-custom hidden><input type="color" aria-label="Static custom color" value="#a17dff"></label><button type="button">Replay static</button><span data-phase role="status">Static noise</span>';card.append(controls);
 const select=controls.querySelector('select')!,custom=controls.querySelector('input')!,replay=controls.querySelector('button')!,status=controls.querySelector<HTMLElement>('[data-phase]')!;
 const caption=card.querySelector('span.absolute'),previous=caption?.textContent;if(caption)caption.textContent='Static / Outline';
 card.classList.add('gold-clifford-card');card.dataset.staticPhase='static';
 let seed=731;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return(seed>>>0)/4294967296;};
 const particles=Array.from({length:30000},()=>({x:random()*472,y:random()*542,size:.75+random()*.75,seed:random()}));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let frame=0,last=0,painted=0,elapsed=0,visible=false,disposed=false,frames=0;
 let palette:string[]=[];
 function color(){(controls.querySelector('[data-custom]') as HTMLElement).hidden=select.value!=='custom';const base=select.value==='gold'?'#edca7c':select.value==='electric'?'#35dfff':custom.value;palette=[base,select.value==='electric'?'#4776ff':base,'#f5faff'];shape!.setAttribute('stroke',base);svg!.dataset.staticColor=base;boolean.querySelectorAll('text').forEach(text=>text.setAttribute('fill',base));canvas.dataset.color=base;painted=-Infinity;}
 function finish(){ctx!.clearRect(0,0,472,542);shape!.setAttribute('stroke-opacity','1');boolean.setAttribute('opacity','0');card.dataset.staticPhase='outline';status.textContent='Outline';}
 function draw(time:number){frame=0;if(disposed||!visible||document.hidden)return;
  if(reduced.matches){finish();return;}if(last)elapsed+=time-last;last=time;
  if(elapsed>=6500){finish();return;}
  if(time-painted>=1000/24){painted=time;const p=Math.max(0,Math.min(1,(elapsed-3000)/3500)),fade=p*p*(3-2*p),tick=Math.floor(elapsed/45);
   ctx!.clearRect(0,0,472,542);shape!.setAttribute('stroke-opacity',String(.08+.92*fade));boolean.setAttribute('opacity',String(1-fade));
   for(let i=0;i<particles.length;i++){const point=particles[i];const hash=Math.imul(i+1,374761393)^Math.imul(tick+1,668265263),noise=((hash^(hash>>>13))>>>0)/4294967295;if(noise<.12)continue;ctx!.globalAlpha=(.4+.6*noise)*(1-fade);ctx!.fillStyle=palette[i%3];ctx!.fillRect(point.x,point.y,point.size,point.size);}
   canvas.dataset.staticFrames=String(++frames);canvas.dataset.progress=fade.toFixed(3);
   if(p>0&&card.dataset.staticPhase!=='resolve'){card.dataset.staticPhase='resolve';status.textContent='Resolving to outline';}
  }frame=requestAnimationFrame(draw);
 }
 function wake(){cancelAnimationFrame(frame);frame=0;last=0;if(visible&&!document.hidden&&!disposed&&card.dataset.staticPhase!=='outline')frame=requestAnimationFrame(draw);}
 function restart(){elapsed=0;painted=-Infinity;card.dataset.staticPhase='static';status.textContent='Static noise';shape!.setAttribute('stroke-opacity','.08');boolean.setAttribute('opacity','1');wake();}
 function change(){color();if(card.dataset.staticPhase==='outline')finish();else wake();}
 const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});observer.observe(svg);
 color();controls.addEventListener('input',change);replay.addEventListener('click',restart);reduced.addEventListener('change',wake);document.addEventListener('visibilitychange',wake);
 return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.removeEventListener('input',change);replay.removeEventListener('click',restart);reduced.removeEventListener('change',wake);document.removeEventListener('visibilitychange',wake);controls.remove();boolean.remove();if(originalStaticColor===undefined)delete svg.dataset.staticColor;else svg.dataset.staticColor=originalStaticColor;texture.remove();clip.remove();for(const[key,value]of original){if(value===null)shape.removeAttribute(key);else shape.setAttribute(key,value);}if(caption)caption.textContent=previous??'';card.classList.remove('gold-clifford-card');delete card.dataset.staticPhase;};
}
