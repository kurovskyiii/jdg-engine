import type { Catalog } from '../documents/catalog.ts';
import { createCatalog } from '../documents/catalog.ts';
import type { Settings } from '../settings/settings.ts';
import { bankKinds } from './bank-kinds.ts';
import { ceidgKinds } from './ceidg-kinds.ts';
import { contractKinds } from './contract-kinds.ts';
import { invoiceKinds } from './invoice-kinds.ts';
import { paymentKinds } from './payment-kinds.ts';
import { taxKinds } from './tax-kinds.ts';
import { zusDeclarationKinds } from './zus-declaration-kinds.ts';
import { zusHolidayKinds } from './zus-holiday-kinds.ts';
import { zusLetterKinds } from './zus-letter-kinds.ts';
import { zusRegistrationKinds } from './zus-registration-kinds.ts';

// Why: what the state prescribes is the same for every owner and comes first; what an owner's own
// parties write follows.
export const buildCatalog = (settings: Settings): Catalog =>
  createCatalog([
    ...zusDeclarationKinds(settings.owner),
    ...zusHolidayKinds,
    ...zusRegistrationKinds,
    ...zusLetterKinds(settings.owner),
    ...taxKinds,
    ...ceidgKinds,
    ...bankKinds,
    ...paymentKinds(settings),
    ...invoiceKinds(settings),
    ...contractKinds(settings),
  ]);
