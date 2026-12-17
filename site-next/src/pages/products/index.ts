import { publicSeries as series } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './style.css';

initializePage('products');
initializeSecondaryNavigation();

const readout = document.querySelector<HTMLElement>('.product-readout')!;
const [prev,next] = readout.querySelectorAll('button');
let index = 0;
function show(i:number) {
  index = (i + series.length) % series.length;
  const { name, unit, values } = series[index];
  const last = values[values.length-1];
  const source = readout.querySelector('a')!;
  readout.querySelector('[data-position]')!.textContent = [index+1, series.length].map(n => String(n).padStart(2,'0')).join(' / ');
  readout.querySelector('h3')!.textContent = name;
  source.textContent = last.source;
  source.removeAttribute('href');
  readout.querySelector('strong')!.textContent = last.number.toLocaleString('en-US',{maximumFractionDigits:3});
  readout.querySelector('p')!.textContent = unit + ' · ' + last.date + (last.status === 'estimate' ? ' · estimate' : '');
  readout.hidden = false;
}
prev.onclick = () => show(index-1);
next.onclick = () => show(index+1);
show(0);
