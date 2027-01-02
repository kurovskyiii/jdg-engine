import { ArchiveRoot } from '../archive/archive-layout.ts';
import { Section } from '../archive/section.ts';
import { DocType } from '../documents/doc-type.ts';
import type { DocumentKind } from '../documents/document-kind.ts';
import { Money, Need } from '../documents/document-kind.ts';
import { placeBySection, placeInFolder } from '../documents/placement.ts';

const PAYMENT = {
  forms: [],
  needs: [
    Need.Amount,
    Need.Date,
  ],
  place: placeBySection,
} as const satisfies Partial<DocumentKind>;

const countedIn = (
  ledger: Section,
  money: Money,
): Pick<DocumentKind, 'accounting' | 'section'> => ({
  accounting: {
    ledger,
    money,
  },
  section: ledger,
});

export const paymentKinds: readonly DocumentKind[] = [
  {
    ...PAYMENT,
    ...countedIn(Section.Zus, Money.Paid),
    types: [
      DocType.Payment,
    ],
  },
  {
    ...PAYMENT,
    ...countedIn(Section.Pit, Money.Paid),
    types: [
      DocType.PitPayment,
    ],
  },
  {
    ...PAYMENT,
    ...countedIn(Section.Income, Money.Paid),
    types: [
      DocType.Payment,
    ],
  },
  {
    ...PAYMENT,
    ...countedIn(Section.Expenses, Money.Paid),
    types: [
      DocType.Payment,
    ],
  },
  {
    ...PAYMENT,
    ...countedIn(Section.Zus, Money.Returned),
    types: [
      DocType.Refund,
    ],
  },
  {
    ...PAYMENT,
    ...countedIn(Section.Pit, Money.Returned),
    types: [
      DocType.Refund,
    ],
  },
  // Why: another tax paid to the same account settles no PIT-5, so it counts for nothing here.
  {
    ...PAYMENT,
    section: Section.Pit,
    types: [
      DocType.TaxPayment,
    ],
  },
  // Why: money moved between two accounts of the owner is neither earned nor spent.
  {
    ...PAYMENT,
    party: 'JDG',
    place: placeInFolder(`${ArchiveRoot.Company}/Bank`),
    types: [
      DocType.OwnTransfer,
    ],
  },
];
