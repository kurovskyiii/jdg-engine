import { Section } from '../archive/section.ts';
import { DocType } from '../documents/doc-type.ts';
import type { DocumentKind } from '../documents/document-kind.ts';
import { Money, Need } from '../documents/document-kind.ts';
import { placeBySection } from '../documents/placement.ts';

const INVOICE = {
  forms: [],
  needs: [
    Need.Amount,
    Need.Date,
    Need.Party,
  ],
  place: placeBySection,
} as const satisfies Partial<DocumentKind>;

// Why: an offer or a receipt is no proof of a cost, so its payment still waits for the invoice; its
// amount only tells who was paid.
const QUOTED = {
  ...INVOICE,
  accounting: {
    ledger: Section.Expenses,
    money: Money.Quoted,
  },
} as const satisfies Partial<DocumentKind>;

export const invoiceKinds: readonly DocumentKind[] = [
  {
    ...INVOICE,
    accounting: {
      ledger: Section.Income,
      money: Money.Due,
    },
    section: Section.Income,
    types: [
      DocType.Invoice,
    ],
  },
  {
    ...INVOICE,
    accounting: {
      ledger: Section.Expenses,
      money: Money.Due,
    },
    section: Section.Expenses,
    types: [
      DocType.Invoice,
    ],
  },
  ...[
    Section.Income,
    Section.Expenses,
  ].map(
    (ledger): DocumentKind => ({
      ...INVOICE,
      accounting: {
        ledger,
        money: Money.Corrected,
      },
      section: ledger,
      types: [
        DocType.InvoiceCorrection,
      ],
    }),
  ),
  {
    ...QUOTED,
    types: [
      DocType.Proforma,
    ],
  },
  {
    ...QUOTED,
    types: [
      DocType.Receipt,
    ],
  },
];
