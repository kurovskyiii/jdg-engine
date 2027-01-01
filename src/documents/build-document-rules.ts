import type { Settings } from '../settings/settings.ts';
import type { DocumentRule } from './document-rule.ts';
import { bankDetailsRule, bankPaymentRules } from './rules/bank-rules.ts';
import { ceidgRules } from './rules/ceidg-rules.ts';
import { contractRules } from './rules/contract-rules.ts';
import { clientInvoiceRules, otherInvoiceRule } from './rules/invoice-rules.ts';
import { ksefRules } from './rules/ksef-rules.ts';
import { publicPaymentRules } from './rules/public-payment-rule.ts';
import { taxRules } from './rules/tax-rules.ts';
import { zusDeclarationRules } from './rules/zus-declaration-rules.ts';
import { zusHolidayRules } from './rules/zus-holiday-rules.ts';
import { zusLetterRules } from './rules/zus-letter-rules.ts';
import { zusRegistrationRules } from './rules/zus-registration-rules.ts';

// Why: the first rule that matches a document wins, so a specific rule stands before a general one.
export const buildDocumentRules = (settings: Settings): readonly DocumentRule[] => [
  ...zusDeclarationRules(settings.owner),
  ...zusHolidayRules,
  ...zusRegistrationRules,
  ...zusLetterRules(settings.owner),
  ...taxRules,
  ...ceidgRules,
  bankDetailsRule,
  ...clientInvoiceRules(settings),
  ...ksefRules(settings),
  ...contractRules(settings),
  ...bankPaymentRules(settings),
  ...publicPaymentRules,
  otherInvoiceRule(settings),
];
