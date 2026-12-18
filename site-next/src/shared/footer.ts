/** Start loading the renderer just before the signature enters view. */
export function initializeFooter(): () => void {
  const canvas = document.querySelector<HTMLCanvasElement>('body > footer .alpha-signature canvas');
  if (!canvas) return () => {};
  let observer: IntersectionObserver | undefined;
  let disposeRenderer: (() => void) | undefined;
  let revision = 0;
  let active = false;
  function mount(): void {
    if (active) return;
    active = true;
    const current = ++revision;
    observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer?.disconnect();
      void import('../effects/footer-wordmark').then(module => {
        if (active && current === revision && !disposeRenderer) {
          disposeRenderer = module.mountFooterWordmark(canvas!);
        }
      }).catch(error => console.error('Footer initialization failed', error));
    }, { rootMargin: '260px' });
    observer.observe(canvas!);
  }
  function unmount(): void {
    active = false; revision++;
    observer?.disconnect(); observer = undefined;
    disposeRenderer?.(); disposeRenderer = undefined;
  }
  window.addEventListener('pagehide', unmount);
  window.addEventListener('pageshow', mount);
  mount();
  return () => {
    unmount();
    window.removeEventListener('pagehide', unmount);
    window.removeEventListener('pageshow', mount);
  };
}
