import type { IndexRow } from '../archive/index-row.ts';
import { DocType } from '../documents/doc-type.ts';
import { checkIsXml } from '../text/extension-of.ts';

const checkIsInvoice = ({ docType }: IndexRow): boolean =>
  docType === DocType.Invoice || docType === DocType.InvoiceCorrection;

const checkIsSameInvoice = (one: IndexRow, other: IndexRow): boolean =>
  one.docType === other.docType &&
  one.party === other.party &&
  one.date === other.date &&
  (!one.amount || !other.amount || one.amount === other.amount);

// Why: an invoice of KSeF may be kept both as its XML and as a PDF a person can read; it is one
// invoice, shown as the PDF with the amount of the XML.
export function joinInvoiceCopies(rows: readonly IndexRow[]): IndexRow[] {
  const joined = rows.filter((row) => !checkIsInvoice(row) || !checkIsXml(row));
  for (const xml of rows.filter((row) => checkIsInvoice(row) && checkIsXml(row))) {
    const at = joined.findIndex(
      (row) => checkIsInvoice(row) && !checkIsXml(row) && checkIsSameInvoice(row, xml),
    );
    const pdf = joined[at];
    if (pdf) {
      joined[at] = {
        ...pdf,
        amount: xml.amount,
      };
    } else {
      joined.push(xml);
    }
  }
  return joined;
}
