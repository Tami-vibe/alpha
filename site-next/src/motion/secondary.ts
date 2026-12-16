import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/** Original g4, lx, wD and _D timelines, scoped to their migrated documents. */
export function initializeSecondaryMotion(page: 'technology' | 'approach'): void {
  gsap.registerPlugin(ScrollTrigger);
  let media: gsap.MatchMedia | undefined;
  function mount(): void {
    if (media) return;
    media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      if (page === 'technology') {
        const panels = [...document.querySelectorAll<HTMLElement>('#engineering [data-panel]')];
        const root = panels[0]?.parentElement?.parentElement;
        if (root) {
          gsap.set(root.querySelectorAll('[data-draw]'), { strokeDasharray: 1, strokeDashoffset: 1 });
          gsap.set(root.querySelectorAll('[data-pop]'), { opacity: 0, y: 6 });
          gsap.set(root.querySelectorAll('[data-cell]'), { opacity: 0 });
          gsap.set(root.querySelectorAll('[data-link] > span'), { scaleX: 0, scaleY: 0 });
          const timeline = gsap.timeline({ defaults: { ease: 'power3.out' },
            scrollTrigger: { trigger: root, start: 'top 78%', once: true } });
          const links = root.querySelectorAll('[data-link] > span');
          panels.forEach((panel, index) => {
            const start = index * .55;
            const paths = panel.querySelectorAll('[data-draw]');
            const pops = panel.querySelectorAll('[data-pop]');
            const cells = panel.querySelectorAll('[data-cell]');
            if (paths.length) timeline.to(paths, { strokeDashoffset: 0, duration: .9, stagger: .06 }, start);
            if (pops.length) timeline.to(pops, { opacity: (_index, target) => target.getAttribute('opacity') ?? 1,
              y: 0, duration: .6, stagger: .05 }, start + .2);
            if (cells.length) timeline.to(cells, { opacity: (_index, target) => Number(target.getAttribute('data-o')),
              duration: .5, stagger: { each: .012, grid: [10, 16], from: 'start', axis: 'x' } }, start);
            if (links[index]) timeline.to(links[index], { scaleX: 1, scaleY: 1, duration: .5 }, start + .45);
          });
        }
      } else {
        const fill = document.querySelector<HTMLElement>('#approach [data-fill]');
        const progressRoot = fill?.parentElement?.parentElement;
        if (fill && progressRoot) gsap.fromTo(fill, { scaleX: 0 }, { scaleX: 1, ease: 'none',
          scrollTrigger: { trigger: progressRoot, start: 'top 70%', end: 'bottom 60%', scrub: true } });
        for (const svg of document.querySelectorAll<SVGSVGElement>('main svg[viewBox="0 0 200 120"]')) {
          const timeline = gsap.timeline({ defaults: { ease: 'none' },
            scrollTrigger: { trigger: svg, start: 'top 85%', end: 'top 35%', scrub: true } });
          timeline.fromTo(svg.querySelectorAll('path'), { strokeDashoffset: 1 }, { strokeDashoffset: 0 });
          timeline.fromTo(svg.querySelectorAll('circle'), { scale: 0 }, { scale: 1, stagger: .12 }, 0);
        }
        const colors = ['#f4f4f5', '#fafafa', '#f0f1f3', '#fde4e4'];
        document.querySelectorAll<HTMLElement>('#approach ol > li > div').forEach((stage, index) => {
          const timeline = gsap.timeline({ defaults: { ease: 'none', immediateRender: false },
            scrollTrigger: { trigger: stage, start: 'top center', end: 'bottom center', scrub: true } });
          timeline.fromTo(document.documentElement, { backgroundColor: '#faf8f3' }, { backgroundColor: colors[index] });
          timeline.fromTo(document.documentElement, { backgroundColor: colors[index] }, { backgroundColor: '#faf8f3' });
        });
      }
    });
    ScrollTrigger.refresh();
  }
  function dispose(): void { media?.revert(); media = undefined; }
  window.addEventListener('pagehide', dispose);
  window.addEventListener('pageshow', mount);
  mount();
  if (import.meta.hot) import.meta.hot.dispose(() => {
    dispose(); window.removeEventListener('pagehide', dispose); window.removeEventListener('pageshow', mount);
  });
}
