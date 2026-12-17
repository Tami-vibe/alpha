import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { initializeSecondaryMotion } from '../../motion/secondary';
import { initializeTorus } from './torus';
import './style.css';

initializePage('technology');
initializeSecondaryNavigation();
initializeSecondaryMotion('technology');

const stage = document.querySelector<HTMLElement>('.tech-stage')!;
const tabs = [...stage.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const caption = stage.querySelector('.tech-object figcaption span')!;
const events = new AbortController();
function selectLayer(selected: number) {
  tabs.forEach((tab,i) => {
    tab.setAttribute('aria-selected', String(i === selected));
    tab.tabIndex = i === selected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')!)!.hidden = i !== selected;
  });
  stage.dataset.layer = String(selected + 1);
  caption.textContent = tabs[selected].textContent!.replace(/^(\d+)/, '$1 / ');
  stage.dispatchEvent(new Event('layerchange'));
}
tabs.forEach((tab,i) => {
  tab.addEventListener('click', () => selectLayer(i), events);
  tab.addEventListener('keydown', event => {
    const next: Record<string,number> = {
      ArrowRight: (i+1)%tabs.length, ArrowLeft: (i+tabs.length-1)%tabs.length, Home: 0, End: tabs.length-1,
    };
    if (!Object.hasOwn(next,event.key)) return;
    event.preventDefault();
    const index = next[event.key];
    selectLayer(index);
    tabs[index].focus();
  },events);
});
if (import.meta.hot) import.meta.hot.dispose(() => events.abort());
initializeTorus();
