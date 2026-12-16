import { mountTerminalIdentity } from './terminal-identity';
/** Original xie binary-field and feed motion, applied to the preserved six SVG treatments. */
const binaryWords = [...'Alpha Digital Company'].map(character => character.charCodeAt(0).toString(2).padStart(8, '0'));
const binaryField = binaryWords.join('');
const binaryFeed = binaryWords.join(' ') + ' ';
const fieldLeft = 80;

function mountTreatment(svg: SVGSVGElement): () => void {
  const columns = [...svg.querySelectorAll<SVGGElement>('[data-col]')];
  const feed = svg.querySelector<SVGTextElement>('[data-feed]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let previous = 0;
  let offset = 0;
  let visible = false;
  let disposed = false;
  const original = columns.map(column => ({
    rectangle: column.firstElementChild?.getAttribute('fill-opacity'),
    text: column.lastElementChild?.textContent,
    fill: column.lastElementChild?.getAttribute('fill'),
  }));
  const originalX = feed?.getAttribute('x');

  function schedule(): void {
    if (!disposed && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(timestamp: number): void {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const time = reduced.matches ? 0 : timestamp;
    const elapsed = previous ? (time - previous) / 1000 : 0;
    previous = time;
    offset += elapsed * .11 * 255;
    if (columns.length) {
      columns.forEach(column => {
        const index = Number(column.dataset.col ?? 0);
        const wave = Math.round(2.2 * Math.sin(index * .55 - time / 1000 * 2.4));
        const position = (Math.floor(offset / 40) + index + wave + binaryField.length * 100) % binaryField.length;
        const bit = binaryField[position];
        column.firstElementChild?.setAttribute('fill-opacity', (svg.classList.contains('terminal-boolean')||column.hasAttribute('data-static-digit'))?'0':bit === '1' ? '1' : '0');
        const text = column.lastElementChild;
        if (text) { text.textContent = bit; text.setAttribute('fill',column.hasAttribute('data-static-digit')?(svg.dataset.staticColor??'#edca7c'):svg.classList.contains('terminal-boolean')?(svg.dataset.symbol==='█'?'#fff':'#222'):bit === '1' ? '#fff' : '#000'); }
      });
    } else if (feed) {
      const translation = -(offset % (binaryFeed.length * 40));
      feed.setAttribute('x', String(fieldLeft + translation * .1));
    }
    svg.dataset.identityFrames = String(Number(svg.dataset.identityFrames ?? 0) + 1);
    if (!reduced.matches) schedule();
  }
  function wake(): void { cancelAnimationFrame(frame); frame = 0; previous = 0; schedule(); }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
  observer.observe(svg);
  document.addEventListener('visibilitychange', wake);
  reduced.addEventListener('change', wake);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', wake);
    reduced.removeEventListener('change', wake);
    columns.forEach((column, index) => {
      const snapshot = original[index];
      if (snapshot.rectangle != null) column.firstElementChild?.setAttribute('fill-opacity', snapshot.rectangle);
      if (column.lastElementChild) {
        column.lastElementChild.textContent = snapshot.text ?? '';
        if (snapshot.fill != null) column.lastElementChild.setAttribute('fill', snapshot.fill);
      }
    });
    if (feed && originalX != null) feed.setAttribute('x', originalX);
    delete svg.dataset.identityFrames;
  };
}

export function mountIdentity(): () => void {
  const section = document.querySelector('section[aria-labelledby="variants-title"]');
  const disposeTreatments=document.documentElement.dataset.page==='brand-identity'?mountTerminalIdentity():()=>{};
  const cleanup = [...section?.querySelectorAll<SVGSVGElement>('svg') ?? []].filter(svg=>svg.style.display!=='none'&&svg.style.visibility!=='hidden').map(mountTreatment);
  return () => {cleanup.forEach(dispose => dispose());disposeTreatments();};
}
