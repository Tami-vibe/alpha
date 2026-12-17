// Sample the existing torus as a surface of small points. The three layers share
// geometry and shader code. Selection changes the emphasis and traveling pulse.
const vertexShader = `
  uniform float clock, scale, band, progress;
  varying vec4 ink;
  void main() {
    float angle = uv.x * 6.283185;
    float focus = 1.0 - smoothstep(0.0,1.0,abs(band-progress));
    float wave = sin(3.0*angle + clock*0.95 + band);
    float twist = cos(5.0*angle + uv.y*12.56637 + clock);
    vec3 p = position + normal * (0.022*twist + 0.04*wave + 0.046*focus);
    p.z += 0.085 * wave;
    vec4 eye = modelViewMatrix * vec4(p,1.0);
    vec3 n = normalize(normalMatrix * normal);
    float rim = pow(1.0 - abs(dot(n, normalize(-eye.xyz))), 2.0);
    float signal = cos(angle*2.0 + clock*2.0 - progress*4.0 - band);
    float shine = smoothstep(0.87,1.0,signal);
    float light = 0.39 + 0.4*max(dot(n,vec3(0.2,0.8,0.56)),0.0) + 0.35*rim;
    vec3 tone = band < 0.5 ? vec3(1.0,0.125,0.08) :
      band < 1.5 ? vec3(0.12,0.32,1.0) : vec3(0.73,0.82,1.0);
    float core = 0.75 * smoothstep(0.989,1.0,signal);
    vec3 color = mix(tone,vec3(1.0),core * (0.26+0.74*focus) + 0.14*rim);
    ink = vec4(color,light*(0.59 + 0.34*focus) + 0.22*shine);
    gl_PointSize = max(1.0, scale*(1.12 + focus*0.37 + shine*0.47)*7.0/-eye.z);
    gl_Position = projectionMatrix * eye;
  }`;

// Each filament meets the rings at their major radius. The pulse is driven by
// the same continuous coordinate as the camera, so it retraces on reverse scroll.
const transferShader = `
  uniform float clock, scale, spacing, progress;
  varying vec4 ink;
  void main() {
    float level = uv.x*2.0;
    // Give the first row of the mesh to the point of focus. Its position
    // stays in model space as the camera moves between the layers.
    if (uv.y < 0.001) {
      vec4 centre = modelViewMatrix * vec4(0.0, (1.0-level)*spacing, 0.0, 1.0);
      float head = abs(level-progress);
      float halo = 1.0-smoothstep(0.0,0.11,head);
      float core = 1.0-smoothstep(0.0,0.02,head);
      vec3 beam = mix(vec3(1.0,0.16,0.05),vec3(0.09,0.34,1.0),smoothstep(0.0,1.0,level));
      beam = mix(beam,vec3(0.6,0.77,1.0),smoothstep(1.0,2.0,level));
      ink = vec4(mix(beam,vec3(1.0),core), 0.66+0.32*halo);
      if (floor(progress*122.5+0.5) == floor(level*122.5+0.5)) {
        gl_PointSize = max(20.0,scale*35.0);
        ink = vec4(beam,0.32);
      } else {
        gl_PointSize = max(1.3,scale*(1.35+halo*0.9+core*4.0)*7.0/-centre.z);
      }
      gl_Position = projectionMatrix*centre;
      return;
    }
    float strand = uv.y*5.0;
    float offset = fract(strand)-0.5;
    float arc = sin(level*3.141593);
    float radius = 1.65 - arc*arc*(1.29 + offset*0.32);
    float angle = floor(strand)*1.256637 + level*2.55 + offset*0.21 - clock*0.28;
    vec3 p = vec3(radius*cos(angle), (1.0-level)*spacing, radius*sin(angle));
    vec4 eye = modelViewMatrix * vec4(p,1.0);
    float flash = 1.0-smoothstep(0.0,0.36,abs(level-progress));
    float trail = fract(0.9*level - 0.5*clock - 0.1*floor(strand) + 0.12*offset);
    float energy = smoothstep(0.64,1.0,trail);
    vec3 color = mix(vec3(1.0,0.15,0.085),vec3(0.08,0.35,1.0),smoothstep(0.0,1.0,level));
    color = mix(color,vec3(0.7,0.85,1.0),smoothstep(1.0,2.0,level));
    float brightness = (0.46+energy*0.48+flash*0.65)*(1.0-abs(offset)*1.4);
    ink = vec4(mix(color,vec3(1.0),flash*0.61),brightness);
    gl_PointSize = max(1.0,scale*(1.8+energy*1.12+flash*1.35)*7.0/-eye.z);
    gl_Position = projectionMatrix * eye;
  }`;
const fragmentShader = `
  varying vec4 ink;
  void main() {
    float r = distance(gl_PointCoord, vec2(0.5));
    #ifdef FILAMENT
      gl_FragColor = vec4(ink.rgb, ink.a * (1.0 - smoothstep(0.0, 0.5, r)));
    #else
      gl_FragColor = vec4(ink.rgb, ink.a * (1.0 - smoothstep(0.3, 0.5, r)));
    #endif
  }`;

