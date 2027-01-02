import { ArchiveRoot } from '../../archive/archive-layout.ts';
import { Section } from '../../archive/section.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { yearOf } from '../../calendar/month.ts';
import { checkIsPolishMonthName, yearMonth } from '../../calendar/month-names.ts';
import { DocType } from '../../documents/doc-type.ts';
import type { DocumentKind } from '../../documents/document-kind.ts';
import { Importance, Money, Need } from '../../documents/document-kind.ts';
import { placeInFolder, placeInPeriod, placeInYear } from '../../documents/placement.ts';
import { findLetterDate } from '../../reading/letter-date.ts';
import { Every } from '../../settings/rules.ts';
import { parseMoney } from '../../text/parse-money.ts';
import { parsePit5Figures } from './parse-pit5-figures.ts';
import { taxReturnKinds } from './tax-return-kinds.ts';

const COMPANY_TAX = `${ArchiveRoot.Company}/Tax`;
const YEAR = /^\d{4}$/;

// Why: a KPiR printout heads each page with its month in words ("Wrzesień 2025"); every other
// date in the book is numeric.
function bookMonths(text: string): string[] {
  const months = new Set<string>();
  for (const [, word = '', year = ''] of text.matchAll(
    /([A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+) (20\d\d)\b/g,
  )) {
    if (checkIsPolishMonthName(word)) {
      months.add(yearMonth(year, word));
    }
  }
  return [
    ...months,
  ].sort();
}

function bookPeriod(months: readonly string[]): string | undefined {
  const years = new Set(months.map(yearOf));
  if (months.length === 1) {
    return months[0];
  }
  return years.size === 1
    ? [
        ...years,
      ][0]
    : undefined;
}

// Why: a program that is not InFakt heads the same calculation without the old form's name.
function calculationMonth(text: string): string | undefined {
  const [, name = '', year = ''] =
    /\(dawniej PIT-5\) ([A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+) (20\d\d)/.exec(text) ?? [];
  return name ? yearMonth(year, name) : bookMonths(text)[0];
}

export const taxKinds: readonly DocumentKind[] = [
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => {
          const months = bookMonths(text);
          return {
            notes:
              months.length > 1
                ? [
                    `months ${months[0]}..${months[months.length - 1]}`,
                  ]
                : [],
            period: bookPeriod(months),
          };
        },
        id: 'KPIR_BOOK',
        when: {
          all: [
            /Podatkowa Ksi[eę]ga Przychod[oó]w i Rozchod[oó]w/i,
          ],
          none: [
            /Zestawienie KPiR/i,
          ],
        },
      },
    ],
    needs: [
      Need.Period,
    ],
    party: 'JDG',
    place: (found) =>
      YEAR.test(found.period ?? '') ? placeInYear(found) : placeInPeriod(Section.Pit)(found),
    types: [
      DocType.Kpir,
    ],
    expected: [
      {
        deadline: {
          monthDay: '01-20',
        },
        every: Every.Year,
        importance: Importance.Required,
        label: 'KPiR',
      },
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => ({
          date: findDate(text, [
            DatePattern.dayMonthWordYear,
          ]),
          period: /za rok (20\d\d)/i.exec(text)?.[1],
        }),
        id: 'KPIR_SUMMARY',
        when: {
          all: [
            /Zestawienie KPiR/i,
          ],
        },
      },
    ],
    needs: [
      Need.Period,
    ],
    party: 'JDG',
    place: placeInYear,
    types: [
      'KPiR-Summary',
    ],
  },
  ...taxReturnKinds,
  {
    accounting: {
      ledger: Section.Pit,
      money: Money.Due,
    },
    figures: {
      files: /\.pdf$/i,
      read: parsePit5Figures,
    },
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => {
          const data = parsePit5Figures(text);
          const amount = parseMoney(
            /(?:Nale[zż]na zaliczka za miesi[aą]c|Kwota do zap[lł]aty)[^0-9]{0,40}([\d ]+,\d\d)/i.exec(
              text,
            )?.[1],
          );
          return {
            amount,
            data,
            doubts: [
              ...(amount === undefined
                ? [
                    'tax due not read',
                  ]
                : []),
              ...(data === undefined
                ? [
                    'income figures not read',
                  ]
                : []),
            ],
            period: calculationMonth(text),
          };
        },
        id: 'PIT5_CALC',
        when: {
          all: [
            /Obliczanie zaliczki na podatek dochodowy/i,
          ],
        },
      },
    ],
    needs: [
      Need.Period,
    ],
    party: 'US',
    place: placeInPeriod(Section.Pit),
    types: [
      DocType.Pit5,
    ],
    section: Section.Pit,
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
        id: 'CFR1',
        when: {
          all: [
            /CFR-1/,
            /ZA[SŚ]WIADCZENIE O MIEJSCU ZAMIESZKANIA/i,
          ],
        },
      },
    ],
    needs: [
      Need.Date,
    ],
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    types: [
      'CFR-1',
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
        id: 'US_NO_ARREARS',
        when: {
          all: [
            /ZA[SŚ]WIADCZENIE O NIEZALEGANIU W PODATKACH/i,
          ],
        },
      },
    ],
    needs: [
      Need.Date,
    ],
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    types: [
      'No-Arrears-Certificate',
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        id: 'CFR1_APPLICATION',
        when: {
          all: [
            /Wniosek o wydanie za[sś]wiadczenia o miejscu zamieszkania/i,
          ],
        },
      },
    ],
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    types: [
      'CFR-1-Application',
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        id: 'US_TAXPAYER_REPORT',
        when: {
          all: [
            /e-Urz[aą]d Skarbowy/,
            /Raport podatnika/,
          ],
        },
      },
    ],
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    types: [
      'Taxpayer-Report',
    ],
  },
];
