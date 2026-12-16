import { mountLamed } from '../colophon/lamed';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { mountIdentity } from '../colophon/identity';
import '../colophon/style.css';

initializePage('brand-identity');
initializeSecondaryNavigation();
let disposeLamed: (() => void) | undefined;
let cleanup: (() => void) | undefined;
function mount(): void { cleanup ??= mountIdentity(); disposeLamed ??= mountLamed(); }
function dispose(): void { cleanup?.(); cleanup = undefined; disposeLamed?.(); disposeLamed = undefined; }
window.addEventListener('pageshow', mount);
window.addEventListener('pagehide', dispose);
mount();
if (import.meta.hot) import.meta.hot.dispose(() => {
  dispose();
  window.removeEventListener('pageshow', mount);
  window.removeEventListener('pagehide', dispose);
});

import { mountIconLibrary } from '../../icons/library';
const disposeIconLibrary = mountIconLibrary();
if (import.meta.hot) import.meta.hot.dispose(disposeIconLibrary);

import { mountColorLibrary } from '../../colors/library';
const disposeColorLibrary = mountColorLibrary();
if (import.meta.hot) import.meta.hot.dispose(disposeColorLibrary);

import { mountTypography } from '../../typography/studio';
const disposeTypography = mountTypography();
if (import.meta.hot) import.meta.hot.dispose(disposeTypography);
