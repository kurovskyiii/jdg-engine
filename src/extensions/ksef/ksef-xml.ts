import type { InvoiceReader } from '../../books/invoice.ts';
import { InvoiceSort } from '../../books/invoice.ts';
import { Certainty } from '../../documents/document-kind.ts';

const element = (xml: string, name: string): string | undefined =>
  new RegExp(`<(?:\\w+:)?${name}>(.*?)</(?:\\w+:)?${name}>`).exec(xml)?.[1]?.trim();

const ENTITIES: ReadonlyMap<string, string> = new Map([
  [
    '&quot;',
    '"',
  ],
  [
    '&apos;',
    "'",
  ],
  [
    '&lt;',
    '<',
  ],
  [
    '&gt;',
    '>',
  ],
  [
    '&amp;',
    '&',
  ],
]);

const decode = (text: string | undefined): string | undefined =>
  text?.replace(/&(?:quot|apos|lt|gt|amp);/g, (entity) => ENTITIES.get(entity) ?? entity);

function partyOf(xml: string, name: string) {
  const party = element(xml, name) ?? '';
  return {
    name: decode(element(party, 'Nazwa')),
    // Why: a party from abroad has no NIP, which is not the same as one nobody could read.
    nip: element(party, 'NIP') ?? '',
    text: '',
  };
}

// Why: the XML is the invoice itself, in the one schema the Ministry of Finance publishes, and every
// PDF is only a picture of it, so nothing here depends on the seller or the program.
export const ksefXml: InvoiceReader = {
  certainty: Certainty.Exact,
  extensions: [
    'xml',
  ],
  id: 'KSEF_XML',
  read: (text) => ({
    amount: Number(element(text, 'P_15')) || undefined,
    buyer: partyOf(text, 'Podmiot2'),
    currency: element(text, 'KodWaluty'),
    date: element(text, 'P_1'),
    due: element(element(text, 'TerminPlatnosci') ?? '', 'Termin'),
    number: decode(element(text, 'P_2')),
    seller: partyOf(text, 'Podmiot1'),
    sort: element(text, 'RodzajFaktury')?.startsWith('KOR')
      ? InvoiceSort.Correction
      : InvoiceSort.Invoice,
    text,
  }),
  when: {
    all: [
      /kodSystemowy="FA ?\(\d+\)"/,
      /<(?:\w+:)?Faktura[ >]/,
    ],
  },
};
