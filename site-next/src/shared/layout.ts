import { applyIconGeometry } from '../icons/runtime';
/// <reference types="vite/client" />
import { initializeFooter } from './footer';
import { initTracking } from './tracking';
import '../styles/base.css';
import '../typography/typography.css';
import '../styles/layout.css';

export type Page = 'home' | 'capabilities' | 'alpha' | 'colophon' | 'technology' | 'approach' | 'pulse' | 'contact' | 'institutions' | 'data-security' | 'accessibility' | 'privacy' | 'cookies' | 'products' | 'billing' | 'investors' | 'brand-identity' | 'credits';
let disposeFooter: (() => void) | undefined;
if (import.meta.hot) import.meta.hot.dispose(() => disposeFooter?.());

export function initializePage(page: Page): void {
  document.documentElement.dataset.page = page;
  if (!document.querySelector('main')) throw new Error('Missing main landmark');
  applyIconGeometry();
  disposeFooter?.();
  disposeFooter = initializeFooter();
  initTracking();
}
