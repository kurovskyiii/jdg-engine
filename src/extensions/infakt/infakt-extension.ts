import { FolderPath } from '../../archive/archive-layout.ts';
import { Section } from '../../archive/section.ts';
import { Variant } from '../../archive/variant.ts';
import type { Extension } from '../../books/extension.ts';
import type { InvoiceReader } from '../../books/invoice.ts';
import { InvoiceSort } from '../../books/invoice.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { DocType } from '../../documents/doc-type.ts';
import type { SharedForm } from '../../documents/document-kind.ts';
import { Certainty } from '../../documents/document-kind.ts';
import { draGroup } from '../../documents/group-key.ts';
import { placeInFolder } from '../../documents/placement.ts';
import { readDueDate } from '../../reading/invoice-labels.ts';
import { partyBlock, Role, readParty } from '../../reading/read-party.ts';
import type { Owner, Settings } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';

// Why: the draft of a DRA that InFakt prints is not the declaration ZUS took, so it is kept aside.
const infaktCopy = (owner: Owner): SharedForm => ({
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const id = /^6 (\d\d) (\d\d)(20\d\d)/.exec(text);
    return {
      docType: DocType.Dra,
      key: id?.[1],
      period: id ? `${id[3]}-${id[2]}` : undefined,
      section: Section.Zus,
      variant: Variant.InFaktCopy,
    };
  },
  group: draGroup,
  id: 'ZUS_DRA_INFAKT_COPY',
  isSecondary: true,
  place: placeInFolder(FolderPath.Duplicates),
  when: {
    all: [
      new RegExp(String.raw`^6 01 \d{6} ${owner.nip}`),
    ],
  },
});

// Why: the bilingual printout runs its columns together, so no value stands after its own label; the
// first date is the one of issue.
const bilingualInvoice = (owner: Owner): InvoiceReader => ({
  certainty: Certainty.Exact,
  extensions: [
    'pdf',
  ],
  id: 'CLIENT_INVOICE',
  read: (text) => {
    const [, amount, currency] =
      /(?:Razem do zap[lł]aty|Total due|DO ZAP[LŁ]ATY)[^0-9]{0,40}([\d ]+,\d\d) ?([A-Z]{3})?/i.exec(
        text,
      ) ?? [];
    return {
      amount: parseMoney(amount),
      buyer: {
        name: readParty(text, Role.Buyer, owner),
        text: partyBlock(text, Role.Buyer),
      },
      currency,
      date: findDate(text, [
        DatePattern.yearMonthDay,
      ]),
      due: readDueDate(text),
      number: /Nr\/No\.? ([0-9]+\/[0-9]+\/20\d\d)/.exec(text)?.[1],
      seller: {
        name: readParty(text, Role.Seller, owner),
        text: partyBlock(text, Role.Seller),
      },
      sort: InvoiceSort.Invoice,
      text,
    };
  },
  when: {
    all: [
      /Faktura\/Invoice/i,
    ],
  },
});

export const infaktExtension = ({ owner }: Settings): Extension => ({
  forms: [
    infaktCopy(owner),
  ],
  invoices: [
    bilingualInvoice(owner),
  ],
  name: 'InFakt',
});
