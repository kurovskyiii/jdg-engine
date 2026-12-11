import { findDate } from '../../calendar/iso-date.ts';
import { padTwo } from '../../calendar/pad-two.ts';
import type { Client, Settings } from '../../settings/settings.ts';
import type { DocumentRule, Placement } from '../document-rule.ts';
import { anyCounterparty, findCounterparty } from './find-counterparty.ts';
import { placeInFolder } from './placement.ts';

// Why: "Warsaw October 31, 2025" is where and when the parties signed, while "dated October 28,
// 2025" refers to another document.
const SIGNED_AT =
  /\p{Lu}\p{Ll}+ (?<mn>January|February|March|April|May|June|July|August|September|October|November|December) (?<d>\d{1,2}), (?<y>20\d\d)/u;

// Why: a scan's OCR reads the Ukrainian column and the English one in either order and reads "№"
// as "Ne", "No" or "Мо" and a 1 as "l", so a title is looked for in both languages over the whole
// text, in capitals, as only titles are written.
const NUMERO = String.raw`(?:№|N[eoо°]|Ne|No|Мо|Ме|Ло|N)\s?([0-9lIОO|]{1,3})`;

const NUMBERED_TITLES: readonly (readonly [
  RegExp,
  string,
])[] = [
  [
    /ADDENDUM N[o0O]\.? ?(\d+)/,
    'Addendum',
  ],
  [
    new RegExp(`ДОДАТКОВА УГОДА ?${NUMERO}`),
    'Addendum',
  ],
  [
    /APPENDIX N[o0O]\.? ?(\d+)/,
    'Appendix',
  ],
  [
    new RegExp(`ДОДАТОК ?${NUMERO} до`),
    'Appendix',
  ],
  [
    /LICENSE RIGHTS N[O0]\.? ?(\d+)/,
    'Act',
  ],
  [
    new RegExp(String.raw`(?<![\p{L}\d])[AА][KК][TТ] ?${NUMERO}(?=\s)`, 'u'),
    'Act',
  ],
];
const CERTIFICATE = /ACCEPTANCE AND TRANSFER.{0,40}CERTIFICATE|[AА][KК][TТ] ПРИЙМАННЯ-ПЕРЕДАЧ/;

const readNumber = (digits: string): number =>
  Number(digits.replace(/[Il|]/g, '1').replace(/[OО]/g, '0'));

function contractDocType(text: string): string {
  for (const [title, type] of NUMBERED_TITLES) {
    const digits = title.exec(text)?.[1];
    if (digits !== undefined) {
      return `${type}-${padTwo(readNumber(digits))}`;
    }
  }
  return CERTIFICATE.test(text) ? 'Acceptance-Certificate' : 'License-Agreement';
}

const paperVariant = (isScan: boolean | undefined): string | undefined =>
  isScan === true ? 'Signed-Paper' : undefined;

const clientContractRule = (client: Client, contract: RegExp): DocumentRule => ({
  extensions: [
    'pdf',
  ],
  extract: ({ text, isScan }) => ({
    date: findDate(text, [
      SIGNED_AT,
    ]),
    docType: contractDocType(text),
    variant: paperVariant(isScan),
  }),
  id: 'CLIENT_CONTRACT_DOCS',
  party: client.name,
  place: placeInFolder(`Contracts/${client.name}`),
  when: {
    all: [
      contract,
    ],
    any: [
      client.pattern,
    ],
    none: [
      /Faktura\/Invoice/i,
      /Transaction details|Print-out date/i,
    ],
  },
});

const placeWithParty = ({ party }: Placement): string => `Contracts/${party ?? 'Unknown'}`;

interface VendorDocument {
  readonly docType: string;
  readonly id: string;
  readonly title: RegExp;
}

const vendorDocumentRule = (
  settings: Settings,
  { id, docType, title }: VendorDocument,
): DocumentRule => ({
  docType,
  extensions: [
    'pdf',
  ],
  extract: ({ text, isScan }) => ({
    party: findCounterparty(settings.vendors, text),
    variant: paperVariant(isScan),
  }),
  id,
  place: placeWithParty,
  when: {
    all: [
      title,
      anyCounterparty(settings.vendors),
    ],
  },
});

const vendorContractRule = (settings: Settings): DocumentRule => ({
  docType: 'Contract',
  extensions: [
    'pdf',
  ],
  extract: ({ text, isScan }) => ({
    date: findDate(text, [
      /Zawarta w dniu (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
    ]),
    party: findCounterparty(settings.vendors, text),
    variant: paperVariant(isScan),
  }),
  id: 'VENDOR_CONTRACT',
  place: placeWithParty,
  when: {
    all: [
      /Umowa nr/i,
      anyCounterparty(settings.vendors),
    ],
  },
});

export function contractRules(settings: Settings): DocumentRule[] {
  const { client } = settings;
  return [
    ...(client?.contract
      ? [
          clientContractRule(client, client.contract),
        ]
      : []),
    vendorContractRule(settings),
    vendorDocumentRule(settings, {
      docType: 'Terms',
      id: 'VENDOR_TERMS',
      title: /Regulamin [sś]wiadczenia us[lł]ugi/i,
    }),
    vendorDocumentRule(settings, {
      docType: 'Privacy-Policy',
      id: 'VENDOR_PRIVACY',
      title: /PRZETWARZANIA DANYCH OSOBOWYCH/i,
    }),
  ];
}
