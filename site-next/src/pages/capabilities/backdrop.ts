/** Original Ah renderer: fixed 64px sampling, original palettes and absolute time. */
export function mountBackdrop(): () => void {
  const canvas = document.querySelector<HTMLCanvasElement>('main canvas');
  const context = canvas?.getContext('2d');
  if (!canvas || !context) return () => {};
  const colors = ['#f0f1f3', '#fafafa', '#fde4e4'];
  const size = 64;
  canvas.width = canvas.height = size;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, visible = false, disposed = false;
  function schedule(): void {
    if (!disposed && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(timestamp: number): void {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const time = reduced.matches ? 0 : timestamp;
    context!.clearRect(0, 0, size, size);
    colors.forEach((color, index) => {
      const phase = time * 18e-5 * (1 + index * .35) + index * 2.1;
      const x = size / 2 + Math.cos(phase) * size * .32;
      const y = size / 2 + Math.sin(phase * 1.3) * size * .32;
      const gradient = context!.createRadialGradient(x, y, 0, x, y, size * .62);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, `${color}00`);
      context!.fillStyle = gradient;
      context!.fillRect(0, 0, size, size);
    });
    canvas!.dataset.backdropFrames = String(Number(canvas!.dataset.backdropFrames ?? 0) + 1);
    if (!reduced.matches) schedule();
  }
  function wake(): void { cancelAnimationFrame(frame); frame = 0; schedule(); }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  observer.observe(canvas);
  reduced.addEventListener('change', wake);
  document.addEventListener('visibilitychange', wake);
  return () => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect();
    reduced.removeEventListener('change', wake);
    document.removeEventListener('visibilitychange', wake);
    context.clearRect(0, 0, size, size);
    delete canvas.dataset.backdropFrames;
  };
}
