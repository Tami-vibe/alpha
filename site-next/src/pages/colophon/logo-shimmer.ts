/** Fixed logo dots: only brightness changes, never geography or position. */
export function mountLogoShimmer(host:HTMLElement,outline:string):()=>void {
 const canvas=document.createElement('canvas');canvas.width=944;canvas.height=1084;
 canvas.style.cssText='display:block;width:100%;height:100%';canvas.setAttribute('aria-hidden','true');host.append(canvas);
 const context=canvas.getContext('2d');if(!context)return()=>canvas.remove();
 const path=new Path2D(outline);
 const dots:{x:number;y:number;seed:number;color:string}[]=[];
 for(let y=0;y<522;y+=7)for(let x=0;x<452;x+=7){if(!context.isPointInPath(path,x,y,'evenodd'))continue;
  const seed=((x*37+y*71)%997)/997;
  const mix=Math.min(1,(x/452+y/522)/2);
  const c=mix<.55?[53+(71-53)*mix/.55,224+(118-224)*mix/.55,232+(255-232)*mix/.55]:[71+(155-71)*(mix-.55)/.45,118+(92-118)*(mix-.55)/.45,255];
  dots.push({x:x+10,y:y+10,seed,color:`rgb(${c.map(Math.round).join(',')})`});
 }
 context.scale(2,2);
 const controls=document.createElement('fieldset');controls.className='identity-effect-controls';controls.innerHTML='<legend>Shimmer</legend><label><input type="checkbox" aria-label="Animate shimmer" checked> Animate</label><label>Intensity <input type="range" aria-label="Shimmer intensity" min="0" max="100" value="85"></label><label>Speed <input type="range" aria-label="Shimmer speed" min="25" max="200" value="100"></label>';
 host.parentElement?.append(controls);
 const animate=controls.querySelector<HTMLInputElement>('input[type=checkbox]')!,intensity=controls.querySelector<HTMLInputElement>('[aria-label="Shimmer intensity"]')!,speed=controls.querySelector<HTMLInputElement>('[aria-label="Shimmer speed"]')!;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');let frame=0,visible=false,disposed=false,last=0,frames=0;
 function draw(time:number){frame=0;if(disposed||!visible||document.hidden)return;
  if(time-last>32||reduced.matches){last=time;const shimmerTime=time*Number(speed.value)/100;const strength=Number(intensity.value)/100;context!.clearRect(0,0,472,542);
   for(const p of dots){
    const twinkle=reduced.matches||!animate.checked?0:strength*Math.pow(Math.max(0,Math.sin(shimmerTime*.002*(.65+p.seed)+p.seed*91)),18);
    context!.globalAlpha=reduced.matches||!animate.checked?.8:.65+strength*.25*Math.sin(shimmerTime*.001*(.5+p.seed*1.3)+p.seed*43);
    context!.fillStyle=p.color;context!.beginPath();context!.arc(p.x,p.y,2.25,0,Math.PI*2);context!.fill();
    if(twinkle>.12){context!.globalAlpha=twinkle*.85;context!.fillStyle='#d4faff';context!.shadowColor=p.color;context!.shadowBlur=7*twinkle;context!.beginPath();context!.arc(p.x,p.y,2.3+twinkle,0,Math.PI*2);context!.fill();context!.shadowBlur=0;}
   }
   canvas.dataset.shimmerFrames=String(++frames);
  }if(!reduced.matches&&animate.checked)frame=requestAnimationFrame(draw);
 }
 function wake(){cancelAnimationFrame(frame);frame=0;last=0;if(visible&&!document.hidden)draw(performance.now());}
 controls.addEventListener('input',wake);
 const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});observer.observe(host);
 reduced.addEventListener('change',wake);document.addEventListener('visibilitychange',wake);
 return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();reduced.removeEventListener('change',wake);document.removeEventListener('visibilitychange',wake);controls.removeEventListener('input',wake);controls.remove();canvas.remove();};
}
