import { latestComparison } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { initializeApproachMotion } from '../../motion/secondary';
import './style.css';

initializePage('approach');
initializeSecondaryNavigation();

const study = document.querySelector<HTMLElement>('#approach')!;
const pair = latestComparison('Italy food and non-alcoholic beverages', 'annual');

// Keep the one published comparison separate from the illustrative offers.
if (pair) {
  const { previous, current, fraction } = pair;
  const euros = new Intl.NumberFormat('en-US', { style:'currency',currency:'EUR' });
  const percent = new Intl.NumberFormat('en-US',{style:'percent',signDisplay:'exceptZero',minimumFractionDigits:2});
  const rows = [previous,current];
  study.querySelectorAll('[data-year]').forEach((el,i) => el.textContent = rows[i].date);
  study.querySelectorAll('[data-amount]').forEach((el,i) => el.textContent = euros.format(rows[i].number));
  study.querySelector('[data-delta]')!.textContent = percent.format(fraction);
  const source = study.querySelector<HTMLAnchorElement>('[data-source]')!;
  source.href = current.url;
  source.title = current.source;
  study.querySelector<HTMLElement>('.approach-values')!.hidden = false;
}

initializeApproachMotion(study);
