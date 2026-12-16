/// <reference types="vite/client" />
/** Official Lucide outline icons; imported individually from the existing package. */
import basket from 'lucide-static/icons/shopping-basket.svg?raw';
import bolt from 'lucide-static/icons/zap.svg?raw';
import fuel from 'lucide-static/icons/fuel.svg?raw';
import water from 'lucide-static/icons/droplets.svg?raw';
import car from 'lucide-static/icons/car.svg?raw';
import building from 'lucide-static/icons/building-2.svg?raw';
import plane from 'lucide-static/icons/plane.svg?raw';
import fork from 'lucide-static/icons/utensils.svg?raw';
import shirt from 'lucide-static/icons/shirt.svg?raw';
import crown from 'lucide-static/icons/crown.svg?raw';
import users from 'lucide-static/icons/users.svg?raw';
import dashboard from 'lucide-static/icons/layout-dashboard.svg?raw';
import book from 'lucide-static/icons/book-open.svg?raw';
import sun from 'lucide-static/icons/sun.svg?raw';
import moon from 'lucide-static/icons/moon.svg?raw';
import earth from 'lucide-static/icons/earth.svg?raw';

function icon(svg: string): string {
  return svg.replace('<svg', '<svg aria-hidden="true" focusable="false"')
    .replace('class="', 'class="pulse-card__icon-svg ');
}

export const PULSE_ICONS: Record<string, string> = {
  earth: icon(earth),
  basket: icon(basket),
  bolt: icon(bolt),
  fuel: icon(fuel),
  water: icon(water),
  car: icon(car),
  building: icon(building),
  plane: icon(plane),
  fork: icon(fork),
  shirt: icon(shirt),
  crown: icon(crown),
  users: icon(users),
  dashboard: icon(dashboard),
  book: icon(book),
  sun: icon(sun),
  moon: icon(moon),
};

/** lipis/flag-icons (MIT), 4:3 SVG assets; no OS-dependent flag glyphs. */
const flagAssets = import.meta.glob('../../../node_modules/flag-icons/flags/4x3/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export function renderFlag(code?: string): string {
  const iso = code?.toLowerCase();
  if (!iso || !/^[a-z]{2}$/.test(iso)) return '';
  const src = flagAssets[`../../../node_modules/flag-icons/flags/4x3/${iso}.svg`];
  return src ? `<img class="pulse-svg-flag" src="${src}" width="24" height="18" alt="" aria-hidden="true" loading="lazy">` : '';
}

export { default as FLAG_LICENSE } from '../../../node_modules/flag-icons/LICENSE?raw';
