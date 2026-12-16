import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('capabilities');
initializeSecondaryNavigation();

import { mountBackdrop } from './backdrop';
let disposeBackdrop: (() => void) | undefined;
function mount(): void { disposeBackdrop ??= mountBackdrop(); }
function dispose(): void { disposeBackdrop?.(); disposeBackdrop = undefined; }
window.addEventListener('pagehide', dispose);
window.addEventListener('pageshow', mount);
mount();
if (import.meta.hot) import.meta.hot.dispose(() => {
  dispose();
  window.removeEventListener('pagehide', dispose);
  window.removeEventListener('pageshow', mount);
});
