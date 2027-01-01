import { Section } from '../archive/section.ts';
import { DocType } from '../documents/doc-type.ts';
import type { Extraction } from '../documents/document-kind.ts';
import { UNKNOWN_PARTY } from '../documents/document-kind.ts';
import { findCounterparty } from '../reading/find-counterparty.ts';
import { partyName } from '../reading/read-party.ts';
import type { Profile } from '../settings/rules.ts';
import type { Owner } from '../settings/settings.ts';
import type { Invoice } from './invoice.ts';
import { InvoiceSort } from './invoice.ts';

const TYPES: Readonly<Record<InvoiceSort, DocType>> = {
  [InvoiceSort.Correction]: DocType.InvoiceCorrection,
  [InvoiceSort.Invoice]: DocType.Invoice,
  [InvoiceSort.Proforma]: DocType.Proforma,
  [InvoiceSort.Receipt]: DocType.Receipt,
};

// Why: the NIP of a party is certain, while a name may stand anywhere, so the surname is looked for
// only where the seller is named.
const checkIsSale = ({ seller }: Invoice, { nip, surname }: Owner): boolean =>
  seller.nip === undefined
    ? new RegExp(surname, 'i').test(`${seller.name ?? ''} ${seller.text}`)
    : seller.nip === nip;

function findParty(invoice: Invoice, isSale: boolean, { client, vendors }: Profile): string {
  const { buyer, seller, text } = invoice;
  const { name, text: block } = isSale ? buyer : seller;
  const [named] =
    isSale && client
      ? [
          findCounterparty(
            [
              client,
            ],
            text,
          ),
        ]
      : [];
  return (
    named ??
    findCounterparty(vendors, `${name ?? ''} ${block}`) ??
    (name === undefined ? findCounterparty(vendors, text) : partyName(name)) ??
    UNKNOWN_PARTY
  );
}

function doubtsOf({ buyer, doubts = [], seller, sort }: Invoice, { nip }: Owner): string[] {
  const isOfOthers =
    seller.nip !== undefined && buyer.nip !== undefined && seller.nip !== nip && buyer.nip !== nip;
  return [
    ...doubts,
    ...(sort === InvoiceSort.Correction
      ? [
          'it corrects an earlier invoice, compare the amounts by hand',
        ]
      : []),
    ...(isOfOthers
      ? [
          'the JDG is neither its seller nor its buyer',
        ]
      : []),
  ];
}

export function bookInvoice(invoice: Invoice, settings: Profile): Extraction {
  const { amount, currency, date, number, sort } = invoice;
  const isSale = checkIsSale(invoice, settings.owner);
  return {
    amount,
    currency,
    date,
    docType: TYPES[sort],
    doubts: doubtsOf(invoice, settings.owner),
    number,
    party: findParty(invoice, isSale, settings),
    section: isSale ? Section.Income : Section.Expenses,
  };
}
