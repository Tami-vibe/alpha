/** Readable port of original Ah/XY. Fixed 64px backing store is intentional. */
const SIZE = 64;
export const PALETTES = [
  ['#f0f1f3', '#ffffff', '#fafafa'],
  ['#f5f5f5', '#fde4e4', '#ffffff'],
  ['#eeeeef', '#ffffff', '#f7f7f8'],
  ['#fafafa', '#fde4e4', '#ffffff'],
] as const;

export function mountCapabilityCanvases(root: ParentNode = document, selector = '#build [data-capability-grid] > a > canvas'): () => void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const states = Array.from(root.querySelectorAll<HTMLCanvasElement>(
    selector,
  ), (canvas, index) => ({
    canvas, colors: PALETTES[index % PALETTES.length],
    context: null as CanvasRenderingContext2D | null,
    visible: false, frames: 0,
    pending: canvas.getAttribute('data-effect-pending'),
  }));
  let frame = 0;
  let disposed = false;

  function draw(time: number): void {
    frame = 0;
    if (disposed || document.hidden) return;
    for (const state of states) {
      if (!state.visible) continue;
      // Context and backing store initialize only on first intersection.
      if (!state.context) {
        state.context = state.canvas.getContext('2d');
        if (!state.context) continue;
        state.canvas.width = state.canvas.height = SIZE;
        state.canvas.removeAttribute('data-effect-pending');
        state.canvas.dataset.capabilityCanvas = 'ready';
      }
      const context = state.context;
      context.clearRect(0, 0, SIZE, SIZE);
      state.colors.forEach((color, index) => {
        const angle = time * .00018 * (1 + index * .35) + index * 2.1;
        const x = SIZE / 2 + Math.cos(angle) * SIZE * .32;
        const y = SIZE / 2 + Math.sin(angle * 1.3) * SIZE * .32;
        const gradient = context.createRadialGradient(x, y, 0, x, y, SIZE * .62);
        gradient.addColorStop(0, color);
        gradient.addColorStop(1, `${color}00`);
        context.fillStyle = gradient;
        context.fillRect(0, 0, SIZE, SIZE);
      });
      state.frames++;
      state.canvas.dataset.capabilityFrames = String(state.frames);
    }
    if (!reduced.matches && states.some(state => state.visible && state.context)) {
      frame = requestAnimationFrame(draw);
    }
  }
  function wake(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!disposed && !document.hidden && states.some(state => state.visible)) {
      frame = requestAnimationFrame(draw);
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const state = states.find(state => state.canvas === entry.target);
      if (state) state.visible = entry.isIntersecting;
    }
    wake();
  });
  states.forEach(state => observer.observe(state.canvas));
  reduced.addEventListener('change', wake);
  document.addEventListener('visibilitychange', wake);
  // CSS retains original responsive stretching; no DPR/resize resampling is needed.
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    reduced.removeEventListener('change', wake);
    document.removeEventListener('visibilitychange', wake);
    for (const state of states) {
      state.context?.clearRect(0, 0, SIZE, SIZE);
      delete state.canvas.dataset.capabilityCanvas;
      delete state.canvas.dataset.capabilityFrames;
      if (state.pending !== null) state.canvas.setAttribute('data-effect-pending', state.pending);
    }
  };
}
