import { ArchiveRoot } from '../../archive/archive-layout.ts';
import { Variant } from '../../archive/variant.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { DocumentForm, DocumentKind } from '../../documents/document-kind.ts';
import { Need } from '../../documents/document-kind.ts';
import { dateGroup } from '../../documents/group-key.ts';
import { placeInFolder, placeInYear } from '../../documents/placement.ts';
import { findLetterDate } from '../../reading/letter-date.ts';
import type { Owner } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';

const COMPANY_ZUS = `${ArchiveRoot.Company}/ZUS`;

const officialPapers: readonly DocumentKind[] = [
  {
    forms: [
      {
        extensions: [
          'pdf',
          'xml',
        ],
        extract: ({ text }) => ({
          date: findDate(text, [
            DatePattern.delivered,
            DatePattern.yearMonthDay,
          ]),
          variant: Variant.Upp,
        }),
        group: dateGroup('ZUSOUT'),
        id: 'ZUS_LETTER_OUT_UPP',
        isSecondary: true,
        when: {
          all: [
            /Po[sś]wiadczenie/i,
            /Pismo og[oó]lne POG/i,
          ],
        },
      },
    ],
    party: 'ZUS',
    place: placeInFolder(COMPANY_ZUS),
    types: [
      'Letter-Out',
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => ({
          period: /na 31 grudnia (20\d\d)/.exec(text)?.[1],
        }),
        id: 'ZUS_ANNUAL_INFO',
        when: {
          all: [
            /ustalili[sś]my na (?:Pana|Pani|Pa[nń]stwa) koncie saldo/i,
          ],
        },
      },
    ],
    needs: [
      Need.Period,
    ],
    party: 'ZUS',
    place: placeInYear,
    types: [
      'Annual-Info',
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => ({
          amount: parseMoney(/w wysoko[sś]ci:? ?([\d ]+,\d\d) ?z[lł]/i.exec(text)?.[1]),
          date: findLetterDate(text),
          period: /zdrowotne za rok (20\d\d)/i.exec(text)?.[1],
        }),
        group: dateGroup('ZUSIN'),
        id: 'ZUS_HEALTH_OVERPAYMENT',
        when: {
          all: [
            /rocznej nadp[lł]aty sk[lł]adki na ubezpieczenie zdrowotne/i,
          ],
        },
      },
    ],
    needs: [
      Need.Amount,
      Need.Date,
      Need.Period,
    ],
    party: 'ZUS',
    place: placeInYear,
    types: [
      'Health-Overpayment',
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => ({
          date: findLetterDate(text),
        }),
        id: 'ZUS_NO_ARREARS',
        when: {
          all: [
            /ZA[SŚ]WIADCZENIE O NIEZALEGANIU W OP[LŁ]ACANIU SK[LŁ]ADEK/i,
          ],
        },
      },
    ],
    needs: [
      Need.Date,
    ],
    party: 'ZUS',
    place: placeInFolder(COMPANY_ZUS),
    types: [
      'No-Arrears-Certificate',
    ],
  },
];

const confirmations: readonly DocumentForm[] = [
  {
    extensions: [
      'pdf',
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /Data odbioru:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/i,
        /DataOdbioru>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
        DatePattern.yearMonthDay,
      ]),
      variant: Variant.Upo,
    }),
    group: dateGroup('ZUSIN'),
    id: 'ZUS_IN_UPO',
    isSecondary: true,
    when: {
      all: [
        /Zak[lł]ad Ubezpiecze[nń] Spo[lł]ecznych|>ZUS</i,
      ],
      any: [
        /Po[sś]wiadczenie Odbioru/i,
        /DataOdbioru/,
      ],
    },
  },
  {
    extensions: [
      'xml',
    ],
    group: dateGroup('ZUSIN'),
    id: 'ZUS_LETTER_XML',
    isSecondary: true,
    when: {
      all: [
        /<\w+:Tytul>Pismo ZUS/,
      ],
    },
  },
];

export const zusLetterKinds = (owner: Owner): readonly DocumentKind[] => [
  ...officialPapers,
  {
    forms: [
      ...confirmations,
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => ({
          date: findLetterDate(text),
        }),
        group: dateGroup('ZUSIN'),
        id: 'ZUS_LETTER',
        when: {
          all: [
            /Szanown[yai] Pa(?:nie|ni|[nń]stwo)/i,
            new RegExp(`${owner.nip}|${owner.surname}`),
          ],
          any: [
            /Oddzia[lł] w /i,
            /Inspektorat/i,
            /Zak[lł]ad Ubezpiecze[nń]/i,
            /PUE/,
          ],
        },
      },
    ],
    needs: [
      Need.Date,
    ],
    party: 'ZUS',
    place: placeInFolder(COMPANY_ZUS),
    types: [
      'Letter',
    ],
  },
];
