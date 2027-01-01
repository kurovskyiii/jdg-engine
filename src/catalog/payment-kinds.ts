import { Section } from '../archive/section.ts';
import { DocType } from '../documents/doc-type.ts';
import type { DocumentKind } from '../documents/document-kind.ts';
import { Importance, Money, Need } from '../documents/document-kind.ts';
import { placeBySection } from '../documents/placement.ts';
import { labelledTransferForms } from '../documents/reading/labelled-transfer.ts';
import { transferForms } from '../documents/reading/transfer-forms.ts';
import { formsYielding } from '../documents/shared-form.ts';
import type { Settings } from '../settings/settings.ts';
import { DUE_DAY } from './due-day.ts';

interface Payment {
  readonly money?: Money;
  readonly party?: string;
  readonly section: Section;
  readonly type: DocType;
}

const PAYMENTS: readonly Payment[] = [
  {
    money: Money.Paid,
    party: 'ZUS',
    section: Section.Zus,
    type: DocType.Payment,
  },
  {
    money: Money.Paid,
    party: 'US',
    section: Section.Pit,
    type: DocType.PitPayment,
  },
  // Why: another tax paid to the same account settles no PIT-5, so it counts for nothing here.
  {
    party: 'US',
    section: Section.Pit,
    type: DocType.TaxPayment,
  },
  {
    money: Money.Returned,
    section: Section.Zus,
    type: DocType.Refund,
  },
  {
    money: Money.Returned,
    section: Section.Pit,
    type: DocType.Refund,
  },
  {
    money: Money.Paid,
    section: Section.Income,
    type: DocType.Payment,
  },
  {
    money: Money.Paid,
    section: Section.Expenses,
    type: DocType.Payment,
  },
];

// Why: one confirmation of a bank may be any of these payments, and what it pays tells which.
export function paymentKinds(settings: Settings): DocumentKind[] {
  const forms = [
    ...transferForms(settings),
    ...labelledTransferForms,
  ];
  return PAYMENTS.map(({ money, party, section, type }) => ({
    ...(money === undefined
      ? {}
      : {
          accounting: {
            ledger: section,
            money,
          },
        }),
    forms: formsYielding(forms, {
      section,
      type,
    }),
    ...(money === Money.Paid && section !== Section.Expenses
      ? {
          monthly: {
            dueDay: DUE_DAY,
            importance: Importance.Required,
          },
        }
      : {}),
    needs: [
      Need.Amount,
      Need.Date,
    ],
    ...(party === undefined
      ? {}
      : {
          party,
        }),
    place: placeBySection,
    section,
    types: [
      type,
    ],
  }));
}
