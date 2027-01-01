import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { yearOf } from '../../calendar/month.ts';
import { checkIsPolishMonthName, yearMonth } from '../../calendar/month-names.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Need, Section } from '../document-rule.ts';
import { parsePit5Figures } from '../parse-pit5-figures.ts';
import { findLetterDate } from './letter-date.ts';
import { placeInFolder, placeInPeriod, placeInYear } from './placement.ts';
import { taxReturnRules } from './tax-return-rules.ts';

const COMPANY_TAX = 'Company/Tax';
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

const kpirBookRule: DocumentRule = {
  docType: 'KPiR',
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
  needs: [
    Need.Period,
  ],
  party: 'JDG',
  place: (found) =>
    YEAR.test(found.period ?? '') ? placeInYear(found) : placeInPeriod(Section.Pit)(found),
  when: {
    all: [
      /Podatkowa Ksi[eę]ga Przychod[oó]w i Rozchod[oó]w/i,
    ],
    none: [
      /Zestawienie KPiR/i,
    ],
  },
};

// Why: a program that is not InFakt heads the same calculation without the old form's name.
function calculationMonth(text: string): string | undefined {
  const [, name = '', year = ''] =
    /\(dawniej PIT-5\) ([A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+) (20\d\d)/.exec(text) ?? [];
  return name ? yearMonth(year, name) : bookMonths(text)[0];
}

const pit5Rule: DocumentRule = {
  docType: 'PIT-5',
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
  needs: [
    Need.Period,
  ],
  party: 'US',
  place: placeInPeriod(Section.Pit),
  when: {
    all: [
      /Obliczanie zaliczki na podatek dochodowy/i,
    ],
  },
};

export const taxRules: readonly DocumentRule[] = [
  kpirBookRule,
  {
    docType: 'KPiR-Summary',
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
    needs: [
      Need.Period,
    ],
    party: 'JDG',
    place: placeInYear,
    when: {
      all: [
        /Zestawienie KPiR/i,
      ],
    },
  },
  ...taxReturnRules,
  pit5Rule,
  {
    docType: 'CFR-1',
    extensions: [
      'pdf',
    ],
    extract: ({ text }) => ({
      date: findLetterDate(text),
    }),
    id: 'CFR1',
    needs: [
      Need.Date,
    ],
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    when: {
      all: [
        /CFR-1/,
        /ZA[SŚ]WIADCZENIE O MIEJSCU ZAMIESZKANIA/i,
      ],
    },
  },
  {
    docType: 'No-Arrears-Certificate',
    extensions: [
      'pdf',
    ],
    extract: ({ text }) => ({
      date: findLetterDate(text),
    }),
    id: 'US_NO_ARREARS',
    needs: [
      Need.Date,
    ],
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    when: {
      all: [
        /ZA[SŚ]WIADCZENIE O NIEZALEGANIU W PODATKACH/i,
      ],
    },
  },
  {
    docType: 'CFR-1-Application',
    extensions: [
      'pdf',
    ],
    id: 'CFR1_APPLICATION',
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    when: {
      all: [
        /Wniosek o wydanie za[sś]wiadczenia o miejscu zamieszkania/i,
      ],
    },
  },
  {
    docType: 'Taxpayer-Report',
    extensions: [
      'pdf',
    ],
    id: 'US_TAXPAYER_REPORT',
    party: 'US',
    place: placeInFolder(COMPANY_TAX),
    when: {
      all: [
        /e-Urz[aą]d Skarbowy/,
        /Raport podatnika/,
      ],
    },
  },
];
