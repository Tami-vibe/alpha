/** Native multipage navigation with the original keyboard dismissal behavior. */
export function initializeSecondaryNavigation(): void {
  const button = document.querySelector<HTMLButtonElement>('[aria-controls="mobile-menu"]');
  const menu = document.querySelector<HTMLElement>('#mobile-menu');
  if (!button || !menu) return;
  const events = new AbortController();
  const behindMenu = button.closest('.alpha-header')
    ? [...document.querySelectorAll<HTMLElement>('body > main,body > footer')] : [];
  if (button.closest('.alpha-header')) initializeCorporateMenu(events.signal);
  const desktop = matchMedia('(min-width: 1024px)');
  function setOpen(open: boolean): void {
    menu!.hidden = !open;
    behindMenu.forEach(el => el.inert = open);
    button!.setAttribute('aria-expanded', String(open));
    button!.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (open) menu!.querySelector<HTMLAnchorElement>('a')?.focus();
  }
  button.addEventListener('click', () => setOpen(menu.hidden), { signal: events.signal });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) { setOpen(false); button.focus(); }
  }, { signal: events.signal });
  button.closest('header')!.addEventListener('click', event => {
    if (!menu.hidden && (event.target as Element).closest('a')) setOpen(false);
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

export const hasPulseService = !!document.querySelector('meta[name="pulse-service"][content="same-origin"]');

function initializeCorporateMenu(signal: AbortSignal): void {
  const header = document.querySelector<HTMLElement>('.alpha-header')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  for (const link of header.querySelectorAll<HTMLAnchorElement>('nav a[aria-label]')) {
    const span = link.querySelector('span')!;
    const label = link.getAttribute('aria-label')!;
    let timer = 0;
    function reset() {
      clearInterval(timer);
      span.textContent = label;
      span.style.width = '';
    }
    function decode() {
      reset();
      if (reduced.matches || link.closest('#mobile-menu')) return;
      span.style.width = span.getBoundingClientRect().width + 'px';
      let step = 0;
      timer = window.setInterval(() => {
        if (++step > 4) { reset(); return; }
        const i = Math.floor((label.length - 1) * step / 4);
        span.textContent = label.slice(0,i) + '01/+'[step-1] + label.slice(i+1);
      }, 32);
    }
    link.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') decode(); }, {signal});
    link.addEventListener('focus', decode, {signal});
    signal.addEventListener('abort', reset);
  }
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.alpha-colophon a, .alpha-invitation a')) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (link.hash !== '#alpha-top' && link.href !== location.href) return;
      event.preventDefault();
      header.querySelector<HTMLAnchorElement>('.alpha-lockup')?.focus({preventScroll:true});
      window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'});
    }, {signal});
  }
  if (!hasPulseService) return;
  const links = document.querySelectorAll<HTMLAnchorElement>('[data-session-link],[data-member-cta]');
  let revision = 0;
  function render(member: boolean) {
    for (const link of links) {
      if (link.dataset.sessionLink === 'explore') {
        link.href = member ? '/pulse/#dashboard' : '/pulse/';
        link.textContent = member ? 'Open my dashboard' : 'Explore Pulse';
        continue;
      }
      const login = link.dataset.sessionLink === 'login';
      const route = member ? (login ? 'account' : 'dashboard') : (login ? 'login' : 'register');
      link.href = '/pulse/#' + route;
      link.textContent = member ? (login ? 'Account' : 'My Pulse')
        : login ? 'Log in' : link.hasAttribute('data-member-cta') ? 'Create your free account' : 'Register free';
      link.hidden = false;
    }
  }
  async function refresh() {
    const current = ++revision;
    try {
      const response = await fetch('/api/session', {cache:'no-store', signal});
      if (!response.ok) throw new Error();
      const session = await response.json();
      if (current === revision) render(!!session.user);
    } catch { if (current === revision) render(false); }
  }
  window.addEventListener('alpha-session', event => {
    revision++;
    render(!!(event as CustomEvent).detail.user);
  }, {signal});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); }, {signal});
  window.addEventListener('pageshow', e => { if (e.persisted) void refresh(); }, {signal});
  void refresh();
}
