import { randomSource, sampleShape } from '../../experiments/particle-morph/samplers';
/** Compact adaptation of the Colophon particle study: same sampler, palette and repulsion. */
export function mountNeonParticles(card:HTMLElement):()=>void {
 const svg=card.querySelector<SVGSVGElement>('svg');if(!svg)return()=>{};
 const host=document.createElement('div');host.className='identity-neon-particles';host.setAttribute('role','img');host.title='Move your pointer across the logo to move the particles';host.setAttribute('aria-label','Alpha logo in red, blue and white particles, responding to pointer movement');
 const canvas=document.createElement('canvas');canvas.width=944;canvas.height=1084;host.append(canvas);card.prepend(host);
 const context=canvas.getContext('2d');if(!context)return()=>host.remove();context.scale(2,2);
 const visibility=svg.style.visibility;svg.style.visibility='hidden';card.classList.add('neon-particle-card');
 const caption=card.querySelector('span.absolute'),oldCaption=caption?.textContent;if(caption)caption.textContent='Particle Field';
 const controls=document.createElement('fieldset');controls.className='identity-effect-controls';controls.innerHTML='<legend>Particle Field</legend><label>Particle size <input type="range" aria-label="Particle Field size" min="75" max="200" step="5" value="100"><output>100%</output></label>';card.append(controls);
 const sizeInput=controls.querySelector<HTMLInputElement>('input')!,sizeOutput=controls.querySelector('output')!;
 const resizeParticles=()=>{sizeOutput.textContent=sizeInput.value+'%';wake();};controls.addEventListener('input',resizeParticles);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),random=randomSource();
 const pointer={x:-1000,y:-1000,target:0,amount:0};
 let particles:{hx:number;hy:number;x:number;y:number;seed:number;size:number;color:string}[]=[],frame=0,last=0,visible=false,disposed=false,frames=0;
 // Reuse the actual crown/heart target sampler from the Colophon Particle Morph study.
 void sampleShape({kind:'brand'},4200).then(points=>{if(disposed)return;particles=Array.from({length:points.length/3},(_,i)=>{const x=236+points[i*3]*522/4.2,y=271-points[i*3+1]*522/4.2;return {hx:x,hy:y,x,y,seed:random()*Math.PI*2,size:1.35+random()*1.2,color:['#ef3b36','#3157ff','#ffffff'][i%3]};});canvas.dataset.particleCount=String(particles.length);wake();});
 function draw(time:number){frame=0;if(disposed||!visible||document.hidden)return;
  const dt=Math.min((time-last)/1000||1/60,.05);last=time;
  pointer.amount+=(pointer.target-pointer.amount)*(1-Math.exp(-dt*10));
  context!.clearRect(0,0,472,542);let displacement=0;
  for(const p of particles){const dx=p.hx-pointer.x,dy=p.hy-pointer.y,d=Math.hypot(dx,dy),proximity=reduced.matches?0:Math.max(0,1-d/95),force=proximity*proximity*pointer.amount;
   const tx=p.hx+dx/(d||1)*force*24,ty=p.hy+dy/(d||1)*force*24;
   const ease=1-Math.exp(-dt*12);p.x+=(tx-p.x)*ease;p.y+=(ty-p.y)*ease;displacement+=Math.abs(p.x-p.hx)+Math.abs(p.y-p.hy);
   const drift=reduced.matches?0:Math.sin(time*.0008+p.seed)*.55;
   context!.globalAlpha=reduced.matches?.9:.75+.25*Math.sin(time*.001+p.seed)**2;context!.fillStyle=p.color;const size=p.size*Number(sizeInput.value)/100;context!.fillRect(p.x+drift-size/2,p.y-drift-size/2,size,size);
  }
  canvas.dataset.particleSize=sizeInput.value;canvas.dataset.particleFrames=String(++frames);canvas.dataset.displacement=displacement.toFixed(1);canvas.dataset.pointerActive=String(pointer.target>0);
  if(!reduced.matches)frame=requestAnimationFrame(draw);
 }
 function wake(){if(visible&&!frame&&!document.hidden){last=performance.now();frame=requestAnimationFrame(draw);}}
 function move(event:PointerEvent){if(event.pointerType==='touch'||reduced.matches)return;const bounds=host.getBoundingClientRect();pointer.x=(event.clientX-bounds.left)/bounds.width*472;pointer.y=(event.clientY-bounds.top)/bounds.height*542;pointer.target=1;wake();}
 function leave(){pointer.target=0;wake();}
 const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cancelAnimationFrame(frame);frame=0;wake();});observer.observe(host);
 const preference=()=>{pointer.target=0;cancelAnimationFrame(frame);frame=0;wake();};
 card.addEventListener('pointermove',move);card.addEventListener('pointerleave',leave);document.addEventListener('visibilitychange',preference);reduced.addEventListener('change',preference);
 return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();card.removeEventListener('pointermove',move);card.removeEventListener('pointerleave',leave);document.removeEventListener('visibilitychange',preference);reduced.removeEventListener('change',preference);controls.removeEventListener('input',resizeParticles);controls.remove();if(caption)caption.textContent=oldCaption??'';host.remove();svg.style.visibility=visibility;card.classList.remove('neon-particle-card');};
}
