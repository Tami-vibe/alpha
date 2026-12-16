/** Original homepage dx/g9 mathematics and Cr scheduling; not Particle Morph. */
interface Particle {
  x: number;
  y: number;
  life: number;
}
const COLORS = ['#6b7280', '#4776ff', '#f24646'];
function seedParticle(): Particle {
  return { x: Math.random(), y: Math.random(), life: 60 + Math.random() * 240 };
}

export function mountScatteredAttention(canvas: HTMLCanvasElement): () => void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pending = canvas.getAttribute('data-effect-pending');
  let context: CanvasRenderingContext2D | null = null;
  let particles: Particle[] = [];
  let visible = false;
  let disposed = false;
  let frame = 0;
  let lastTime = 0;
  let frames = 0;

  function schedule(): void {
    if (!disposed && visible && !document.hidden && !frame) {
      frame = requestAnimationFrame(render);
    }
  }
  function render(time: number): void {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    // Preserve Cr's 60fps throttle and frame-based integration, without delta scaling.
    if (!reduced.matches && time - lastTime < 1000 / 60 - 2) {
      schedule();
      return;
    }
    lastTime = time;
    if (!context) {
      context = canvas.getContext('2d');
      if (!context) return;
      particles = Array.from({ length: 1400 }, seedParticle);
      canvas.removeAttribute('data-effect-pending');
      canvas.dataset.scatteredAttention = 'ready';
    }
    const bounds = canvas.getBoundingClientRect();
    const width = Math.round(bounds.width);
    const height = Math.round(bounds.height);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const phase = (reduced.matches ? 9000 : time) / 4000;
    context.clearRect(0, 0, width, height);
    context.lineWidth = 1.3;
    for (const particle of particles) {
      const pullX = .7 - particle.x;
      const pullY = .5 - particle.y;
      const distance = Math.hypot(pullX, pullY);
      const angle = Math.sin(particle.x * 6 + phase)
        * Math.cos(particle.y * 5 - phase) * 3.14;
      const velocityX = Math.cos(angle) * .0016 + pullX * .006;
      const velocityY = Math.sin(angle) * .0016 + pullY * .006;
      context.strokeStyle = COLORS[distance < .12 ? 2 : distance < .3 ? 1 : 0];
      context.globalAlpha = .35 + Math.min(.65, distance * 1.6);
      context.beginPath();
      context.moveTo((particle.x - velocityX * 14) * width,
        (particle.y - velocityY * 14) * height);
      particle.x += velocityX;
      particle.y += velocityY;
      context.lineTo(particle.x * width, particle.y * height);
      context.stroke();
      if (distance < .012 || --particle.life < 0) Object.assign(particle, seedParticle());
    }
    context.globalAlpha = 1;
    canvas.dataset.scatteredFrames = String(++frames);
    if (!reduced.matches) schedule();
  }
  function wake(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    schedule();
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  });
  const resize = new ResizeObserver(() => { if (context) wake(); });
  observer.observe(canvas);
  resize.observe(canvas);
  reduced.addEventListener('change', wake);
  document.addEventListener('visibilitychange', wake);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    resize.disconnect();
    reduced.removeEventListener('change', wake);
    document.removeEventListener('visibilitychange', wake);
    context?.clearRect(0, 0, canvas.width, canvas.height);
    particles = [];
    delete canvas.dataset.scatteredAttention;
    delete canvas.dataset.scatteredFrames;
    if (pending !== null) canvas.setAttribute('data-effect-pending', pending);
  };
}
