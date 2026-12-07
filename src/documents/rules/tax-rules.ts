import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { previousMonth, yearOf } from '../../calendar/month.ts';
import { checkIsPolishMonthName, yearMonth } from '../../calendar/month-names.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Section } from '../document-rule.ts';
import { parsePit5Figures } from '../parse-pit5-figures.ts';
import { placeInFolder, placeInPeriod, placeInYear } from './placement.ts';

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

const pit5Rule: DocumentRule = {
  docType: 'PIT-5',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const month = /\(dawniej PIT-5\) (?<mn>[A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+) (?<y>20\d\d)/.exec(
      text,
    )?.groups;
    return {
      amount: parseMoney(
        /Nale[zż]na zaliczka za miesi[aą]c[^0-9]{0,40}([\d ]+,\d\d)/i.exec(text)?.[1],
      ),
      data: parsePit5Figures(text),
      period: month ? yearMonth(month.y ?? '', month.mn ?? '') : undefined,
    };
  },
  id: 'PIT5_CALC',
  party: 'US',
  place: placeInPeriod(Section.Pit),
  when: {
    all: [
      /Obliczanie zaliczki na podatek dochodowy/i,
    ],
  },
};

const autopayRule: DocumentRule = {
  docType: 'PIT-Payment',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const date = findDate(text, [
      /z[lł]o[zż]enia zlecenia p[lł]atniczego: (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
    ]);
    const declaration = /Deklaracja: (\d\d)M(\d\d)/.exec(text);
    const period = declaration
      ? `20${declaration[1]}-${declaration[2]}`
      : date && previousMonth(date);
    return {
      amount: parseMoney(/Kwota ca[lł]kowita: ([\d ]+,\d\d)/.exec(text)?.[1]),
      date,
      period,
    };
  },
  id: 'PIT_PAYMENT_AUTOPAY',
  party: 'US',
  place: placeInPeriod(Section.Pit),
  when: {
    all: [
      /Autopay/,
      /Symbol: PIT/,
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
    party: 'JDG',
    place: placeInYear,
    when: {
      all: [
        /Zestawienie KPiR/i,
      ],
    },
  },
  {
    docType: 'PIT-36',
    extensions: [
      'pdf',
    ],
    extract: () => ({
      notes: [
        'tax year = previous year of filing date',
      ],
    }),
    id: 'PIT36',
    party: 'US',
    periodFromDate: (date) => String(Number(yearOf(date)) - 1),
    place: placeInYear,
    when: {
      all: [
        /PIT-36 \(\d+\)/,
      ],
    },
  },
  pit5Rule,
  autopayRule,
  {
    docType: 'CFR-1',
    extensions: [
      'pdf',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /WARSZAWA, (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
        DatePattern.dayMonthYear,
      ]),
    }),
    id: 'CFR1',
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
