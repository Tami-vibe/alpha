import { randomSource } from '../experiments/particle-morph/samplers';

/** Original Bae/Fae/x9 footer scalar field and heat interaction. */
const RAMP = ['#141a3a', '#22307a', '#4776ff', '#9b5cff', '#f24646'];
const TEXT = 'Alpha Digital Company';
function field(x: number, y: number, time: number): number {
  return .5 + .25 * Math.sin(x * .07 + time * .5 + 1.7 * Math.sin(y * .09 - time * .31))
    + .25 * Math.sin(y * .11 - time * .4 + 1.3 * Math.sin(x * .05 + time * .23));
}
function glyphMask(cols: number, rows: number, width: number, study: boolean): Uint8Array<ArrayBuffer> {
  const mask = new Uint8Array(cols * rows);
  const buffer = document.createElement('canvas');
  buffer.width = cols;
  buffer.height = rows;
  const context = buffer.getContext('2d');
  if (!context) return mask;
  const family = getComputedStyle(document.body).fontFamily;
  context.font = `700 100px ${family}`;
  if (study) {
    const lines = width < 560 ? TEXT.split(' ') : ['Alpha Digital', 'Company'];
    const widest = Math.max(...lines.map(line => context.measureText(line).width));
    const size = Math.min(rows * .82 / lines.length, cols * 90 / widest);
    context.font = `700 ${size}px ${family}`;
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    lines.forEach((line, index) => {
      context.fillText(line, cols / 2, rows / 2 + (index - (lines.length - 1) / 2) * size * .95);
    });
  } else {
    // Center the visible characters, including the descender of the p.
    context.letterSpacing = width < 560 ? '-2px' : '-4px';
    const m = context.measureText('Alpha');
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    context.translate(cols * .5, rows * .49);
    context.scale(cols * .91 / w, Math.min(rows * .82, cols * .34) / h);
    context.fillText('Alpha', m.actualBoundingBoxLeft - w / 2, m.actualBoundingBoxAscent - h / 2);
  }
  const pixels = context.getImageData(0, 0, cols, rows).data;
  mask.forEach((_, index) => { mask[index] = pixels[index * 4 + 3] > 110 ? 1 : 0; });
  return mask;
}
export function mountFooterWordmark(canvas: HTMLCanvasElement): () => void {
  const study = document.documentElement.dataset.page === 'colophon' && !canvas.closest('.alpha-footer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pending = canvas.getAttribute('data-effect-pending');
  let context: CanvasRenderingContext2D | null = null;
  let cols = 0, rows = 0, cell = 4;
  let mask = new Uint8Array(0), heat = new Float32Array(0);
  let frame = 0, lastFrame = 0, lastTime = 0, frames = 0;
  let visible = false, disposed = false;
  let elapsed = 0;
  // Keep one seeded set of target positions until the glyph mask changes.
  const ink = ['#3157ff', '#ef3b36', '#ffffff'];
  const particles: number[][] = [[], [], []];
  let pulse = 0, cursorX = 0, cursorY = 0;
  function sampleLetters() {
    const random = randomSource(731);
    particles.forEach(batch => { batch.length = 0; });
    mask.forEach((filled, i) => {
      if (!filled) return;
      const x = (i % cols + random()) * cell, y = (Math.floor(i / cols) + random()) * cell;
      const depth = random(), pick = random();
      // A cobalt back plane and signal-red edge flecks give the white face relief.
      const tone = pick < .18 ? 0 : pick < .31 ? 1 : 2;
      const size = cell * (.38 + depth * depth * .68);
      const side = tone === 0 || (tone === 2 && random() < .5) ? 1 : -1;
      const phase = x / canvas.width * Math.PI * 4 + random() * .7;
      const u = side * Math.cos(phase), v = side * Math.sin(phase);
      const delay = .6 * x / canvas.width + random() * .28;
      particles[tone].push(x, y, size, u, v, delay);
      if (!mask[i + cols * 2 - 1] || !mask[i - cols * 2 + 1]) {
        const dz = (1 + random() * 2) * cell;
        particles[mask[i - cols * 2 + 1] ? 0 : 1].push(x - dz * .6, y + dz, size * .77, -u, -v, delay);
      }
    });
  }
  function resolveLetters(ctx: CanvasRenderingContext2D, dt: number) {
    elapsed = reduced.matches ? 2 : Math.min(2, elapsed + dt);
    pulse = reduced.matches ? 0 : Math.max(0, pulse - dt * 1.15);
    const radius = Math.min(canvas.width * .17, canvas.height * .4);
    const cosine = Math.cos(3.7 * elapsed), sine = Math.sin(3.7 * elapsed);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = .96;
    particles.forEach((batch, n) => {
      ctx.fillStyle = ink[n];
      for (let i = 0; i < batch.length; i += 6) {
        const t = Math.max(0, Math.min(1, (elapsed - batch[i + 5]) / 1.12));
        const drift = 1 - t * t * (3 - 2 * t);
        const u = batch[i+3], v = batch[i+4];
        // Rotate two opposing streams through depth as they converge on the glyph.
        const z = (u * cosine - v * sine) * drift;
        let x = batch[i] + z * radius * .26;
        let y = batch[i+1] * (1 - drift) + drift * canvas.height * (.5 + .25 * (u * sine + v * cosine));
        let size = batch[i+2] * (1 - drift * .52 + z * .21);
        if (pulse) {
          const dx = x - cursorX, dy = y - cursorY;
          const proximity = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
          const force = pulse * proximity * proximity;
          x += (dx * .73 + dy * .42) * force;
          y += (dy * .73 - dx * .42) * force;
          size *= 1 + force * .68;
        }
        ctx.fillRect(x - size * .5, y - size * .5, size, size);
      }
    });
    canvas.removeAttribute('data-effect-pending');
    canvas.dataset.footerFrames = String(++frames);
    if (elapsed < 2 || pulse) schedule();
  }
  function schedule(): void {
    if (!disposed && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(timestamp: number): void {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    if (study && !reduced.matches && timestamp - lastFrame < 1000 / 24 - 2) { schedule(); return; }
    lastFrame = timestamp;
    context ??= canvas.getContext('2d');
    if (!context) return;
    const bounds = canvas.getBoundingClientRect();
    const dpr = study ? 1 : Math.min(1.5, devicePixelRatio);
    const width = Math.round(bounds.width * dpr), height = Math.round(bounds.height * dpr);
    const resized = canvas.width !== width || canvas.height !== height;
    if (resized) {
      canvas.width = width; canvas.height = height;
    }
    cell = study ? (width < 640 ? 3 : 4) : Math.max(2.5 * dpr, width / 285);
    const newCols = Math.ceil(width / cell), newRows = Math.ceil(height / cell);
    if (newCols !== cols || newRows !== rows || (!study && resized)) {
      cols = newCols; rows = newRows;
      mask = glyphMask(cols, rows, study ? width : bounds.width, study);
      if (study) heat = new Float32Array(cols * rows);
      else sampleLetters();
    }
    const time = reduced.matches ? 9000 : timestamp;
    const seconds = time / 1000;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, .1) : 1 / 24;
    lastTime = time;
    if (!study) return resolveLetters(context, dt);
    const decay = Math.exp(-dt * 3.2), tick = Math.floor(seconds * 2);
    context.clearRect(0, 0, width, height);
    for (let index = 0; index < heat.length; index++) {
      const x = index % cols, y = Math.floor(index / cols), energy = heat[index];
      const ramp = Math.floor((field(x, y, seconds) * .8 + y / rows * .3 + energy - .56) * 11);
      context.fillStyle = RAMP[Math.min(4, ramp)] ?? '#ffffff08';
      if (mask[index] === 1) {
        const wave = .5 + .5 * Math.sin(x * .055 + y * .09 - seconds * .65);
        const value = Math.sin(index * 127.1 + tick * 311.7) * 43758.5453;
        const signal = value - Math.floor(value), hover = Math.min(1, energy * 1.6);
        context.fillStyle = hover > .18 ? (signal < .32 ? '#ddd6ff' : '#dcecff') : '#f5f7fa';
        context.globalAlpha = reduced.matches ? 1 : (.94 + .06 * wave) * (signal < .012 ? .72 : 1);
        if (!reduced.matches && hover > .18 && signal < .09) context.globalAlpha *= 1 - hover * .65;
      }
      context.fillRect(x * cell, y * cell, cell - .5, cell - .5);
      context.globalAlpha = 1;
      heat[index] = energy * decay;
    }
    canvas.removeAttribute('data-effect-pending');
    canvas.dataset.footerFrames = String(++frames);
    if (!reduced.matches) schedule();
  }
  function pointer(event: PointerEvent): void {
    if (reduced.matches) return;
    const bounds = canvas.getBoundingClientRect();
    if (!study) {
      cursorX = (event.clientX - bounds.left) * canvas.width / bounds.width;
      cursorY = (event.clientY - bounds.top) * canvas.height / bounds.height;
      pulse = 1;
      schedule();
      return;
    }
    const px = (event.clientX - bounds.left) / cell, py = (event.clientY - bounds.top) / cell;
    const radius = 18;
    for (let y = Math.max(0, Math.floor(py - radius)); y < Math.min(rows, Math.ceil(py + radius)); y++) {
      for (let x = Math.max(0, Math.floor(px - radius)); x < Math.min(cols, Math.ceil(px + radius)); x++) {
        const distance = Math.hypot(x - px, y - py);
        if (distance < radius) heat[y * cols + x] = Math.max(heat[y * cols + x], Math.pow(1 - distance / radius, 1.5) * .85);
      }
    }
  }
  function wake(): void { cancelAnimationFrame(frame); frame = 0; lastTime = 0; schedule(); }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  const resize = new ResizeObserver(wake);
  observer.observe(canvas); resize.observe(canvas);
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', pointer);
  reduced.addEventListener('change', wake);
  document.addEventListener('visibilitychange', wake);
  void document.fonts.ready.then(() => { if (!disposed) { cols = 0; wake(); } });
  return () => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect();
    canvas.removeEventListener('pointermove', pointer); canvas.removeEventListener('pointerdown', pointer);
    reduced.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake);
    context?.clearRect(0, 0, canvas.width, canvas.height);
    mask = new Uint8Array(0); heat = new Float32Array(0);
    delete canvas.dataset.footerFrames;
    if (pending !== null) canvas.setAttribute('data-effect-pending', pending);
  };
}
