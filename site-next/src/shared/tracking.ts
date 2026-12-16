/** Site tracking. OFF until launch: nothing loads until the env values below are set at build time.
 *
 * 1. Usage counts (map opens, Directions taps, …): Matomo, self-hosted or Matomo Cloud EU, in cookieless mode,
 *    no user ID, no cross-site data. Configured this way the Garante (Linee guida cookie, 10 June 2021) treats
 *    analytics like technical cookies: no consent banner needed. IP anonymisation (2 bytes) is set on the Matomo server.
 *      VITE_MATOMO_URL=https://analytics.example.it/   VITE_MATOMO_SITE_ID=1
 * 2. Marketing tags (ad pixels): only after an explicit "Accept". Banner rules from the same guidelines:
 *    Accept and Reject equally easy, closing (×) = reject, no pre-ticked boxes, choice kept 6 months,
 *    choice can be changed any time via "Cookie settings" next to the Cookie Policy link. */
const MATOMO = String(import.meta.env?.VITE_MATOMO_URL ?? '');
const SITE = String(import.meta.env?.VITE_MATOMO_SITE_ID ?? '');
const ANALYTICS = /^https:\/\/[^\s"'<>]+\/$/.test(MATOMO) && /^\d+$/.test(SITE);

// ponytail: add each launch pixel here as a loader function (Meta, LinkedIn, Google Ads). Empty = no banner is shown.
const MARKETING_TAGS: (() => void)[] = [];

declare global { interface Window { _paq?: unknown[][] } }

/** Count a usage event. Never pass personal data (no names, emails, business names): area + service only. */
export function track(category: string, action: string, name?: string): void {
  if (ANALYTICS) (window._paq ??= []).push(['trackEvent', category, action, ...(name ? [name] : [])]);
}

function startAnalytics(): void {
  if (!ANALYTICS || document.querySelector('script[data-matomo]')) return;
  (window._paq ??= []).push(['disableCookies'], ['setTrackerUrl', `${MATOMO}matomo.php`], ['setSiteId', SITE], ['trackPageView'], ['enableLinkTracking']);
  const script = Object.assign(document.createElement('script'), { async: true, src: `${MATOMO}matomo.js` });
  script.dataset.matomo = '';
  document.head.append(script);
}

const KEY = 'ad-consent-v1';
const SIX_MONTHS = 182 * 24 * 3600 * 1000;
type Choice = { marketing: boolean; at: string };

export function consentChoice(): Choice | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Choice | null;
    return c && Date.now() - Date.parse(c.at) < SIX_MONTHS ? c : null;
  } catch { return null; }
}

function choose(marketing: boolean): void {
  const before = consentChoice();
  try { localStorage.setItem(KEY, JSON.stringify({ marketing, at: new Date().toISOString() })); } catch { /* private mode: ask again next visit */ }
  document.querySelector('.consent')?.remove();
  if (marketing) MARKETING_TAGS.forEach(load => load());
  else if (before?.marketing) location.reload(); // withdrawal: drop tags already running in this page
}

function showBanner(): void {
  if (document.querySelector('.consent')) return;
  const box = document.createElement('section');
  box.className = 'consent';
  box.setAttribute('aria-label', 'Cookie choice');
  box.innerHTML = `<button type="button" class="consent__close" data-consent="no" aria-label="Close and reject">×</button>
    <p>We use marketing cookies to show our ads to people who visited this site. They are off unless you accept. Usage counts without cookies are always on. <a href="/cookies/">Cookie Policy</a></p>
    <div class="consent__actions"><button type="button" data-consent="no">Reject</button><button type="button" data-consent="yes">Accept</button></div>`;
  box.addEventListener('click', e => { const v = (e.target as HTMLElement).closest<HTMLElement>('[data-consent]')?.dataset.consent; if (v) choose(v === 'yes'); });
  document.body.append(box);
}

export function initTracking(): void {
  startAnalytics();
  if (!MARKETING_TAGS.length) return;
  const choice = consentChoice();
  if (!choice) showBanner(); else if (choice.marketing) MARKETING_TAGS.forEach(load => load());
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="/cookies/"]')) {
    if (link.nextElementSibling?.matches('[data-cookie-settings]')) continue;
    const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cookie settings', className: link.className });
    btn.dataset.cookieSettings = '';
    btn.addEventListener('click', showBanner);
    link.after(btn);
  }
}
