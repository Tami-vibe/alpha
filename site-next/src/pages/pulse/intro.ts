import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './intro.css';

// The public entry has no imports from the data-bearing dashboard or its charts.
initializePage('pulse');
initializeSecondaryNavigation();
