import { findDate } from '../../calendar/iso-date.ts';
import { padTwo } from '../../calendar/pad-two.ts';
import type { Client, Settings } from '../../settings/settings.ts';
import type { DocumentRule, Placement } from '../document-rule.ts';
import { anyCounterparty, findCounterparty } from './find-counterparty.ts';
import { placeInFolder } from './placement.ts';

const HEADING_LENGTH = 160;

// Why: "Warsaw October 31, 2025" is where and when the parties signed, while "dated October 28,
// 2025" refers to another document.
const SIGNED_AT =
  /\p{Lu}\p{Ll}+ (?<mn>January|February|March|April|May|June|July|August|September|October|November|December) (?<d>\d{1,2}), (?<y>20\d\d)/u;

const NUMBERED_DOCUMENTS: readonly (readonly [
  RegExp,
  string,
])[] = [
  [
    /ADDENDUM No\.? ?(\d+)/i,
    'Addendum',
  ],
  [
    /APPENDIX No\.? ?(\d+)/i,
    'Appendix',
  ],
  [
    /LICENSE RIGHTS NO\.? ?(\d+)/i,
    'Act',
  ],
];

function contractDocType(heading: string): string {
  for (const [pattern, type] of NUMBERED_DOCUMENTS) {
    const number = pattern.exec(heading)?.[1];
    if (number !== undefined) {
      return `${type}-${padTwo(number)}`;
    }
  }
  return /ACCEPTANCE AND TRANSFER.{0,40}CERTIFICATE/i.test(heading)
    ? 'Acceptance-Certificate'
    : 'License-Agreement';
}

// Why: OCR of a bilingual scan reads the Ukrainian column first and misreads "№ 11", so a scan named
// in the archive's own scheme, such as "2026-09-30_Factor_Act-11_Signed-Paper.pdf", keeps its type
// and its paper variant.
const NAMED_TYPE =
  /_((?:Act|Addendum|Appendix)-\d\d|Acceptance-Certificate|License-Agreement)(?=[_.])/;
const SIGNED_PAPER = /_Signed-Paper(?=[_.])/;

const clientContractRule = (client: Client, contract: RegExp): DocumentRule => ({
  extensions: [
    'pdf',
  ],
  extract: ({ text, name }) => ({
    date: findDate(text, [
      SIGNED_AT,
    ]),
    docType: NAMED_TYPE.exec(name)?.[1] ?? contractDocType(text.slice(0, HEADING_LENGTH)),
    variant: SIGNED_PAPER.test(name) ? 'Signed-Paper' : undefined,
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
  extract: ({ text }) => ({
    party: findCounterparty(settings.vendors, text),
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
  extract: ({ text }) => ({
    date: findDate(text, [
      /Zawarta w dniu (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
    ]),
    party: findCounterparty(settings.vendors, text),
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
