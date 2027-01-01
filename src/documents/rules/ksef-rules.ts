import type { Settings } from '../../settings/settings.ts';
import type { DocumentRule, Extraction } from '../document-rule.ts';
import { Need, Section, UNKNOWN_PARTY } from '../document-rule.ts';
import { findCounterparty } from './find-counterparty.ts';
import { placeBySection } from './placement.ts';
import {
  checkIsOwnSale,
  KSEF_LINK,
  KSEF_NUMBER,
  readInvoiceNumber,
  readInvoiceTotal,
  readIssueDate,
} from './read-invoice.ts';
import { partyBlock, partyName, Role, readParty } from './read-party.ts';

const INVOICE = 'Invoice';
const CORRECTION = 'Invoice-Correction';
const CORRECTS = 'it corrects an earlier invoice, compare the amounts by hand';

const NEEDS: readonly Need[] = [
  Need.Amount,
  Need.Date,
  Need.Party,
];

const kindOf = (isCorrection: boolean): Pick<Extraction, 'docType' | 'doubts'> => ({
  docType: isCorrection ? CORRECTION : INVOICE,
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
const xmlRule = ({ owner, vendors }: Settings): DocumentRule => ({
  extensions: [
    'xml',
  ],
  extract: ({ text }) => {
    const seller = element(text, 'Podmiot1') ?? '';
    const buyer = element(text, 'Podmiot2') ?? '';
    const isSale = element(seller, 'NIP') === owner.nip;
    const isPurchase = element(buyer, 'NIP') === owner.nip;
    const name = decode(element(isSale ? buyer : seller, 'Nazwa') ?? '');
    const kind = kindOf(element(text, 'RodzajFaktury')?.startsWith('KOR') === true);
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
  needs: NEEDS,
  place: placeBySection,
  when: {
    all: [
      /kodSystemowy="FA ?\(\d+\)"/,
      /<(?:\w+:)?Faktura[ >]/,
    ],
  },
});

const pdfRule = ({ client, owner, vendors }: Settings): DocumentRule => ({
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const isSale = checkIsOwnSale(text, owner);
    const role = isSale ? Role.Buyer : Role.Seller;
    return {
      ...readInvoiceTotal(text),
      ...kindOf(/Faktura (?:VAT )?(?:koryguj[aą]ca|korekta)|Korekta faktury/i.test(text)),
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
  needs: NEEDS,
  place: placeBySection,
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

export const ksefRules = (settings: Settings): DocumentRule[] => [
  xmlRule(settings),
  pdfRule(settings),
];