export function initializeTorus(getProgress: () => number): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#product-engineering canvas');
  const stage = canvas?.closest<HTMLElement>('.tech-stage');
  if (!canvas || !stage) return;
  let cleanup: (() => void) | undefined;
  let active = false, revision = 0;
  let observer: IntersectionObserver | undefined;
  function mount(): void {
    if (active) return;
    active = true;
    const current = ++revision;
    observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer?.disconnect();
      void import('three').then(T => {
        if (!active || current !== revision) return;
        const context = canvas!.getContext('webgl2', { alpha:true, antialias:false });
        if (!context) return; // The static SVG conveys the same selected layer.
        const renderer = new T.WebGLRenderer({ canvas: canvas!, context, alpha: true });
        const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, .1, 50);
        camera.position.z = 7;
        const geometry = new T.TorusGeometry(1.65, .178, 36, 390);
        geometry.setIndex(null);
        const model = new T.Group();
        model.rotation.set(.29,0,.18);
        scene.add(model);
        const motion = { clock:{value:0}, scale:{value:1}, spacing:{value:1}, progress:{value:getProgress()} };
        const strands = new T.PlaneGeometry(1,1,245,54);
        strands.setIndex(null);
        const transfer = new T.ShaderMaterial({ uniforms:motion, vertexShader:transferShader,
          fragmentShader, defines:{FILAMENT:1},
          transparent:true, depthWrite:false, blending:T.AdditiveBlending });
        model.add(new T.Points(strands, transfer));
        const layers = [0,1,2].map(band => {
          const uniforms = {...motion, band:{value:band}};
          const material = new T.ShaderMaterial({uniforms, vertexShader, fragmentShader, transparent:true,
            depthWrite:false, blending:T.AdditiveBlending});
          const ring = new T.Points(geometry,material);
          ring.rotation.x = -Math.PI / 2;
          model.add(ring);
          return {ring, material};
        });
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const events = new AbortController();
        let frame = 0, last = 0, clock = 0, visible = false, frames = 0;
        let x = 0, y = 0, until = performance.now() + 4200;
        function queue() {
          if (!frame && visible && !document.hidden && !events.signal.aborted) frame = requestAnimationFrame(draw);
        }
        function wake() {
          until = performance.now() + 1600;
          queue();
        }
        function draw(time: number): void {
          frame = 0;
          if (!visible || document.hidden) return;
          const dt = Math.min(Math.max(0,time-last) / 1000,.05);
          last = time;
          const blend = reduced.matches ? 1 : 1-Math.exp(-dt*6.8);
          const speed = reduced.matches ? 0 : T.MathUtils.smoothstep(until-time,0,800);
          clock += dt * speed;
          const delta = getProgress() - motion.progress.value;
          motion.progress.value += Math.abs(delta) < .001 ? delta : delta*blend;
          const travel = motion.progress.value / 2;
          motion.clock.value = clock;
          motion.spacing.value = 1.04 - .42*T.MathUtils.smoothstep(travel,.52,1);
          model.rotation.x += (.29 + (reduced.matches ? 0 : y*.07) + travel*.31 - model.rotation.x)*blend;
          model.rotation.z += (.18 + (reduced.matches ? 0 : x*.10) - travel*.39 - model.rotation.z)*blend;
          model.rotation.y = -.62*travel;
          layers.forEach(({ring},i) => {
            ring.position.y = (1-i) * motion.spacing.value;
            ring.rotation.z = clock * (i===1 ? -.14 : .14) + travel*.55;
          });
          renderer.render(scene,camera);
          canvas!.dataset.torusFrames = String(++frames);
          if (speed > 0 || (!reduced.matches && Math.abs(delta) >= .001)) queue();
        }
        function resize() {
          const {width,height}=canvas!.getBoundingClientRect();
          if (!width || !height) return;
          const dpr=Math.min(devicePixelRatio,1.6);
          renderer.setPixelRatio(dpr);
          renderer.setSize(width,height,false);
          camera.aspect = width/height;
          camera.fov = 360 / Math.PI * Math.atan(Math.max(2.15,2.2/camera.aspect)/camera.position.z);
          camera.updateProjectionMatrix();
          motion.scale.value = dpr * Math.min(2,Math.min(width,height)/510);
          queue();
        }
        const visibility = new IntersectionObserver(([entry]) => { visible=entry.isIntersecting; queue(); });
        const sizing = new ResizeObserver(resize);
        visibility.observe(canvas!);
        sizing.observe(canvas!);
        stage!.addEventListener('layerchange',wake,events);
        canvas!.addEventListener('pointermove',event=>{
          if (reduced.matches || event.pointerType==='touch') return;
          x=event.offsetX/canvas!.clientWidth*2-1;
          y=event.offsetY/canvas!.clientHeight*2-1;
          wake();
        },events);
        canvas!.addEventListener('pointerleave',()=>{if (!reduced.matches) {x=y=0;wake();}},events);
        reduced.addEventListener('change',wake,events);
        document.addEventListener('visibilitychange',queue,events);
        resize();
        cleanup=()=>{
          events.abort(); cancelAnimationFrame(frame); visibility.disconnect(); sizing.disconnect();
          strands.dispose(); transfer.dispose(); geometry.dispose(); layers.forEach(({material})=>material.dispose()); renderer.dispose();
          delete canvas!.dataset.torusFrames;
        };
      }).catch(error=>console.warn('Using the static technology diagram',error));
    });
    observer.observe(canvas!);
  }
  function dispose(): void {active=false;revision++;observer?.disconnect();cleanup?.();cleanup=undefined;}
  window.addEventListener('pagehide',dispose);window.addEventListener('pageshow',mount);mount();
  if(import.meta.hot)import.meta.hot.dispose(()=>{dispose();window.removeEventListener('pagehide',dispose);window.removeEventListener('pageshow',mount);});
}
