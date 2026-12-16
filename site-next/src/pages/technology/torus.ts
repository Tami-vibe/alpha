/** Original LAe/eO mesh and camera, using the installed Three.js instance. */
export function initializeTorus(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#product-engineering canvas');
  if (!canvas) return;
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
        // Keep CSS size owned by the existing host, not the DPR-scaled buffer.
        const originalWidth = canvas!.style.width, originalHeight = canvas!.style.height;
        canvas!.style.width = '100%'; canvas!.style.height = '100%';
        const renderer = new T.WebGLRenderer({ canvas: canvas!, alpha: true, antialias: true });
        renderer.toneMapping = T.NoToneMapping;
        const scene = new T.Scene(), camera = new T.PerspectiveCamera(35, 1, .1, 1000);
        camera.position.z = 5.4;
        const geometry = new T.TorusGeometry(1.25, .5, 10, 28);
        const material = new T.MeshBasicMaterial({color:'#000000', wireframe:true});
        const mesh = new T.Mesh(geometry, material); mesh.rotation.set(.6, .4, 0); scene.add(mesh);
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        let frame = 0, last = 0, visible = false, disposed = false;
        function wake(): void { cancelAnimationFrame(frame); frame = 0; last = 0; if (visible && !document.hidden && !disposed) frame = requestAnimationFrame(draw); }
        function draw(time: number): void {
          frame = 0;
          if (!visible || document.hidden || disposed) return;
          const delta = last ? (time-last)/1000 : 0; last = time;
          if (!reduced.matches) { mesh.rotation.x += delta*.12; mesh.rotation.y += delta*.2; }
          renderer.render(scene,camera); canvas!.dataset.torusFrames=String(Number(canvas!.dataset.torusFrames??0)+1);
          if (!reduced.matches) frame=requestAnimationFrame(draw);
        }
        function resize(): void { const bounds=canvas!.getBoundingClientRect(); renderer.setPixelRatio(Math.min(devicePixelRatio,2)); renderer.setSize(bounds.width,bounds.height,false); camera.aspect=bounds.width/Math.max(1,bounds.height); camera.updateProjectionMatrix(); wake(); }
        const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});
        const sizing=new ResizeObserver(resize); visibility.observe(canvas!); sizing.observe(canvas!);
        reduced.addEventListener('change',wake);document.addEventListener('visibilitychange',wake);resize();
        cleanup=()=>{disposed=true;cancelAnimationFrame(frame);visibility.disconnect();sizing.disconnect();reduced.removeEventListener('change',wake);document.removeEventListener('visibilitychange',wake);geometry.dispose();material.dispose();renderer.dispose();canvas!.style.width=originalWidth;canvas!.style.height=originalHeight;delete canvas!.dataset.torusFrames;};
      }).catch(error=>console.error('Technology torus initialization failed',error));
    });
    observer.observe(canvas!);
  }
  function dispose(): void {active=false;revision++;observer?.disconnect();cleanup?.();cleanup=undefined;}
  window.addEventListener('pagehide',dispose);window.addEventListener('pageshow',mount);mount();
  if(import.meta.hot)import.meta.hot.dispose(()=>{dispose();window.removeEventListener('pagehide',dispose);window.removeEventListener('pageshow',mount);});
}
