import { vehicleComparisonUrl, latestComparison, vehicleLabel, vehicleCoverage, vehicleRate } from '../pulse/public-series';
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
  study.querySelector<HTMLAnchorElement>('#market-example a')!.href = vehicleComparisonUrl(current.date);
  const vehicles = new Intl.NumberFormat('en-US', { minimumFractionDigits:3, maximumFractionDigits:3 });
  const month = new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
  study.querySelector('[data-series]')!.textContent = vehicleLabel;
  study.querySelector('[data-coverage]')!.textContent = vehicleCoverage;
  study.querySelector('[data-rate]')!.textContent = vehicleRate;
  study.querySelector('[data-unit]')!.textContent = pair.unit + (current.status === 'estimate' ? ' · Estimate' : '');
  const percent = new Intl.NumberFormat('en-US',{style:'percent',signDisplay:'exceptZero',minimumFractionDigits:2});
  const rows = [previous,current];
  study.querySelectorAll('[data-year]').forEach((el,i) => el.textContent = month.format(new Date(rows[i].date + '-01T00:00:00Z')));
  study.querySelectorAll('[data-amount]').forEach((el,i) => el.textContent = vehicles.format(rows[i].number));
  study.querySelector('[data-delta]')!.textContent = percent.format(fraction);
  study.querySelector('[data-source]')!.textContent = current.source;
  study.querySelector<HTMLElement>('.approach-values')!.hidden = false;
}

initializeApproachMotion(study);
