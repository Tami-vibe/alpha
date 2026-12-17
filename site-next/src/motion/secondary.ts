/** Native disclosures stay usable without motion, hover or a scroll controller. */
export function initializeApproachMotion(root: HTMLElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController();
  const options = {signal: events.signal};
  for (const example of Array.from(root.querySelectorAll('details'))) {
    const field = example.querySelector<HTMLElement>('.approach-field')!;
    const answer = example.querySelector<HTMLElement>('.case-answer')!;
    const summary = example.querySelector('summary')!;
    summary.addEventListener('pointermove', event => {
      if (reduced.matches || event.pointerType !== 'mouse' || example.open) return;
      const box = summary.getBoundingClientRect();
      const x = .5 - (event.clientX - box.left) / box.width;
      const y = .5 - (event.clientY - box.top) / box.height;
      field.style.translate = x * 3 + '% ' + y * 3 + '%';
    }, options);
    summary.addEventListener('pointerleave', () => field.style.removeProperty('translate'), options);
    example.addEventListener('toggle', () => {
      if (reduced.matches) return;
      const face = example.open ? answer : field;
      face.animate([{opacity:.15, transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:300,easing:'cubic-bezier(.2,.65,.3,1)'});
    }, options);
  }
  if (import.meta.hot) import.meta.hot.dispose(() => events.abort());
}
