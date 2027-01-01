import { Section } from '../archive/section.ts';
import { DocType } from '../documents/doc-type.ts';
import type { DocumentKind } from '../documents/document-kind.ts';
import { Importance, Money, Need } from '../documents/document-kind.ts';
import { placeBySection } from '../documents/placement.ts';
import { clientInvoiceForms, otherInvoiceForm } from '../documents/reading/invoice-forms.ts';
import { ksefForms } from '../documents/reading/ksef-forms.ts';
import { formsYielding } from '../documents/shared-form.ts';
import type { Settings } from '../settings/settings.ts';
import { DUE_DAY } from './due-day.ts';

const INVOICE_FIELDS = {
  needs: [
    Need.Amount,
    Need.Date,
    Need.Party,
  ],
  place: placeBySection,
} as const satisfies Partial<DocumentKind>;

export function invoiceKinds(settings: Settings): DocumentKind[] {
  const forms = [
    ...ksefForms(settings),
    otherInvoiceForm(settings),
  ];
  return [
    {
      ...INVOICE_FIELDS,
      accounting: {
        ledger: Section.Income,
        money: Money.Due,
      },
      forms: [
        ...clientInvoiceForms(settings),
        ...formsYielding(forms, {
          section: Section.Income,
          type: DocType.Invoice,
        }),
      ],
      monthly: {
        dueDay: DUE_DAY,
        importance: Importance.Required,
      },
      section: Section.Income,
      types: [
        DocType.Invoice,
      ],
    },
    {
      ...INVOICE_FIELDS,
      accounting: {
        ledger: Section.Expenses,
        money: Money.Due,
      },
      forms: formsYielding(forms, {
        section: Section.Expenses,
        type: DocType.Invoice,
      }),
      section: Section.Expenses,
      types: [
        DocType.Invoice,
      ],
    },
    // Why: a correction changes an invoice already booked, by an amount a person has to compare.
    {
      ...INVOICE_FIELDS,
      forms: formsYielding(forms, {
        type: DocType.InvoiceCorrection,
      }),
      types: [
        DocType.InvoiceCorrection,
      ],
    },
    // Why: a proforma is an offer and no proof of a cost, so its payment still waits for the invoice;
    // its amount only tells who was paid.
    {
      ...INVOICE_FIELDS,
      accounting: {
        ledger: Section.Expenses,
        money: Money.Quoted,
      },
      forms: formsYielding(forms, {
        type: DocType.Proforma,
      }),
      types: [
        DocType.Proforma,
      ],
    },
  ];
}
