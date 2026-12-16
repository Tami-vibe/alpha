/** Chladni standing-wave field sampled only inside the existing Alpha outline. */
export function mountChladniLogo(card:HTMLElement,outline:string):()=>void {
 const svg=card.querySelector<SVGSVGElement>('svg');if(!svg)return()=>{};
 const host=document.createElement('div');host.className='identity-math-field';host.setAttribute('role','img');host.setAttribute('aria-label','Animated Chladni squares filling the Alpha crown and heart');
 const canvas=document.createElement('canvas');canvas.width=944;canvas.height=1084;host.append(canvas);card.prepend(host);
 const context=canvas.getContext('2d');if(!context)return()=>host.remove();
 const path=new Path2D(outline),cells:{x:number;y:number;u:number;v:number}[]=[];
 for(let y=0;y<522;y+=8)for(let x=0;x<452;x+=8)if(context.isPointInPath(path,x,y,'evenodd'))cells.push({x:x+10,y:y+10,u:x/226-1,v:y/261-1});
 context.scale(2,2);
 const controls=document.createElement('fieldset');controls.className='identity-effect-controls';controls.innerHTML='<legend>Chladni Field</legend><p class="chladni-equation">cos(nπx)cos(mπy) − cos(mπx)cos(nπy)</p><label>Mode n <input aria-label="Chladni mode" type="range" min="2" max="12" value="8"><output>8</output></label><label>Speed <input aria-label="Chladni speed" type="range" min="50" max="300" step="25" value="100"><output data-speed>1×</output></label><label>Square size <input aria-label="Chladni square size" type="range" min="80" max="115" value="100"><output data-size>100%</output></label><label><input aria-label="Animate Chladni field" type="checkbox" checked> Animate</label>';card.append(controls);
 const mode=controls.querySelector<HTMLInputElement>('input[type=range]')!,animate=controls.querySelector<HTMLInputElement>('input[type=checkbox]')!,output=controls.querySelector('output')!;
 const speed=controls.querySelector<HTMLInputElement>('[aria-label="Chladni speed"]')!,squareSize=controls.querySelector<HTMLInputElement>('[aria-label="Chladni square size"]')!;
 const caption=card.querySelector('span.absolute'),oldCaption=caption?.textContent;if(caption)caption.textContent='Chladni Field';const visibility=svg.style.visibility;svg.style.visibility='hidden';card.classList.add('chladni-logo-card');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let frame=0,last=0,visible=false,disposed=false,frames=0;
 function draw(time:number){frame=0;if(disposed||!visible||document.hidden)return;
  if(time-last>40||!animate.checked||reduced.matches){last=time;output.textContent=mode.value;controls.querySelector('[data-speed]')!.textContent=`${Number(speed.value)/100}×`;controls.querySelector('[data-size]')!.textContent=squareSize.value+'%';const n=Number(mode.value),m=n+1,phase=reduced.matches||!animate.checked?0:Math.sin(time*.00045*Number(speed.value)/100)*.3;
   context!.clearRect(0,0,472,542);context!.save();context!.translate(10,10);context!.clip(path,'evenodd');context!.translate(-10,-10);
   for(const c of cells){const f=Math.cos(n*Math.PI*c.u)*Math.cos(m*Math.PI*c.v)-Math.cos(m*Math.PI*c.u)*Math.cos(n*Math.PI*c.v);const g=Math.cos((n+1)*Math.PI*c.u)*Math.cos((m-1)*Math.PI*c.v)-Math.cos((m-1)*Math.PI*c.u)*Math.cos((n+1)*Math.PI*c.v);const value=Math.abs(f+phase*g),near=Math.exp(-value*3);
    context!.globalAlpha=.25+.75*near;context!.fillStyle=value<.12?'#f5f7fa':value<.4?'#35e0e8':value<.9?'#9b5cff':'#4776ff';const size=Math.min(7.4,(4.3+near*2)*Number(squareSize.value)/100);context!.fillRect(c.x-size/2,c.y-size/2,size,size);
   }context!.restore();canvas.dataset.squareSize=squareSize.value;canvas.dataset.speed=speed.value;canvas.dataset.chladniFrames=String(++frames);
  }if(animate.checked&&!reduced.matches)frame=requestAnimationFrame(draw);
 }
 function wake(){cancelAnimationFrame(frame);frame=0;last=0;if(visible&&!document.hidden)draw(performance.now());}
 const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});observer.observe(host);controls.addEventListener('input',wake);reduced.addEventListener('change',wake);document.addEventListener('visibilitychange',wake);
 return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.removeEventListener('input',wake);reduced.removeEventListener('change',wake);document.removeEventListener('visibilitychange',wake);controls.remove();host.remove();svg.style.visibility=visibility;card.classList.remove('chladni-logo-card');if(caption)caption.textContent=oldCaption??'';};
}
