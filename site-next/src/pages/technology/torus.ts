// Sample the existing torus as a surface of small points. The three layers share
// geometry and shader code. Selection changes the emphasis and traveling pulse.
const vertexShader = `
  uniform float clock, emphasis, scale, band;
  varying vec4 ink;
  void main() {
    float angle = uv.x * 6.283185;
    float wave = sin(3.0 * angle + clock * 0.9 + band);
    float detail = cos(6.0 * angle + uv.y * 12.56637 + clock);
    vec3 p = position + normal * (0.028 * detail + 0.045 * wave);
    p.z += 0.065 * wave;
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    float rim = pow(1.0 - abs(dot(n, normalize(-eye.xyz))), 2.0);
    float shine = smoothstep(0.85, 1.0, cos(angle * 2.0 + clock * 2.5 - band));
    float light = 0.45 + 0.4 * max(dot(n, vec3(0.2, 0.8, 0.56)), 0.0) + 0.35 * rim;
    vec3 blue = mix(vec3(0.17,0.32,1.0), vec3(0.85,0.9,1.0), 0.5 + 0.5 * wave);
    vec3 red = mix(vec3(1.0,0.11,0.08), vec3(1.0,0.9,0.82), 0.38 * shine + 0.14 * rim);
    vec3 color = mix(blue, red, emphasis);
    ink = vec4(color, light * (0.45 + 0.47 * emphasis) + 0.23 * shine);
    gl_PointSize = max(1.0, scale * (1.12 + emphasis * 0.46 + shine * 0.48) * 7.0 / -eye.z);
    gl_Position = projectionMatrix * eye;
  }`;
const fragmentShader = `
  varying vec4 ink;
  void main() {
    float r = distance(gl_PointCoord, vec2(0.5));
    gl_FragColor = vec4(ink.rgb, ink.a * (1.0 - smoothstep(0.3, 0.5, r)));
  }`;

export function initializeTorus(): void {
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
        model.rotation.set(.39,0,.21);
        scene.add(model);
        const selected = () => Number(stage!.dataset.layer) - 1;
        const layers = [0,1,2].map(band => {
          const uniforms = {clock:{value:0}, band:{value:band}, scale:{value:1}, emphasis:{value:Number(selected()===band)}};
          const material = new T.ShaderMaterial({uniforms, vertexShader, fragmentShader, transparent:true,
            depthWrite:false, blending:T.AdditiveBlending});
          const ring = new T.Points(geometry,material);
          ring.rotation.x = -Math.PI / 2;
          model.add(ring);
          return {ring, uniforms, material};
        });
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        const events = new AbortController();
        let frame = 0, last = 0, clock = 0, visible = false, frames = 0;
        let x = 0, y = 0, scroll = 0, until = performance.now() + 4200;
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
          const blend = reduced.matches ? 1 : 1-Math.exp(-dt*8);
          const speed = reduced.matches ? 0 : T.MathUtils.smoothstep(until-time,0,800);
          clock += dt * speed;
          const travel = reduced.matches ? 0 : scroll;
          model.rotation.x += (.39 + (reduced.matches ? 0 : y*.09) + travel*.36 - model.rotation.x)*blend;
          model.rotation.z += (.21 + (reduced.matches ? 0 : x*.12) + travel*.28 - model.rotation.z)*blend;
          layers.forEach(({ring,uniforms},i) => {
            uniforms.clock.value = clock;
            uniforms.emphasis.value += (Number(selected()===i)-uniforms.emphasis.value)*blend;
            ring.position.y = (1-i) * (.95 - travel*.58);
            ring.rotation.z = clock * (i===1 ? -.14 : .14) + travel*.55;
          });
          renderer.render(scene,camera);
          canvas!.dataset.torusFrames = String(++frames);
          if (speed > 0) queue();
        }
        function resize() {
          const {width,height}=canvas!.getBoundingClientRect();
          if (!width || !height) return;
          const dpr=Math.min(devicePixelRatio,1.6);
          renderer.setPixelRatio(dpr);
          renderer.setSize(width,height,false);
          camera.aspect = width/height;
          camera.fov = 360 / Math.PI * Math.atan(Math.max(2.24,2.17/camera.aspect)/camera.position.z);
          camera.updateProjectionMatrix();
          for (const {uniforms} of layers) uniforms.scale.value = dpr * Math.min(2,Math.min(width,height)/510);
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
        window.addEventListener('scroll',()=>{
          if (!visible || reduced.matches) return;
          scroll = Math.min(1,Math.max(0,window.scrollY/stage!.offsetHeight));
          wake();
        },{signal:events.signal,passive:true});
        reduced.addEventListener('change',wake,events);
        document.addEventListener('visibilitychange',queue,events);
        resize();
        cleanup=()=>{
          events.abort(); cancelAnimationFrame(frame); visibility.disconnect(); sizing.disconnect();
          geometry.dispose(); layers.forEach(({material})=>material.dispose()); renderer.dispose();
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
