import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('technology');
initializeSecondaryNavigation();

import { initializeSecondaryMotion } from '../../motion/secondary';
initializeSecondaryMotion('technology');

import { initializeTorus } from './torus';
initializeTorus();
