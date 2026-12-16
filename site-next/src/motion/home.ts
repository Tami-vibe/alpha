import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createMotionSystem } from './controller';

/** Original Ft/SO/dh choreography, scoped to sections outside the existing hero. */
export function mountSectionMotion(): () => void {
  gsap.registerPlugin(ScrollTrigger);
  const root = document.querySelector<HTMLElement>('main');
  if (!root) return () => {};
  const media = gsap.matchMedia();
  const shared = createMotionSystem(root, { gsap, ScrollTrigger });
  media.add('(prefers-reduced-motion: no-preference)', context => {
    for (const section of root.querySelectorAll<HTMLElement>('section[id]:not(#top)')) {
      const lines = section.querySelectorAll<HTMLElement>('.reveal-line > span');
      if (lines.length) {
        gsap.set(lines, { yPercent: 100 });
        gsap.to(lines, { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: .09,
          scrollTrigger: { trigger: lines[0], start: 'top 88%', once: true } });
      }
      const reveals = section.querySelectorAll<HTMLElement>('[data-reveal]');
      if (reveals.length) {
        gsap.set(reveals, { opacity: 0, y: 18 });
        ScrollTrigger.batch(Array.from(reveals), { start: 'top 90%', once: true,
          onEnter: batch => { context.add(() => { gsap.to(batch, { opacity: 1, y: 0, duration: 1,
            ease: 'power3.out', stagger: .09, overwrite: true }); }); } });
      }
      for (const svg of section.querySelectorAll<SVGSVGElement>('svg')) {
        const pixels = svg.querySelectorAll('[data-px]');
        if (pixels.length) gsap.fromTo(pixels, { opacity: 0 }, { opacity: 1,
          duration: .5, stagger: .02, ease: 'power2.out',
          scrollTrigger: { trigger: svg, start: 'top 85%', once: true } });
        // The original capability SO icons carry normalized pathLength=1.
        if (section.id === 'build') {
          const paths = svg.querySelectorAll('path[pathLength="1"]');
          if (paths.length) gsap.fromTo(paths, { strokeDasharray: 1, strokeDashoffset: 1 },
            { strokeDashoffset: 0, duration: 1.6, ease: 'power3.out',
              scrollTrigger: { trigger: svg, start: 'top 85%' } });
        }
      }
    }
  }, root);
  ScrollTrigger.refresh();
  return () => { media.revert(); shared.destroy(); };
}
