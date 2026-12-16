import * as renderers from './math-renderers';
import type { Draw } from './math-renderers';

type Factory = (value: number) => Draw;
const studies: [Factory, number][] = [
  [renderers.phyllotaxis, 60], [renderers.attractor, 30],
  [renderers.flow, 60], [renderers.pixels, 24],
  [renderers.harmonograph, 30], [renderers.superformula, 30],
  [renderers.chladni, 24],
];

export function mountCanvas(canvas: HTMLCanvasElement, factory: Factory, value: number, fps: number,
  input?: HTMLInputElement): () => void {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  let draw = factory(value);
  let frame = 0;
  let previous = 0;
  let visible = false;
  let disposed = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function schedule(): void {
    if (!disposed && visible && !document.hidden && !frame) frame = requestAnimationFrame(render);
  }
  function render(time: number): void {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    if (!reduced.matches && time - previous < 1000 / fps - 2) { schedule(); return; }
    previous = time;
    const bounds = canvas.getBoundingClientRect();
    const width = Math.round(bounds.width), height = Math.round(bounds.height);
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    draw(context!, width, height, reduced.matches ? 9000 : time);
    canvas.dataset.mathFrames = String(Number(canvas.dataset.mathFrames ?? 0) + 1);
    if (input) input.disabled = false;
    if (!reduced.matches) schedule();
  }
  function wake(): void { cancelAnimationFrame(frame); frame = 0; previous = 0; schedule(); }
  function change(): void {
    if (!input) return;
    draw = factory(Number(input.value));
    const label = input.parentElement?.querySelector('span');
    if (label) label.textContent = `${label.textContent?.split('=')[0].trim()} = ${input.value}`;
    wake();
  }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  const resize = new ResizeObserver(wake);
  observer.observe(canvas); resize.observe(canvas);
  input?.addEventListener('input', change);
  reduced.addEventListener('change', wake);
  document.addEventListener('visibilitychange', wake);
  return () => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect();
    input?.removeEventListener('input', change);
    if (input) input.disabled = true;
    reduced.removeEventListener('change', wake);
    document.removeEventListener('visibilitychange', wake);
    canvas.onpointermove = null; canvas.onpointerdown = null;
    delete canvas.dataset.mathFrames;
  };
}

export function mountMathLab(): () => void {
  const cleanup: (() => void)[] = [];
  const lab = document.querySelector<HTMLElement>('section[aria-label="The visuals and their rules"]');
  lab?.querySelectorAll('figure').forEach((figure, index) => {
    const canvas = figure.querySelector('canvas');
    const input = figure.querySelector('input');
    const study = studies[index];
    if (canvas && input && study) cleanup.push(mountCanvas(canvas, study[0], Number(input.value), study[1], input));
  });
  const header = document.querySelector<HTMLCanvasElement>('main > div > div[data-migration-status] canvas');
  if (header) cleanup.push(mountCanvas(header, renderers.harmonograph, 1.5, 30));
  return () => cleanup.forEach(dispose => dispose());
}
