import { ArchiveRoot } from '../../archive/archive-layout.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { Variant } from '../../archive/variant.ts';
import { DUE_DAY } from '../../books/due-day.ts';
import type { Extension } from '../../books/extension.ts';
import { findDate } from '../../calendar/iso-date.ts';
import { yearOf } from '../../calendar/month.ts';
import { padTwo } from '../../calendar/pad-two.ts';
import { DocType } from '../../documents/doc-type.ts';
import type { DocumentForm, DocumentKind, Placement } from '../../documents/document-kind.ts';
import { Certainty, Importance, UNKNOWN_PARTY } from '../../documents/document-kind.ts';
import { placeInFolder, placeInYear } from '../../documents/placement.ts';
import { anyCounterparty, findCounterparty } from '../../reading/find-counterparty.ts';
import type { Client, Settings } from '../../settings/settings.ts';

// Why: "Warsaw October 31, 2025" is where and when the parties signed, while "dated October 28,
// 2025" refers to another document.
const SIGNED_AT =
  /\p{Lu}\p{Ll}+ (?<mn>January|February|March|April|May|June|July|August|September|October|November|December) (?<d>\d{1,2}), (?<y>20\d\d)/u;

// Why: a scan's OCR reads the Ukrainian column and the English one in either order and reads "№"
// as "Ne", "No" or "Мо" and a 1 as "l", so a title is looked for in both languages over the whole
// text, in capitals, as only titles are written.
const NUMERO = String.raw`(?:№|N[eoо°]|Ne|No|Мо|Ме|Ло|N)\s?([0-9lIОO|]{1,3})`;

const readNumber = (digits: string): number =>
  Number(digits.replace(/[Il|]/g, '1').replace(/[OО]/g, '0'));

const paperVariant = (isScan: boolean | undefined): string | undefined =>
  isScan === true ? Variant.SignedPaper : undefined;

interface ClientPaper {
  readonly titles: readonly RegExp[];
  readonly type: string;
}

// Why: a paper may cite the others, "Act No. 3 to Addendum No. 1", so the first of these whose title
// it carries is what it is.
const ADDENDUM: ClientPaper = {
  titles: [
    /ADDENDUM N[o0O]\.? ?(\d+)/,
    new RegExp(`ДОДАТКОВА УГОДА ?${NUMERO}`),
  ],
  type: 'Addendum',
};
const APPENDIX: ClientPaper = {
  titles: [
    /APPENDIX N[o0O]\.? ?(\d+)/,
    new RegExp(`ДОДАТОК ?${NUMERO} до`),
  ],
  type: 'Appendix',
};
const ACT: ClientPaper = {
  titles: [
    /LICENSE RIGHTS N[O0]\.? ?(\d+)/,
    new RegExp(String.raw`(?<![\p{L}\d])[AА][KК][TТ] ?${NUMERO}(?=\s)`, 'u'),
  ],
  type: DocType.Act,
};
const CERTIFICATE: ClientPaper = {
  titles: [
    /ACCEPTANCE AND TRANSFER.{0,40}CERTIFICATE|[AА][KК][TТ] ПРИЙМАННЯ-ПЕРЕДАЧ/,
  ],
  type: 'Acceptance-Certificate',
};
const AGREEMENT: ClientPaper = {
  titles: [],
  type: 'License-Agreement',
};

function titleOf({ titles, type }: ClientPaper, text: string): string {
  const digits = titles.map((title) => title.exec(text)?.[1]).find((found) => found !== undefined);
  return digits === undefined ? type : `${type}-${padTwo(readNumber(digits))}`;
}

const clientPaperKind = (
  { name, pattern }: Client,
  contract: RegExp,
  paper: ClientPaper,
): DocumentKind => ({
  forms: [
    {
      certainty: Certainty.Layout,
      extensions: [
        'pdf',
      ],
      extract: ({ text, isScan }) => ({
        date: findDate(text, [
          SIGNED_AT,
        ]),
        docType: titleOf(paper, text),
        variant: paperVariant(isScan),
      }),
      id: 'CLIENT_CONTRACT_DOCS',
      when: {
        all: [
          contract,
          pattern,
        ],
        ...(paper.titles.length > 0
          ? {
              any: paper.titles,
            }
          : {}),
        none: [
          /Faktura\/Invoice/i,
          /Transaction details|Print-out date/i,
        ],
      },
    },
  ],
  party: name,
  place: placeInFolder(`${ArchiveRoot.Contracts}/${name}`),
  types: [
    paper.type,
  ],
});

