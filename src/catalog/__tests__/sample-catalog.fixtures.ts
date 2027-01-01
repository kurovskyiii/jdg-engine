import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { buildCatalog } from '../build-catalog.ts';

export const SAMPLE_CATALOG = buildCatalog(SAMPLE_SETTINGS);
