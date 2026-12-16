/**
 * Minimal inline SVG country flags.
 *
 * Small, unified 20x14 viewBox, matching stroke-less pixel aesthetic of the site.
 * Keyed by hub code (as defined in HUBS of cinematic-globe.ts) and by ISO-2
 * country code for direct use in scene labels.
 */

const FLAG_WRAP = (body: string): string =>
  `<svg class="hero-flag" viewBox="0 0 20 14" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;

/* USA — simplified, 7 stripes + canton */
const US = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect y="2" width="20" height="2" fill="#b22234"/>
  <rect y="6" width="20" height="2" fill="#b22234"/>
  <rect y="10" width="20" height="2" fill="#b22234"/>
  <rect y="0" width="20" height="2" fill="#b22234"/>
  <rect width="8" height="6" fill="#3c3b6e"/>
`);

/* Canada — red/white/red with simplified maple stripe */
const CA = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="5" height="14" fill="#d52b1e"/>
  <rect x="15" width="5" height="14" fill="#d52b1e"/>
  <polygon points="10,4 11,6 13,6 11.5,7.5 12,10 10,8.5 8,10 8.5,7.5 7,6 9,6" fill="#d52b1e"/>
`);

/* European Union — blue with simplified star ring hint */
const EU = FLAG_WRAP(`
  <rect width="20" height="14" fill="#003399"/>
  <circle cx="10" cy="7" r="3.5" fill="none" stroke="#ffcc00" stroke-width=".8" stroke-dasharray="1 .6"/>
`);

/* UK */
const GB = FLAG_WRAP(`
  <rect width="20" height="14" fill="#012169"/>
  <path d="M0 0L20 14M20 0L0 14" stroke="#fff" stroke-width="2.4"/>
  <path d="M0 0L20 14M20 0L0 14" stroke="#c8102e" stroke-width="1" stroke-dasharray="10 0"/>
  <path d="M10 0V14M0 7H20" stroke="#fff" stroke-width="3.6"/>
  <path d="M10 0V14M0 7H20" stroke="#c8102e" stroke-width="2"/>
`);

/* China */
const CN = FLAG_WRAP(`
  <rect width="20" height="14" fill="#ee1c25"/>
  <polygon points="4,3 4.6,4.4 6,4.4 4.9,5.3 5.4,6.7 4,5.9 2.6,6.7 3.1,5.3 2,4.4 3.4,4.4" fill="#ffde00"/>
  <circle cx="7.5" cy="2.5" r=".5" fill="#ffde00"/>
  <circle cx="8.5" cy="4" r=".5" fill="#ffde00"/>
  <circle cx="8.5" cy="6" r=".5" fill="#ffde00"/>
  <circle cx="7.5" cy="7.5" r=".5" fill="#ffde00"/>
`);

/* Japan */
const JP = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <circle cx="10" cy="7" r="4.2" fill="#bc002d"/>
`);

/* Italy */
const IT = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="6.67" height="14" fill="#009246"/>
  <rect x="13.33" width="6.67" height="14" fill="#ce2b37"/>
`);

/* Brazil */
const BR = FLAG_WRAP(`
  <rect width="20" height="14" fill="#009c3b"/>
  <polygon points="10,2 18,7 10,12 2,7" fill="#ffdf00"/>
  <circle cx="10" cy="7" r="2.5" fill="#002776"/>
`);

/* Nigeria */
const NG = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="6.67" height="14" fill="#008751"/>
  <rect x="13.33" width="6.67" height="14" fill="#008751"/>
`);

/* South Africa — simplified */
const ZA = FLAG_WRAP(`
  <rect width="20" height="14" fill="#007a4d"/>
  <polygon points="0,0 20,0 20,4 5,7 20,10 20,14 0,14" fill="#000"/>
  <polygon points="0,0 20,0 20,2 7,7 20,12 20,14 0,14" fill="#fff"/>
  <polygon points="0,0 15,0 5,7 15,14 0,14" fill="#de3831"/>
  <polygon points="0,2 10,7 0,12" fill="#002395"/>
`);

/* Israel */
const IL = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect y="2" width="20" height="1.5" fill="#0038b8"/>
  <rect y="10.5" width="20" height="1.5" fill="#0038b8"/>
  <polygon points="10,4.5 11.3,6.8 14,6.8 11.85,8.2 12.7,10.7 10,9.2 7.3,10.7 8.15,8.2 6,6.8 8.7,6.8" stroke="#0038b8" stroke-width=".7" fill="none"/>
