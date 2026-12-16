import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('investors');
initializeSecondaryNavigation();

import { attractor } from '../colophon/math-renderers';
const canvas = document.querySelector<HTMLCanvasElement>('[data-investor-attractor]');
if (canvas) {
  const context = canvas.getContext('2d');
  const render = attractor(-1.4);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, previous = 0, visible = false, disposed = false;
  function draw(time: number): void {
    frame = 0;
    if (!context || !visible || disposed || document.hidden) return;
    if (reduced.matches || time - previous >= 1000 / 30 - 2) {
      previous = time;
      const bounds = canvas!.getBoundingClientRect();
      canvas!.width = Math.round(bounds.width); canvas!.height = Math.round(bounds.height);
      render(context, canvas!.width, canvas!.height, reduced.matches ? 9000 : time);
    }
    if (!reduced.matches) frame = requestAnimationFrame(draw);
  }
  function wake(): void { cancelAnimationFrame(frame); frame = 0; if (visible && !disposed) frame = requestAnimationFrame(draw); }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  const resize = new ResizeObserver(wake);
  observer.observe(canvas); resize.observe(canvas);
  reduced.addEventListener('change', wake); document.addEventListener('visibilitychange', wake);
  window.addEventListener('pagehide', () => { cancelAnimationFrame(frame); });
  window.addEventListener('pageshow', wake);
  if (import.meta.hot) import.meta.hot.dispose(() => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect();
    reduced.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake);
  });
}
