/** Isolated Colophon CTA; receives the Three/GSAP instances already in the app. */
export function mountColophonSignal(section: HTMLElement, T: any, gsap: any): () => void {
  const style = document.createElement('style');
  style.textContent = `
  .colophon-signal{position:relative;isolation:isolate;overflow:hidden;background:#1933ff;color:#fff;height:max(900px,100svh);width:100%;padding:0;text-align:center}
  .colophon-signal canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0}
  .colophon-signal>div{position:absolute;z-index:1;top:32.5%;left:0;width:100%}
  .colophon-signal p{display:flex;align-items:center;justify-content:space-between;width:60%;margin:0 auto 3.1vw;font:400 clamp(12px,1.55vw,26px)/1.3 Arial,sans-serif;letter-spacing:-.035em}
  .colophon-signal p:before,.colophon-signal p:after{content:'+';font-size:clamp(24px,2.7vw,45px);font-weight:300;line-height:1}
  .colophon-signal h2{margin:0;font:400 clamp(64px,10.5vw,190px)/.98 Arial,sans-serif;letter-spacing:-.025em}
  .colophon-signal a{color:inherit;text-decoration:none;display:inline-block}
  .colophon-signal .signal-line{display:table;position:relative;margin-inline:auto}
  .colophon-signal .signal-line:after{content:'';position:absolute;left:0;right:0;bottom:.02em;height:.018em;background:currentColor;transform:scaleX(0);transform-origin:left;transition:transform .6s cubic-bezier(.2,.7,.2,1)}
  .colophon-signal a:hover .signal-line:after,.colophon-signal a:focus-visible .signal-line:after{transform:scaleX(1)}
  .colophon-signal .signal-continue{position:absolute;z-index:2;bottom:7%;left:50%;transform:translateX(-50%);display:flex;align-items:center;justify-content:space-between;gap:2.2rem;border:0;border-radius:999px;padding:1.7rem 2.8rem;background:#fff;color:#111;font:400 clamp(12px,1.25vw,21px)/1 Arial,sans-serif;white-space:nowrap;cursor:pointer}
  .colophon-signal .signal-continue span[aria-hidden]{font-size:1.7em;line-height:1}
  .colophon-signal .signal-continue:focus-visible{outline:3px solid #fff;outline-offset:6px}
  @media(max-width:600px){.colophon-signal{height:max(760px,100svh)}.colophon-signal>div{top:33%}.colophon-signal p{width:90%;font-size:10px;margin-bottom:30px;letter-spacing:-.02em}.colophon-signal h2{font-size:15vw}.colophon-signal .signal-continue{padding:1.3rem 1.7rem;gap:1.5rem}}
  @media(prefers-reduced-motion:reduce){.colophon-signal .signal-line:after{transition:none}}`;
  section.append(style);
  const renderer = new T.Renderer({alpha:true,antialias:false,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  section.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden','true');
  const scene = new T.Scene(), camera = new T.Camera(-1,1,1,-1,.1,10);
  camera.position.z=2;
  const count=matchMedia('(max-width:600px)').matches?520:1900;
  const positions=new Float32Array(count*3), homes=new Float32Array(count*2), sizes=new Float32Array(count), kinds=new Float32Array(count), angles=new Float32Array(count), velocities=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    // Random packing avoids both a grid and large accidental holes.
    let x=0,y=0,best=-1;
    for(let attempt=0;attempt<8;attempt++){
      const cx=Math.random(),cy=Math.random();let distance=1;
      for(let j=0;j<i;j++)distance=Math.min(distance,(cx-homes[j*2])**2+((cy-homes[j*2+1])*.45)**2);
      if(distance>best){best=distance;x=cx;y=cy;}
    }
    homes[i*2]=x;homes[i*2+1]=y;sizes[i]=16+Math.random()*6;kinds[i]=i%4;angles[i]=Math.random()*Math.PI*2;
  }
  const geometry=new T.Geometry();
  geometry.setAttribute('position',new T.Attribute(positions,3));
  geometry.setAttribute('size',new T.Attribute(sizes,1));
  geometry.setAttribute('kind',new T.Attribute(kinds,1));
  geometry.setAttribute('angle',new T.Attribute(angles,1));
  const material=new T.Material({transparent:true,depthTest:false,uniforms:{ratio:{value:Math.min(devicePixelRatio,1.5)},scale:{value:1}},vertexShader:`attribute float size;attribute float kind;attribute float angle;varying float vKind;varying float vAngle;uniform float ratio;uniform float scale;void main(){vKind=kind;vAngle=angle;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=size*ratio*scale;}`,fragmentShader:`precision mediump float;varying float vKind;varying float vAngle;void main(){vec2 q=gl_PointCoord-.5;float c=cos(vAngle),s=sin(vAngle);vec2 p=mat2(c,-s,s,c)*q;if(vKind<.5){if(length(p)>.30)discard;}else if(vKind<1.5){if(max(abs(p.x),abs(p.y))>.29)discard;}else if(vKind<2.5){if(p.y<-.32||p.y>.32-abs(p.x)*1.73)discard;}else{if(max(abs(p.x),abs(p.y))>.39||(abs(p.x)>.065&&abs(p.y)>.065))discard;}gl_FragColor=vec4(1.);}`});
  scene.add(new T.Points(geometry,material));
  let width=1,height=1,frame=0,visible=false,last=0,active=false;
  const pointer={x:-10000,y:-10000,previousX:-10000,previousY:-10000,vx:0,vy:0,time:0};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const homeY=(i:number)=>{
    const x=homes[i*2], boundary=.555+.008*Math.sin(x*16)+.005*Math.sin(x*39);
    return (boundary+homes[i*2+1]*(1.005-boundary))*height;
  };
  function draw(time=0){
    frame=0;const dt=Math.min((time-last)/1000||1/60,.04);last=time;let unsettled=false;
    // Sweep the last rendered pointer segment so quick passes do not skip particles.
    const travelX=pointer.x-pointer.previousX,travelY=pointer.y-pointer.previousY;
    const travelLength=travelX*travelX+travelY*travelY;
    const speed=Math.hypot(pointer.vx,pointer.vy),energy=Math.min(speed/1200,1.5);
    const damping=Math.exp(-dt*12);
    for(let i=0;i<count;i++){
      const hx=homes[i*2]*width,hy=homeY(i);
      const x=positions[i*3],y=positions[i*3+1];
      const along=travelLength>0?Math.max(0,Math.min(1,((x-pointer.previousX)*travelX+(y-pointer.previousY)*travelY)/travelLength)):1;
      const dx=x-(pointer.previousX+travelX*along),dy=y-(pointer.previousY+travelY*along),d=Math.hypot(dx,dy);
      const proximity=active&&!reduced.matches?Math.max(0,1-d/150):0;
      const force=proximity*proximity, nx=dx/(d||1),ny=dy/(d||1);
      // A quiet radial displacement, plus a velocity-driven wake and tangential swirl.
      const tx=hx+nx*force*(18+energy*35),ty=hy+ny*force*(18+energy*35);
      const swirl=energy*950*Math.sin(angles[i]+time*.002);
      const ax=(tx-x)*100+force*(pointer.vx*3-ny*swirl);
      const ay=(ty-y)*100+force*(pointer.vy*3+nx*swirl);
      velocities[i*2]=(velocities[i*2]+ax*dt)*damping;
      velocities[i*2+1]=(velocities[i*2+1]+ay*dt)*damping;
      positions[i*3]+=velocities[i*2]*dt;positions[i*3+1]+=velocities[i*2+1]*dt;
      if(Math.abs(tx-positions[i*3])+Math.abs(ty-positions[i*3+1])+Math.abs(velocities[i*2])+Math.abs(velocities[i*2+1])>.015)unsettled=true;
    }
    pointer.previousX=pointer.x;pointer.previousY=pointer.y;
    const decay=Math.exp(-dt*8);pointer.vx*=decay;pointer.vy*=decay;
    geometry.attributes.position.needsUpdate=true;renderer.render(scene,camera);
    if(visible&&(unsettled||speed>1)&&!reduced.matches)frame=requestAnimationFrame(draw);
  }
  function wake(){if(visible&&!frame){last=performance.now();frame=requestAnimationFrame(draw);}}
  const resize=new ResizeObserver(()=>{width=section.clientWidth;height=section.clientHeight;renderer.setSize(width,height);material.uniforms.scale.value=Math.max(.65,Math.min(width/1660,1.2));camera.left=0;camera.right=width;camera.top=0;camera.bottom=height;camera.updateProjectionMatrix();for(let i=0;i<count;i++){positions[i*3]=homes[i*2]*width;positions[i*3+1]=homeY(i);velocities[i*2]=velocities[i*2+1]=0;}wake();});resize.observe(section);
  const move=(e:PointerEvent)=>{
    if(e.pointerType==='touch'||reduced.matches)return;
    const r=section.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,now=performance.now();
    const elapsed=(now-pointer.time)/1000;
    if(active&&elapsed>0&&elapsed<.12){
      const vx=(x-pointer.x)/Math.max(elapsed,.004),vy=(y-pointer.y)/Math.max(elapsed,.004);
      const limit=Math.min(1,2400/(Math.hypot(vx,vy)||1));
      const blend=1-Math.exp(-elapsed*35);
      pointer.vx+=(vx*limit-pointer.vx)*blend;pointer.vy+=(vy*limit-pointer.vy)*blend;
    }else{
      pointer.vx=pointer.vy=0;pointer.previousX=x;pointer.previousY=y;
    }
    pointer.x=x;pointer.y=y;pointer.time=now;active=true;wake();
  };
  const leave=()=>{active=false;pointer.vx=pointer.vy=0;wake();};
  section.addEventListener('pointermove',move);section.addEventListener('pointerleave',leave);
  const control=section.querySelector<HTMLButtonElement>('.signal-continue');
  const continueScroll=()=>section.nextElementSibling?.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
  control?.addEventListener('click',continueScroll);
  let entrance:any;
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible){wake();if(!entrance&&!reduced.matches)entrance=gsap.fromTo(section.querySelectorAll('p,.signal-line'),{y:45,opacity:0},{y:0,opacity:1,duration:1,stagger:.12,ease:'power3.out'});}else{cancelAnimationFrame(frame);frame=0;}},{threshold:.12});observer.observe(section);
  const preference=()=>{active=false;pointer.vx=pointer.vy=0;entrance?.progress(1);wake();};reduced.addEventListener('change',preference);
  return()=>{control?.removeEventListener('click',continueScroll);cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();entrance?.kill();section.removeEventListener('pointermove',move);section.removeEventListener('pointerleave',leave);reduced.removeEventListener('change',preference);geometry.dispose();material.dispose();renderer.dispose();renderer.domElement.remove();style.remove();};
}
