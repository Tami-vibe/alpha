import './style.css';
import { initializeMathHero } from '../../shared/math-hero';
import { latestComparison, vehicleComparisonUrl, vehicleLabel } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('capabilities');
initializeSecondaryNavigation();
initializeMathHero('capabilities');

const pair = latestComparison('US light vehicle sales', 'monthly');
if (pair) {
  const format = new Intl.DateTimeFormat('en-US', {month:'short', year:'numeric', timeZone:'UTC'});
  const period = (date: string) => format.format(new Date(date + '-01T00:00:00Z'));
  const comparison = document.querySelector<HTMLElement>('#research [data-comparison]')!;
  const { current, previous, fraction } = pair;
  comparison.textContent = `${period(previous.date)} → ${period(current.date)} · ${(fraction*100).toFixed(2)}%\n${vehicleLabel} · ${pair.unit}${current.status === 'estimate' ? ' · Estimate' : ''}\n${current.source}`;
  comparison.hidden = false;
  document.querySelector<HTMLAnchorElement>('#research a')!.href = vehicleComparisonUrl(current.date);
}