// Why: an act is signed on paper, often months later, so it is shown but never fails a month.
const expectedAct = (kind: DocumentKind): DocumentKind => ({
  ...kind,
  monthly: {
    dueDay: DUE_DAY,
    importance: Importance.Informative,
    monthsLater: 1,
  },
});

// Why: the tax office of the client's country issues it once the year is over, for the tax the client
// withheld from what it paid, and it is filed by hand.
const taxCertificateKind = ({ name }: Client): DocumentKind => ({
  forms: [],
  place: placeInYear,
  types: [
    DocType.NonresidentTax,
  ],
  yearly: {
    due: '04-01',
    importance: Importance.Advised,
    isExpected: (rows: readonly IndexRow[], year) =>
      rows.some(
        (row) => row.party === name && row.docType === DocType.Invoice && yearOf(row.date) === year,
      ),
    label: 'tax certificate from the client',
  },
});

function clientKinds(client: Client): DocumentKind[] {
  const { contract, taxCertificate } = client;
  const papers = contract
    ? [
        clientPaperKind(client, contract, ADDENDUM),
        clientPaperKind(client, contract, APPENDIX),
        expectedAct(clientPaperKind(client, contract, ACT)),
        clientPaperKind(client, contract, CERTIFICATE),
        clientPaperKind(client, contract, AGREEMENT),
      ]
    : [];
  return [
    ...papers,
    ...(taxCertificate
      ? [
          taxCertificateKind(client),
        ]
      : []),
  ];
}

const placeWithParty = ({ party }: Placement): string =>
  `${ArchiveRoot.Contracts}/${party ?? UNKNOWN_PARTY}`;

interface VendorPaper {
  readonly id: string;
  readonly signedOn?: readonly RegExp[];
  readonly title: RegExp;
  readonly type: string;
}

// Why: an invoice may quote the contract or the privacy policy, and only it names both its parties so.
const INVOICE_PARTIES = /Sprzedawca[\s\S]{0,400}Nabywca|Nabywca[\s\S]{0,400}Sprzedawca/i;

const VENDOR_PAPERS: readonly VendorPaper[] = [
  {
    id: 'VENDOR_CONTRACT',
    signedOn: [
      /Zawarta w dniu (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
    ],
    title: /Umowa nr/i,
    type: 'Contract',
  },
  {
    id: 'VENDOR_TERMS',
    title: /Regulamin [sś]wiadczenia us[lł]ugi/i,
    type: 'Terms',
  },
  {
    id: 'VENDOR_PRIVACY',
    title: /PRZETWARZANIA DANYCH OSOBOWYCH/i,
    type: 'Privacy-Policy',
  },
];

function vendorPaperKind(
  { vendors }: Settings,
  { id, signedOn = [], title, type }: VendorPaper,
): DocumentKind {
  const form: DocumentForm = {
    certainty: Certainty.Layout,
    extensions: [
      'pdf',
    ],
    extract: ({ text, isScan }) => ({
      date: findDate(text, signedOn),
      party: findCounterparty(vendors, text),
      variant: paperVariant(isScan),
    }),
    id,
    when: {
      all: [
        title,
        anyCounterparty(vendors),
      ],
      none: [
        INVOICE_PARTIES,
      ],
    },
  };
  return {
    forms: [
      form,
    ],
    place: placeWithParty,
    types: [
      type,
    ],
  };
}

export const contractsExtension = (settings: Settings): Extension => ({
  kinds: [
    ...(settings.client ? clientKinds(settings.client) : []),
    ...VENDOR_PAPERS.map((paper) => vendorPaperKind(settings, paper)),
  ],
  name: 'contracts',
});
