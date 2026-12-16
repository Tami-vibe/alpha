import { rX, oX, sfe } from './sphere-original';

export function mountParticleSphere(): () => void {
  const section = document.querySelector<HTMLElement>('section[aria-labelledby="sphere-title"]');
  const canvas = section?.querySelector('canvas');
  if (!section || !canvas) return () => {};
  const inputs = [...section.querySelectorAll<HTMLInputElement>('input[type="range"]')];
  const buttons = [...section.querySelectorAll<HTMLButtonElement>('button')];
  const state = { speed: 1, density: 1, wave: .6, network: false, paused: false };
  const pointer = { x: 0, y: 0, on: false };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let renderer: ReturnType<typeof rX> | undefined;
  let frame = 0, previous = 0, visible = false, disposed = false;
  canvas.style.background = sfe;
  function schedule(): void {
    if (!disposed && visible && !document.hidden && !state.paused && !reduced.matches && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(time: number): void {
    frame = 0;
    if (!renderer || !visible || document.hidden || disposed) return;
    renderer.frame(previous ? Math.min(50, time - previous) : 16, state, pointer);
    previous = time;
    canvas!.dataset.sphereFrames = String(Number(canvas!.dataset.sphereFrames ?? 0) + 1);
    schedule();
  }
  function still(): void { renderer?.frame(0, state, pointer, true); }
  function wake(): void {
    cancelAnimationFrame(frame); frame = 0; previous = 0;
    if (visible && renderer) { if (state.paused || reduced.matches) still(); else schedule(); }
  }
  function resize(): void {
    renderer?.resize(canvas!.clientWidth || 1, canvas!.clientHeight || 1,
      Math.min(devicePixelRatio || 1, matchMedia('(max-width: 639px)').matches ? 1.5 : 2));
    still();
  }
  const remove: (() => void)[] = [];
  inputs.forEach((input, index) => {
    const change = () => {
      const value = Number(input.value);
      if (index === 0) state.speed = value;
      if (index === 1) { state.density = value; renderer?.setCount(oX(value)); }
      if (index === 2) state.wave = value;
      wake();
    };
    input.addEventListener('input', change);
    remove.push(() => input.removeEventListener('input', change));
  });
  buttons.forEach((button, index) => {
    const change = () => {
      if (index === 0) {
        state.network = !state.network;
        button.setAttribute('aria-pressed', String(state.network));
        button.textContent = state.network ? 'Sphere' : 'Network';
      } else { state.paused = !state.paused; button.textContent = state.paused ? 'Resume' : 'Pause'; }
      wake();
    };
    button.addEventListener('click', change);
    remove.push(() => button.removeEventListener('click', change));
  });
  const move = (event: PointerEvent) => {
    const bounds = canvas.getBoundingClientRect();
    Object.assign(pointer, {x:(event.clientX-bounds.left)/bounds.width-.5,y:(event.clientY-bounds.top)/bounds.height-.5,on:true});
    if (state.paused) still();
  };
  const leave = () => { pointer.on = false; };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerleave', leave);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !renderer) {
      try {
        renderer = rX(canvas, oX(state.density)); resize();
        inputs.forEach(input => input.disabled = false);
        buttons.forEach(button => button.disabled = false);
      } catch (error) { console.error('Particle Sphere initialization failed', error); }
    }
    wake();
  });
  const sizing = new ResizeObserver(resize);
  observer.observe(canvas); sizing.observe(canvas);
  reduced.addEventListener('change', wake); document.addEventListener('visibilitychange', wake);
  return () => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); sizing.disconnect();
    remove.forEach(dispose => dispose()); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerleave', leave);
    reduced.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake);
    renderer?.dispose(); delete canvas.dataset.sphereFrames;
  };
}
