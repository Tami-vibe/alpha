/** Only explicit geographic navigation reveals the dashboard; filtering never calls this. */
export function revealSelectedGeography(root: HTMLElement): void {
  const heading = root.querySelector<HTMLElement>('.pulse-ops');
  if (!heading) return;
  const blockers = document.querySelectorAll<HTMLElement>('.site-header, .pulse-topbar, .pulse-sidebar__toggle');
  const bottom = Math.max(0, ...Array.from(blockers, element => {
    const rect = element.getBoundingClientRect();
    return rect.height && getComputedStyle(element).display !== 'none' ? rect.bottom : 0;
  }));
  const gap = parseFloat(getComputedStyle(heading).fontSize) || 16;
  window.scrollTo({top: Math.max(0, window.scrollY + heading.getBoundingClientRect().top - bottom - gap),
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
}
