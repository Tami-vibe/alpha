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
    context.letterSpacing = '-5px';
    const m = context.measureText('Alpha');
    const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    context.translate(cols * .5, rows * .485);
    context.scale(cols * .928 / w, Math.min(rows * .865, cols * .34) / h);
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
  // Keep one seeded set of target positions until the glyph mask changes.
  const ink = [[24,54,183], [67,111,255], [250,73,66], [151,174,251], [246,248,255], [246,248,255]];
  const streamInk = [[72,116,255], [255,75,67]];
  const particles: number[][] = ink.map(() => []);
  let pulse = 0, cursorX = 0, cursorY = 0;
  function sampleLetters() {
    const random = randomSource(731);
    particles.forEach(batch => { batch.length = 0; });
    mask.forEach((filled, i) => {
      if (!filled) return;
      const x = (i % cols + .36 + random() * .28) * cell;
      const y = (Math.floor(i / cols) + .36 + random() * .28) * cell;
      const px = x / canvas.width, py = y / canvas.height;
      const shade = .5 + .5 * Math.sin(14 * px + 5 * py + Math.cos(18 * px));
      const facing = !mask[i + cols * 2 - 1], rim = !mask[i - cols * 2 + 1];
      const pick = random(), depth = random();
      const tone = facing ? 1 : rim && pick < .57 ? 2 :
        pick < .18 * shade ? 1 : pick < .15 + .28 * shade ? 3 : random() < .7 ? 4 : 5;
      const size = cell * (.48 + .35 * depth + .15 * (1 - shade));
      const side = tone === 2 || tone === 4 ? -1 : 1;
      const phase = px * Math.PI * 3.7 + .95 * (py - .5);
      const radius = side * (.52 + .47 * random());
      const u = radius * Math.cos(phase), v = radius * Math.sin(phase);
      const delay = .26 * px + .13 * random();
      particles[tone].push(x, y, size, u, v, delay);
      if (facing) {
        const dz = (1.2 + random() * 2) * cell;
        particles[0].push(x - dz * .68, y + dz, size * .82, -u, -v, delay);
      }
    });
  }
  function resolveLetters(ctx: CanvasRenderingContext2D, dt: number, bounds: DOMRect) {
    // Progress is geometric, so moving the scroll wheel backwards traces the same path.
    const progress = reduced.matches ? 1 : Math.max(0, Math.min(1,
      ((innerHeight - bounds.top) / bounds.height - .14) / .86));
    pulse = reduced.matches ? 0 : Math.max(0, pulse - dt * 1.55);
    const radius = Math.min(canvas.width * .135, canvas.height * .38);
    const cosine = Math.cos(6.1 * progress), sine = Math.sin(6.1 * progress);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = .96;
    particles.forEach((batch, n) => {
      const origin = streamInk[n === 2 || n === 4 ? 1 : 0];
      const blend = Math.max(0, Math.min(1, (progress - .27) / .5));
      ctx.fillStyle = 'rgb(' + ink[n].map((end, c) => Math.round(origin[c] + (end - origin[c]) * blend)).join(',') + ')';
      for (let i = 0; i < batch.length; i += 6) {
        const t = Math.max(0, Math.min(1, (progress - batch[i + 5]) / .61));
        const drift = 1 - t * t * (3 - 2 * t);
        const u = batch[i+3], v = batch[i+4];
        // Rotate two opposing streams through depth as they converge on the glyph.
        const z = (u * cosine - v * sine) * drift;
        const perspective = 1 / (1 - .38 * z);
        let x = batch[i] + z * radius * .28 * perspective;
        const wave = .16 + progress * .39 + .18 * (u * sine + v * cosine) * perspective;
        let y = batch[i+1] * (1 - drift) + drift * canvas.height * wave;
        let size = batch[i+2] * (1 - drift * .44) * perspective;
        if (pulse) {
          const dx = x - cursorX, dy = y - cursorY;
          const proximity = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
          const force = pulse * proximity * proximity;
          x += (-dx * .39 + dy * .47) * force;
          y += (-dy * .39 - dx * .47) * force;
          size *= 1 + force * .7;
        }
        ctx.fillRect(x - size * .5, y - size * .5, size, size);
      }
    });
    canvas.removeAttribute('data-effect-pending');
    canvas.dataset.footerFrames = String(++frames);
    if (pulse) schedule();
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
    if (bounds.width < 1 || bounds.height < 1) return;
    const dpr = study ? 1 : Math.min(1.5, devicePixelRatio);
    const width = Math.round(bounds.width * dpr), height = Math.round(bounds.height * dpr);
    const resized = canvas.width !== width || canvas.height !== height;
    if (resized) {
      canvas.width = width; canvas.height = height;
    }
    cell = study ? (width < 640 ? 3 : 4) : Math.max(2 * dpr, width / 355);
    const newCols = Math.ceil(width / cell), newRows = Math.ceil(height / cell);
    if (newCols !== cols || newRows !== rows || (!study && resized)) {
      cols = newCols; rows = newRows;
      mask = glyphMask(cols, rows, study ? width : bounds.width, study);
      if (study) heat = new Float32Array(cols * rows);
      else sampleLetters();
    }
    const time = study && reduced.matches ? 9000 : timestamp;
    const seconds = time / 1000;
    const dt = lastTime ? Math.min((time - lastTime) / 1000, .1) : 1 / 24;
    lastTime = time;
    if (!study) return resolveLetters(context, dt, bounds);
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
    if (reduced.matches || event.pointerType === 'touch') return;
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
  function scroll(): void { if (!reduced.matches) schedule(); }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  const resize = new ResizeObserver(wake);
  observer.observe(canvas); resize.observe(canvas);
  canvas.addEventListener('pointermove', pointer);
  canvas.addEventListener('pointerdown', pointer);
  reduced.addEventListener('change', wake);
  if (!study) window.addEventListener('scroll', scroll, {passive:true});
  document.addEventListener('visibilitychange', wake);
  void document.fonts.ready.then(() => { if (!disposed) { cols = 0; wake(); } });
  return () => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect();
    canvas.removeEventListener('pointermove', pointer); canvas.removeEventListener('pointerdown', pointer);
    reduced.removeEventListener('change', wake); document.removeEventListener('visibilitychange', wake);
    if (!study) window.removeEventListener('scroll', scroll);
    context?.clearRect(0, 0, canvas.width, canvas.height);
    mask = new Uint8Array(0); heat = new Float32Array(0);
    delete canvas.dataset.footerFrames;
    if (pending !== null) canvas.setAttribute('data-effect-pending', pending);
  };
}
