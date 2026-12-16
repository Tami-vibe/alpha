import { gsap } from 'gsap';

const name = 'Alpha Digital Company';
const binary = [...new TextEncoder().encode(name)].map(byte => byte.toString(2).padStart(8, '0')).join('');
const decoded = new TextDecoder().decode(Uint8Array.from(binary.match(/.{8}/g)!, byte => parseInt(byte, 2)));
if (decoded !== name) throw new Error('Invalid brand binary sequence');
const svg = document.querySelector<SVGSVGElement>('.brand-mark > svg');
const digits = [...svg?.querySelectorAll<SVGTextElement>('g[style*="font-family"] text') ?? []];
if (svg && digits.length) {
  const original = digits.map(digit => digit.textContent);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false, attached = false, active = true, elapsed = 0;
  function paint(time: number): void {
    digits.forEach((digit, index) => {
      const wave = Math.round(2.2 * Math.sin(index * .55 - time * 2.4));
      const position = (Math.floor(elapsed * .11 * 255 / 40) + index + wave + binary.length * 100) % binary.length;
      const bit = binary[position];
      digit.textContent = bit;
      digit.setAttribute('fill', bit === '1' ? '#222222' : '#ffffff');
      digit.previousElementSibling?.setAttribute('fill', bit === '1' ? '#f24646' : 'none');
    });
  }
  // Match the Identity binary field, using Signal for the square backgrounds.
  function tick(_time: number, delta: number): void {
    elapsed += delta / 1000;
    paint(elapsed);
  }
  function update(): void {
    const run = active && visible && !document.hidden && !reduced.matches;
    if (run && !attached) { gsap.ticker.add(tick); attached = true; }
    if (!run && attached) { gsap.ticker.remove(tick); attached = false; }
    if (reduced.matches) paint(0);
  }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
  observer.observe(svg);
  const hide = () => { active = false; update(); };
  const show = () => { active = true; update(); };
  reduced.addEventListener('change', update); document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', hide); window.addEventListener('pageshow', show);
  paint(0);
  if (import.meta.hot) import.meta.hot.dispose(() => {
    hide(); observer.disconnect(); reduced.removeEventListener('change', update);
    document.removeEventListener('visibilitychange', update);
    window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', show);
    digits.forEach((digit, index) => { digit.textContent = original[index]; });
  });
}
