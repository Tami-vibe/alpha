// The public sequence is an illustration. Each strand keeps its own particles
// as the field gathers into markets, changes around a new idea and becomes a globe.
import { BufferAttribute, BufferGeometry, PerspectiveCamera, Points, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three';
import { land } from '../../effects/cinematic-globe';

const vertexShader = `
  attribute float kind;
  uniform float progress, clock, scale;
  uniform vec3 impact;
  varying vec4 ink;
  varying float star;
  const float tau = 6.2831853;
  mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
  vec2 axis(float a) { return vec2(cos(a),sin(a)); }
  void main() {
    float row = position.y;
    float gather = smoothstep(.0,.21,progress);
    float respond = smoothstep(.21,.42,progress);
    float birth = smoothstep(.42,.6,progress);
    float adoption = smoothstep(.6,.82,progress);
    float world = smoothstep(.8,1.,progress);
    float light = 0., size, opacity;
    vec3 p;
    star = 0.;
    if(kind<3.) {
      // Every row travels on a fixed latitude. The market signal starts as a
      // stacked disc, opens along its equator and settles into the map.
      float latitude = (row-.5)*tau*.5;
      float split = respond-adoption;
      float wave = row-.5-.42*sin(clock*.83+progress*tau);
      float crest = exp(-48.*wave*wave);
      float radius = mix(.82,.785,world);
      float height = mix(.23+.52*gather-.32*respond+.28*adoption,.785,world);
      float u = position.x;
      float signal = clock*1.12+progress*tau;
      float a = (u + (kind>0. ? .25+.14*sin(signal) : .022*clock))*tau;
      vec2 ring = axis(a)*cos(latitude);
      float tilt = mix(.77-.52*gather+.28*respond-.40*birth+.30*adoption,.38,world);
      float sweep = (.60-.14*gather-.60*respond+.49*birth+.12*adoption)*(1.-world);
      p = vec3(ring.x*radius,sin(latitude)*height+sign(latitude)*.19*split,ring.y*radius);
      p.yz = turn(tilt)*p.yz;
      p.xy = turn(sweep)*p.xy;
      // Occlude the far side of the ellipsoid to keep the traces distinct.
      vec3 normal = vec3(ring.x/radius,sin(latitude)/height,ring.y/radius);
      normal.yz = turn(tilt)*normal.yz;
      normal.xy = turn(sweep)*normal.xy;
      vec3 eyeDir = vec3(0.,0.,4.) - mat3(modelViewMatrix)*p*(1.-world);
      float facing = dot(normalize(mat3(modelViewMatrix)*normal),normalize(eyeDir));
      float front = smoothstep(-.12,.08,facing);
      size = (2.4+1.15*front+1.4*crest)*(1.-.44*world);
      opacity = mix(.01,.98,front)*(1.-.72*world);
      if(kind>0.) {
        light = 1.;
        float tail = smoothstep(.78,1.,mix(u,1.-u,smoothstep(-.25,.25,-cos(signal))));
        size=2.75+2.*tail;
        opacity=(.54+.46*tail)*smoothstep(-.05,.15,p.z)*(1.-world);
        if(kind>1.) {
          opacity = 1.-world;
          size = 114.;
          star = (.52+.48*sin(3.*clock))*(.28+.72*(birth-adoption));
        }
      }
    } else {
      light=1.;
      // Reuse the globe's land, tilt and meridian. Hide the far hemisphere.
      vec3 land = position;
      land.xz=turn(.79)*land.xz;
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
  const rows=compact?34:62, samples=compact?232:440;
  // One draw call, ordered from dark strands to white signal to continents.
  const points = new Float32Array(((rows+1)*samples+1)*3+land.length);
  const kind = new Uint8Array(points.length/3);
  let n=0;
  const add=(u:number,v:number,type:number)=>{
    kind[n]=type; points[3*n]=u; points[3*n+1]=v; n++;
  };
  // Stagger the angular samples and space every row evenly in latitude.
  for(let i=0;i<rows;i++) {
    for(let j=0;j<samples;j++) add((j+(i%2)*.5)/samples,(i+.5)/rows,0);
  }
  for(let j=0;j<samples;j++) add(j/samples,.5,1);
  add(0,.5,2);
  kind.fill(3,n);
  points.set(land,3*n);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(points,3));
  geometry.setAttribute('kind',new BufferAttribute(kind,1));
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
