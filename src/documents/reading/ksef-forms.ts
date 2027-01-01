import { Section } from '../../archive/section.ts';
import type { Settings } from '../../settings/settings.ts';
import { DocType } from '../doc-type.ts';
import type { Extraction } from '../document-kind.ts';
import { UNKNOWN_PARTY } from '../document-kind.ts';
import type { SharedForm } from '../shared-form.ts';
import { findCounterparty } from './find-counterparty.ts';
import {
  checkIsOwnSale,
  KSEF_LINK,
  KSEF_NUMBER,
  readInvoiceNumber,
  readInvoiceTotal,
  readIssueDate,
} from './read-invoice.ts';
import { partyBlock, partyName, Role, readParty } from './read-party.ts';

const CORRECTS = 'it corrects an earlier invoice, compare the amounts by hand';

const typeOf = (isCorrection: boolean): Pick<Extraction, 'docType' | 'doubts'> => ({
  docType: isCorrection ? DocType.InvoiceCorrection : DocType.Invoice,
  doubts: isCorrection
    ? [
        CORRECTS,
      ]
    : [],
});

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

const decode = (text: string): string =>
  text.replace(/&(?:quot|apos|lt|gt|amp);/g, (entity) => ENTITIES.get(entity) ?? entity);

// Why: the XML is the invoice itself, in the one schema the Ministry of Finance publishes, and every
// PDF is only a picture of it, so nothing here depends on the seller or the program.
const xmlForm = ({ owner, vendors }: Settings): SharedForm => ({
  extensions: [
    'xml',
  ],
  extract: ({ text }) => {
    const seller = element(text, 'Podmiot1') ?? '';
    const buyer = element(text, 'Podmiot2') ?? '';
    const isSale = element(seller, 'NIP') === owner.nip;
    const isPurchase = element(buyer, 'NIP') === owner.nip;
    const name = decode(element(isSale ? buyer : seller, 'Nazwa') ?? '');
    const kind = typeOf(element(text, 'RodzajFaktury')?.startsWith('KOR') === true);
    return {
      amount: Number(element(text, 'P_15')) || undefined,
      currency: element(text, 'KodWaluty'),
      date: element(text, 'P_1'),
      docType: kind.docType,
      doubts: [
        ...(kind.doubts ?? []),
        ...(isSale || isPurchase
          ? []
          : [
              'the JDG is neither its seller nor its buyer',
            ]),
      ],
      number: decode(element(text, 'P_2') ?? ''),
      party: findCounterparty(vendors, name) ?? partyName(name),
      section: isSale ? Section.Income : Section.Expenses,
    };
  },
  id: 'KSEF_XML',
  when: {
    all: [
      /kodSystemowy="FA ?\(\d+\)"/,
      /<(?:\w+:)?Faktura[ >]/,
    ],
  },
});

const pdfForm = ({ client, owner, vendors }: Settings): SharedForm => ({
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const isSale = checkIsOwnSale(text, owner);
    const role = isSale ? Role.Buyer : Role.Seller;
    return {
      ...readInvoiceTotal(text),
      ...typeOf(/Faktura (?:VAT )?(?:koryguj[aą]ca|korekta)|Korekta faktury/i.test(text)),
      date: readIssueDate(text),
      number: readInvoiceNumber(text),
      party:
        (isSale && client?.pattern.test(text) ? client.name : undefined) ??
        findCounterparty(vendors, partyBlock(text, role)) ??
        readParty(text, role, owner) ??
        UNKNOWN_PARTY,
      section: isSale ? Section.Income : Section.Expenses,
    };
  },
  id: 'KSEF_PDF',
  when: {
    all: [
      /Faktur/i,
    ],
    any: [
      KSEF_NUMBER,
      KSEF_LINK,
    ],
    none: [
      /Transaction details|Print-out date|Potwierdzenie (?:transakcji|przelewu|operacji|wykonania)/i,
    ],
  },
});

export const ksefForms = (settings: Settings): readonly SharedForm[] => [
  xmlForm(settings),
  pdfForm(settings),
];
