import { pixelIconMarkup } from '../icons/geometry';
/** Native multipage navigation with the original keyboard dismissal behavior. */
export function initializeSecondaryNavigation(): void {
  const button = document.querySelector<HTMLButtonElement>('[aria-controls="mobile-menu"]');
  const menu = document.querySelector<HTMLElement>('#mobile-menu');
  if (!button || !menu) return;
  const events = new AbortController();
  const closedIcon = button.innerHTML;
  const desktop = matchMedia('(min-width: 1024px)');
  function setOpen(open: boolean): void {
    menu!.hidden = !open;
    button!.setAttribute('aria-expanded', String(open));
    button!.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    button!.innerHTML = open
      ? pixelIconMarkup('runtime-close').replace('<svg', '<svg class="size-7" width="24" height="24"')
      : closedIcon;
    if (open) menu!.querySelector<HTMLAnchorElement>('a')?.focus();
  }
  button.addEventListener('click', () => setOpen(menu.hidden), { signal: events.signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) { setOpen(false); button.focus(); }
  }, { signal: events.signal });
  menu.addEventListener('click', event => {
    if ((event.target as Element).closest('a')) setOpen(false);
  }, { signal: events.signal });
  const closeOnDesktop = (): void => {
    if (!desktop.matches || menu!.hidden) return;
    const focusInMenu = menu!.contains(document.activeElement);
    setOpen(false);
    if (focusInMenu) document.querySelector<HTMLAnchorElement>('header nav[aria-label="Main"] a')?.focus();
  };
  desktop.addEventListener('change', closeOnDesktop, { signal: events.signal });
  closeOnDesktop();
  if (import.meta.hot) import.meta.hot.dispose(() => {
    events.abort();
    setOpen(false);
  });
}
