import { mountBooleanText } from './boolean-text';
import { VL, Yc, UL, l4, fX, bfe } from './boolean-original';

/** Original dX lifecycle adapted to the existing native controls. */
export function mountBooleanField(): () => void {
  const section = document.querySelector<HTMLElement>('section[aria-labelledby="boolean-title"]');
  const canvas = section?.querySelector('canvas');
  if (!section || !canvas) return () => {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const modes = [...section.querySelectorAll<HTMLButtonElement>('[aria-label="Sign pair"] button')];
  const pause = section.querySelector<HTMLButtonElement>('button:not([aria-label])');
  let mode = Yc[Math.floor(Math.random() * Yc.length)];
  const text = mountBooleanText(section, mode);
  let picked = false;
  let frame = 0, previous = 0, born = -1, lastPointer = -1e9;
  let visible = false, disposed = false, resizePending = false;
  const field = new VL(canvas, mode, reduced.matches ? UL(innerWidth) : l4);
  let displayedMode = mode;
  field.font = getComputedStyle(canvas).fontFamily || 'monospace';
  function schedule(): void {
    if (!disposed && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(time: number): void {
    frame = 0;
    if (!visible || document.hidden || disposed) return;
    if (resizePending) { field.resize(); resizePending = false; }
    if (born < 0) born = time;
    const entrance = Math.min(1, (time - born) / fX);
    field.setCell(reduced.matches ? UL(innerWidth) : l4 + (UL(innerWidth) - l4) * bfe(entrance));
    field.frame(reduced.matches ? 0 : previous ? Math.min(50, time - previous) / 1000 : 0, time);
    // Commit the overlay only after the original field sweep has settled.
    if (!field.prev && displayedMode !== field.mode.key) {
      displayedMode = field.mode.key;
      text.setMode(displayedMode);
    }
    previous = time;
    canvas!.dataset.booleanFrames = String(Number(canvas!.dataset.booleanFrames ?? 0) + 1);
    modes.forEach(button => button.disabled = false);
    if (pause) pause.disabled = false;
    if (!reduced.matches && !(field.idle && entrance >= 1)) schedule();
  }
  function wake(): void { cancelAnimationFrame(frame); frame = 0; previous = 0; schedule(); }
  function choose(next: string, manual = true): void {
    mode = next; picked ||= manual;
    field.setMode(mode, performance.now(), reduced.matches || born < 0);
    modes.forEach((button, index) => {
      const selected = Yc[index] === mode;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('bg-white', selected);
      button.classList.toggle('text-black', selected);
    });
    wake();
  }
  const remove: (() => void)[] = [];
  modes.forEach((button, index) => {
    const change = () => choose(Yc[index]);
    button.addEventListener('click', change);
    remove.push(() => button.removeEventListener('click', change));
  });
  const toggle = () => {
    field.frozen = !field.frozen;
    pause?.setAttribute('aria-pressed', String(field.frozen));
    if (pause) pause.textContent = field.frozen ? 'Play' : 'Pause';
    wake();
  };
  pause?.addEventListener('click', toggle);
  const pointer = (event: PointerEvent) => {
    const time = performance.now();
    if (reduced.matches || time - lastPointer < 400) return;
    lastPointer = time;
    const bounds = canvas.getBoundingClientRect();
    field.ripple(event.clientX - bounds.left, event.clientY - bounds.top, time);
    wake();
  };
  canvas.addEventListener('pointerdown', pointer);
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  const resize = new ResizeObserver(() => { resizePending = true; wake(); });
  observer.observe(canvas); resize.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', wake);
  const auto = window.setInterval(() => {
    if (!picked && !field.frozen && !reduced.matches && visible && !document.hidden) choose(Yc[(Yc.indexOf(mode) + 1) % Yc.length], false);
  }, 6500);
  void document.fonts.ready.then(() => {
    if (disposed) return;
    field.font = getComputedStyle(canvas).fontFamily || 'monospace'; field.restyle(); wake();
  });
  choose(mode, false);
  return () => {
    text.dispose();
    disposed = true; cancelAnimationFrame(frame); clearInterval(auto);
    observer.disconnect(); resize.disconnect(); remove.forEach(dispose => dispose());
    pause?.removeEventListener('click', toggle); canvas.removeEventListener('pointerdown', pointer);
    document.removeEventListener('visibilitychange', wake); reduced.removeEventListener('change', wake);
    field.tiles.clear(); field.ripples = []; delete canvas.dataset.booleanFrames;
  };
}
