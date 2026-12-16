import { qd } from './boolean-original';

/** Original o4/ffe text reveal and symbol scramble, without changing the field. */
export function mountBooleanText(section: HTMLElement, initialMode: string) {
  const overlay = section.querySelector<HTMLParagraphElement>('p[aria-hidden="true"]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = initialMode;
  let disposed = false;
  let cancelScramble: (() => void)[] = [];
  function stop(): void { cancelScramble.forEach(cancel => cancel()); cancelScramble = []; }
  function scramble(duration: number, stagger: number, delay = 0): void {
    stop();
    if (!overlay || reduced.matches) return;
    const symbols = qd[mode].t + qd[mode].f;
    overlay.querySelectorAll<HTMLElement>('[data-c]').forEach((letter, index) => {
      let timer = 0;
      let start = 0;
      const restore = () => {
        letter.textContent = letter.dataset.c ?? '';
        letter.style.width = letter.dataset.w ?? '';
        letter.style.letterSpacing = '';
      };
      const tick = () => {
        if (performance.now() - start >= duration) { restore(); return; }
        letter.textContent = symbols[Math.floor(Math.random() * symbols.length)];
        letter.style.width = ''; letter.style.letterSpacing = '0';
        timer = window.setTimeout(tick, 166.66666666666666);
      };
      const deferred = window.setTimeout(() => { start = performance.now(); tick(); }, delay + index * stagger);
      cancelScramble.push(() => { clearTimeout(deferred); clearTimeout(timer); restore(); });
    });
  }
  function setMode(next: string, animate = true): void {
    mode = next;
    overlay?.querySelectorAll<HTMLElement>(':scope > span').forEach(line => {
      // Commit both palette colors together; interpolation introduces off-palette shades.
      line.style.transitionProperty = 'none';
      line.style.color = qd[mode].tc;
      line.style.backgroundColor = qd[mode].fc;
    });
    if (animate) scramble(450, 25);
  }
  function reveal(): void {
    if (!overlay || disposed) return;
    overlay.querySelectorAll<HTMLElement>('[data-c]').forEach(letter => {
      letter.style.width = letter.dataset.w = `${letter.offsetWidth}px`;
    });
    overlay.querySelectorAll<HTMLElement>(':scope > span > span').forEach(letter => { letter.style.transform = 'none'; });
    scramble(800, 40, 100);
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { observer.disconnect(); reveal(); }
  });
  setMode(mode, false);
  if (reduced.matches) reveal();
  else void document.fonts.ready.then(() => { if (!disposed && overlay) observer.observe(overlay); });
  return { setMode, dispose: () => { disposed = true; observer.disconnect(); stop(); } };
}
