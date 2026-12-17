import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('investors');
initializeSecondaryNavigation();

import { attractor } from '../colophon/math-renderers';
import { mountCanvas } from '../colophon/math-lab';
const canvas = document.querySelector<HTMLCanvasElement>('[data-investor-attractor]');
if (canvas) {
  let dispose: (()=>void) | undefined;
  function start() { dispose ??= mountCanvas(canvas!, attractor, -1.4, 30); }
  function stop() { dispose?.(); dispose=undefined; }
  window.addEventListener('pageshow', start);
  window.addEventListener('pagehide', stop);
  start();
  if (import.meta.hot) import.meta.hot.dispose(() => {
    stop();
    window.removeEventListener('pageshow', start);
    window.removeEventListener('pagehide', stop);
  });
}