`);

/* UAE (Dubai) */
const AE = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="5" height="14" fill="#ff0000"/>
  <rect x="5" width="15" height="4.67" fill="#00732f"/>
  <rect x="5" y="9.33" width="15" height="4.67" fill="#000"/>
`);

/* India */
const IN = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="20" height="4.67" fill="#ff9933"/>
  <rect y="9.33" width="20" height="4.67" fill="#138808"/>
  <circle cx="10" cy="7" r="1.6" fill="none" stroke="#000080" stroke-width=".4"/>
`);

/* Singapore */
const SG = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="20" height="7" fill="#ed2939"/>
  <circle cx="5.5" cy="3.5" r="2.2" fill="#fff"/>
  <circle cx="6.5" cy="3.5" r="2.2" fill="#ed2939"/>
`);

/* Australia */
const AU = FLAG_WRAP(`
  <rect width="20" height="14" fill="#012169"/>
  <rect width="10" height="7" fill="#012169"/>
  <path d="M0 0L10 7M10 0L0 7" stroke="#fff" stroke-width="1.4"/>
  <path d="M5 0V7M0 3.5H10" stroke="#fff" stroke-width="2"/>
  <path d="M5 0V7M0 3.5H10" stroke="#c8102e" stroke-width="1"/>
  <polygon points="15,10 15.5,11 16.5,11 15.75,11.75 16,13 15,12.25 14,13 14.25,11.75 13.5,11 14.5,11" fill="#fff"/>
`);

/* Russia */
const RU = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect y="4.67" width="20" height="4.67" fill="#0039a6"/>
  <rect y="9.33" width="20" height="4.67" fill="#d52b1e"/>
`);

/* Mexico */
const MX = FLAG_WRAP(`
  <rect width="20" height="14" fill="#fff"/>
  <rect width="6.67" height="14" fill="#006847"/>
  <rect x="13.33" width="6.67" height="14" fill="#ce1126"/>
`);

/* Globe / Worldwide — no country */
const WORLD = FLAG_WRAP(`
  <circle cx="10" cy="7" r="6" fill="none" stroke="currentColor" stroke-width=".7"/>
  <path d="M4 7h12M10 1v12" stroke="currentColor" stroke-width=".5"/>
  <ellipse cx="10" cy="7" rx="3" ry="6" fill="none" stroke="currentColor" stroke-width=".5"/>
`);

export const FLAGS: Record<string, string> = {
  US, CA, EU, GB, CN, JP, IT, BR, NG, ZA, IL, AE, IN, SG, AU, RU, MX, WORLD,
};

/** Map hub code (from cinematic-globe HUBS) → country code. */
const HUB_TO_COUNTRY: Record<string, string> = {
  ny: 'US', sf: 'US',
  sp: 'BR',
  ln: 'GB',
  ml: 'IT',
  la: 'NG',
  jb: 'ZA',
  ta: 'IL',
  db: 'AE',
  mb: 'IN',
  sg: 'SG',
  tk: 'JP',
  sy: 'AU',
  ms: 'RU',
};

/** Keyword scan of scene title → country code (fallback when no hub info). */
const KEYWORD_TO_COUNTRY: Array<[RegExp, string]> = [
  [/chinese|china/i, 'CN'],
  [/japan/i, 'JP'],
  [/american|usa|\bus\b/i, 'US'],
  [/canad/i, 'CA'],
  [/european|\beu\b|europ/i, 'EU'],
  [/brazil/i, 'BR'],
  [/mexic/i, 'MX'],
  [/india/i, 'IN'],
  [/singapore/i, 'SG'],
  [/austral/i, 'AU'],
  [/russia/i, 'RU'],
  [/dubai|uae|emirate/i, 'AE'],
  [/israel|tel aviv/i, 'IL'],
  [/nigeria|lagos/i, 'NG'],
  [/south africa|johannesburg/i, 'ZA'],
  [/italy|milan/i, 'IT'],
  [/london|\buk\b|britain/i, 'GB'],
  [/latin america|latam/i, 'BR'],
  [/world|global/i, 'WORLD'],
];

/** Resolve a scene title + active hub to the best-matching flag SVG. */
export function flagFor(title: string, activeHub?: string): string {
  if (activeHub && HUB_TO_COUNTRY[activeHub]) return FLAGS[HUB_TO_COUNTRY[activeHub]];
  for (const [pattern, code] of KEYWORD_TO_COUNTRY) {
    if (pattern.test(title)) return FLAGS[code] ?? FLAGS.WORLD;
  }
  return FLAGS.WORLD;
}
