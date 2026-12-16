import { gsap } from 'gsap';

/** Homepage hero entrance: word choreography, fades, and the globe scaling in. */
export function mountHeroEntrance(hero: HTMLElement, globe: HTMLElement): {
  reveal: () => void;
  dispose: () => void;
} {
  const media = gsap.matchMedia();
  let context: gsap.Context | undefined;
  let ready = false;

  function reveal(): void {
    if (ready) return;
    ready = true;
    context = gsap.context(() => {
      media.add('(prefers-reduced-motion: no-preference)', () => {
        // One section-scoped timeline; the camera stays at its recovered resting pose.
        gsap.timeline({ defaults: { ease: 'expo.out' } })
          .to('[data-fade="eyebrow"]', { opacity: 1, duration: 0.6 }, 0.1)
          .from('.word', {
            yPercent: 100,
            opacity: 0,
            duration: 0.8,
            ease: 'power4.out',
            stagger: 0.06,
          }, 0.15)
          .fromTo('[data-fade="body"], [data-fade="actions"]',
            { opacity: 0, y: 14 },
            { opacity: 1, y: 0, duration: 1, stagger: 0.1 },
            0.6)
          .to('[data-fade="scroll"]', { opacity: 1, duration: 1 }, 1.2)
          .fromTo(globe,
            { opacity: 0, scale: 0.94 },
            { opacity: 1, scale: 1, duration: 1.6, ease: 'power3.out' },
            0.15);
      }, hero);
      media.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(globe, { opacity: 1, scale: 1 });
        gsap.set('[data-fade]', { opacity: 1, y: 0 });
        gsap.set('.word', { opacity: 1, yPercent: 0 });
      }, hero);
    }, hero);
  }

  return {
    reveal,
    dispose() {
      media.revert();
      context?.revert();
    },
  };
}
