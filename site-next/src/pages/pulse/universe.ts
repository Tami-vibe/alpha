// The public sequence is an illustration. Each strand keeps its own particles
// as the field gathers into markets, changes around a new idea and becomes a globe.
import { BufferAttribute, BufferGeometry, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three';
import { land } from '../../effects/cinematic-globe';

const vertexShader = `
  attribute vec4 scatter;
  uniform float progress, clock, scale;
  uniform vec3 impact;
  varying vec4 ink;
  varying float star;
  const float tau = 6.2831853;
  mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
  vec2 axis(float a) { return vec2(cos(a),sin(a)); }
  void main() {
    float v=position.y, kind=position.z;
    float attraction = smoothstep(.01,.23,progress);
    float links = smoothstep(.23,.40,progress);
    float birth = smoothstep(.47,.59,progress);
    float adoption = smoothstep(.59,.81,progress);
    float world = smoothstep(.79,1.,progress);
    float focus = .53 + floor(v*3.)*tau/3. + .11*clock;
    vec3 hub = vec3(axis(focus)*.46,.16*cos(focus));
    vec3 seed = vec3(.57,.58,.08);
    seed.xy *= 1.-.96*adoption;
    float light = 0., size, opacity;
    vec3 p;
    star = 0.;
    if(kind<=2.) {
      float winding = sin(clock*.45+v*4.);
      float a = position.x*tau + 1.6*progress + (.19+.14*v)*clock;
      float weave = 3.*a + v*8. + .32*sin(clock*.65);
      float radius = .075+v*.70+.12*sin(weave+v*5.)+.045*cos(2.*a+v*14.-clock*.3);
      // Tilt the ribbon through three dimensions. Adjacent strands share the
      // same bend while the spray at its edges separates the individual points.
      float dust = kind>1. ? 0. : .0007 + .104*pow(scatter.w,8.) + .05*v*v*v*pow(scatter.w,5.);
      p = vec3(axis(a)*radius, .22*sin(2.*a+v*8.+winding) + .10*cos(weave));
      p += scatter.xyz*dust;
      p.yz = turn(.68 + .21*winding + v*.17) * p.yz;
      p.xy = turn(.65 + .21*radius) * p.xy;
      // Compress matter around three growing centres. Release some strands
      // through the gaps as the connections become established.
      if(attraction>0.) {
        float ringRadius = .04+.30*fract(v*3.)+.05*cos(weave+v*11.);
        vec3 orbit = vec3(axis(a+v*8.)*ringRadius,p.z*.41)+scatter.xyz*dust;
        orbit.yz = turn(.68-.43*sin(focus+v)) * orbit.yz;
        orbit.xy = turn(focus+v) * orbit.xy;
        float gather = .91-.15*cos(13.*v) - .70*links*smoothstep(-.35,.45,sin(a+focus));
        p = mix(p, hub+orbit, attraction*gather);
      }
      if(birth>0.) {
        float rise = smoothstep(.56+.12*v,.77+.04*v,progress);
        vec3 wave = vec3(axis(a+v*4.)*(.16+.51*v),.26*sin(weave));
        wave.xz = turn(.45*sin(weave)) * wave.xz;
        wave.yz = turn(.58 + .46*cos(2.*a+clock*.4))*wave.yz;
        wave.xy = turn(-.68)*wave.xy;
        p = mix(p,seed+wave*(.3+.7*adoption)+scatter.xyz*dust,rise);
        p = mix(p,seed,birth*(1.-adoption)*.69*exp(-4.*distance(p.xy,seed.xy)));
      }
      if(world > 0.) {
        float lat = 2.*v-1.;
        vec2 ring = axis(a)*sqrt(max(0.,1.-lat*lat));
        vec3 globe = vec3(ring.x,lat,ring.y)*.785;
        globe.xy = turn(-.31)*globe.xy;
        p = mix(p,globe+scatter.xyz*.003,world);
      }
      size = 2.75 + .82*scatter.y + .87*pow(scatter.w,10.) + 1.2*world;
      opacity = .98 - scatter.w*.46 + p.z*.27;
      if(kind>0.) {
        light=1.;
        size=1.9+2.2*scatter.w;
        opacity=.45+.42*sin(15.*a+clock*2.);
      }
      if(kind>1.) {
        float tail = fract(position.x-clock*.17-v*3.);
        opacity=smoothstep(.66,1.,tail);
        size=3.0 + 11.*smoothstep(.996,1.,tail);
      }
    } else if(kind==3.) {
      light=1.;
      p = seed;
      star = .51+.49*sin(3.*clock);
      size = 126.;
      opacity = birth*(1.-world);
    } else if(kind==4. || kind==5.) {
      light=1.;
      float t = position.x;
      float next = focus+tau/3.;
      vec3 peer = vec3(axis(next)*.46,.16*cos(next));
      if(kind>4.) {
        peer=seed;
        opacity = birth*(1.-adoption);
      } else opacity = links*(1.-adoption);
      p=mix(hub,peer,t) + vec3(axis(focus+1.)*.17,.4)*sin(t*3.14159);
      float signal = fract(.78*clock+v);
      size=2.7+8.*(1.-smoothstep(.0,.022,abs(signal-t)));
      opacity*=.34+.66*(1.-smoothstep(.0,.23,abs(signal-t)));
    } else {
      light=1.;
      // Reuse the globe's land, tilt and meridian. Hide the far hemisphere.
      vec3 land = scatter.xyz;
      land.xz=turn(.79+.22*sin(clock*.34)*(1.-smoothstep(.92,1.,progress)))*land.xz;
      land.yz=turn(.38)*land.yz;
      p=land*.785;
      opacity=smoothstep(.02,.3,land.z)*smoothstep(.3,1.,world);
      size=3.6;
    }
    opacity*=1.-smoothstep(.84,.96,length(p));
    vec4 eye = modelViewMatrix*vec4(p,1.);
    vec4 clip = projectionMatrix*eye;
    // Flatten perspective into the globe's orthographic, 44% radius projection.
    vec2 frame=vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
    vec2 projected=p.xy*(frame/max(frame.x,frame.y))*(.88/.785);
    clip.xy=mix(clip.xy,projected*clip.w,world);
    vec2 offset = clip.xy/clip.w - impact.xy;
    float ripple = (1.-smoothstep(.0,.85,impact.z)) *
        (1.-smoothstep(.0,.15,abs(length(offset)-impact.z*1.4)));
    clip.xy += offset/max(.001,length(offset))*.057*ripple*clip.w;
    gl_Position = clip;
    ink = vec4(mix(vec3(.025,.021,.032),vec3(1.,.98,.95),light),min(1.,opacity*(1.+ripple)));
    gl_PointSize = max(1.,scale*size*(1.+ripple)*4./-eye.z);
  }`;

const fragmentShader = `
  varying vec4 ink;
  varying float star;
  void main() {
    float r=distance(gl_PointCoord,vec2(.5));
    float alpha=1.-smoothstep(.25,.5,r);
    if(star>0.) {
      float core = 1.-smoothstep(.068,.08,r);
      float halo = .82*exp(-r*10.);
      float wave = .75*(1.-smoothstep(.0,.013,abs(r-.27-.080*star)));
      alpha=min(1.,core+halo+wave);
    }
    gl_FragColor=vec4(ink.rgb,ink.a*alpha);
  }`;

function makeStrands(compact:boolean) {
  const rows=compact?90:120, samples=compact?340:480;
  const count=rows*samples;
  const stars=420, trails=6, hubs=3;
  const points = new Float32Array((count+stars+1+(trails+2*hubs)*samples)*3+land.length);
  const scatter = new Float32Array(points.length/3*4);
  let seed=915, n=0;
  const random=()=> (seed = seed*16807 % 2147483647) / 2147483647;
  const add=(u:number,v:number,kind:number)=>{
    points[3*n]=u; points[3*n+1]=v; points[3*n+2]=kind;
    scatter[4*n]=random()*2-1; scatter[4*n+1]=random()*2-1;
    scatter[4*n+2]=random()*2-1; scatter[4*n+3]=random(); n++;
  };
  // One point batch, ordered so signals stay visible against the ink.
  const strands=(lines:number, kind:number)=>{
    for(let i=0;i<lines*samples;i++) {
      const jitter=kind===0 ? random() : 0;
      add((i%samples+jitter)/samples,(Math.floor(i/samples)+.5)/lines,kind);
    }
  };
  strands(rows,0);
  for(let i=0;i<stars;i++) add(random(),random(),1);
  strands(trails,2);
  add(0,.5,3); // The white seed.
  strands(hubs,4); // Established links.
  strands(hubs,5); // Discovery and adoption.
  for(let i=0;i<land.length;i+=3) {
    points[3*n+2]=6;
    scatter[4*n]=land[i]; scatter[4*n+1]=land[i+1]; scatter[4*n+2]=land[i+2]; n++;
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(points,3));
  geometry.setAttribute('scatter',new BufferAttribute(scatter,4));
  return geometry;
}

export function mountUniverse(canvas:HTMLCanvasElement) {
  const context=canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
  if(!context) return null;
  const renderer=new WebGLRenderer({canvas,context,alpha:true});
  const scene=new Scene(), camera=new PerspectiveCamera(28,1,.1,10);
  camera.position.z=4;
  const impact=new Vector3(0,0,1);
  const uniforms={clock:{value:0},progress:{value:0},scale:{value:1},impact:{value:impact}};
  const compact=canvas.clientWidth<460;
  const geometry=makeStrands(compact);
  const material=new ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false});
  const field=new Points(geometry,material);
  field.frustumCulled=false;
  scene.add(field);
  const events=new AbortController();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const total=geometry.attributes.position.count;
  let frame=0, previous=0, playing=true, visible=false, x=0, y=0;
  function animate() { return playing&&!reduced.matches; }
  function queue(){
    if(!frame && visible && !events.signal.aborted && !document.hidden && !renderer.getContext().isContextLost())
      frame=requestAnimationFrame(draw);
  }
  function draw(time:number){
    frame=0;
    if(!visible||document.hidden||renderer.getContext().isContextLost())return;
    if(animate()){
      const dt=previous?Math.min(.06,(time-previous)/1000):0;
      previous=time;
      uniforms.clock.value+=dt;
      impact.z=Math.min(1,impact.z+dt);
      const blend=1-Math.exp(-dt*5.);
      field.rotation.x+=(y*.15-field.rotation.x)*blend;
      field.rotation.y+=(x*.19-field.rotation.y)*blend;
      queue();
    } else previous=0;
    geometry.setDrawRange(0,uniforms.progress.value>.8 ? total : total-land.length/3);
    renderer.render(scene,camera);
    if(!canvas.dataset.ready)canvas.dataset.ready='true';
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    const dpr=Math.min(devicePixelRatio,2,1440/Math.max(w,h));
    renderer.setPixelRatio(dpr);
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.fov=360/Math.PI*Math.atan(Math.max(1,1/camera.aspect)*1.02/4);
    camera.updateProjectionMatrix();
    uniforms.scale.value=dpr*Math.min(w,h)/650*(compact?1.35:1);
    queue();
  }
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;previous=0;queue();});
  const sizing=new ResizeObserver(resize);
  viewport.observe(canvas); sizing.observe(canvas);
  window.addEventListener('pointermove',e=>{
    if(!visible||!animate()||e.pointerType==='touch')return;
    x=e.clientX/innerWidth*2-1; y=e.clientY/innerHeight*2-1;
  },events);
  window.addEventListener('alpha:impulse',e=>{
    if(!visible||!animate())return;
    const {x,y}=(e as CustomEvent<{x:number;y:number}>).detail;
    const box=canvas.getBoundingClientRect();
    impact.set((x-box.left)*2/box.width-1,1-(y-box.top)*2/box.height,0);
  },events);
  document.addEventListener('visibilitychange',queue,events);
  reduced.addEventListener('change',()=>{
    if(reduced.matches) { impact.z=1; field.rotation.set(0,0,0); }
    queue();
  },events);
  canvas.addEventListener('webglcontextlost',()=>delete canvas.dataset.ready,events);
  canvas.addEventListener('webglcontextrestored',resize,events);
  resize();
  return {
    setProgress(fraction:number){
      const value=Math.min(1,Math.max(0,fraction));
      if(uniforms.progress.value!==value) {uniforms.progress.value=value;queue();}
    },
    setPlaying(value:boolean){playing=value;previous=0;queue();},
    dispose(){
      events.abort();cancelAnimationFrame(frame);viewport.disconnect();sizing.disconnect();
      geometry.dispose();material.dispose();renderer.dispose();delete canvas.dataset.ready;
    }
  };
}
