import { latestComparison } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { initializeApproachMotion } from '../../motion/secondary';
import './style.css';

initializePage('approach');
initializeSecondaryNavigation();

const study = document.querySelector<HTMLElement>('#approach')!;
const pair = latestComparison('US light vehicle sales', 'monthly');

// Keep the one published comparison separate from the illustrative offers.
if (pair) {
  const { previous, current, fraction } = pair;
  const vehicles = new Intl.NumberFormat('en-US', { minimumFractionDigits:3, maximumFractionDigits:3 });
  const month = new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
  study.querySelector('[data-unit]')!.textContent = pair.unit;
  const percent = new Intl.NumberFormat('en-US',{style:'percent',signDisplay:'exceptZero',minimumFractionDigits:2});
  const rows = [previous,current];
  study.querySelectorAll('[data-year]').forEach((el,i) => el.textContent = month.format(new Date(rows[i].date + '-01T00:00:00Z')));
  study.querySelectorAll('[data-amount]').forEach((el,i) => el.textContent = vehicles.format(rows[i].number));
  study.querySelector('[data-delta]')!.textContent = percent.format(fraction);
  const source = study.querySelector<HTMLAnchorElement>('[data-source]')!;
  source.href = current.url;
  source.title = current.source;
  study.querySelector<HTMLElement>('.approach-values')!.hidden = false;
}

initializeApproachMotion(study);
