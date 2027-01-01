import { findDate } from '../../calendar/iso-date.ts';
import { yearOf } from '../../calendar/month.ts';
import type { Classification, DocumentRule, Extraction, RuleInput } from '../document-rule.ts';
import { Need } from '../document-rule.ts';
import { placeInYear } from './placement.ts';

// Why: the form prints each digit of the year in its own box, "2 0 2 6", while the XML and some
// programs write it whole; longer runs of boxed digits are a NIP or a PESEL.
const YEARS: readonly RegExp[] = [
  /<(?:\w+:)?Rok>(20\d\d)</,
  /(?<!\b\d )(2 0 \d \d)(?! \d\b)/,
  /(?:Rok|za rok|ROK PODATKOWY):? (20\d\d)/i,
];

const taxYear = (text: string): string | undefined =>
  YEARS.map((pattern) => pattern.exec(text)?.[1]?.replaceAll(' ', '')).find(
    (year) => year !== undefined,
  );

const FILED_AT: readonly RegExp[] = [
  /(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)T\d\d:\d\d/,
  /DataZlozenia\w*>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
];

const readReturn = ({ text }: RuleInput): Extraction => {
  const date = findDate(text, FILED_AT);
  const year = taxYear(text);
  return {
    date,
    doubts:
      year === undefined
        ? [
            'tax year not read, the year before filing is used',
          ]
        : [],
    period: year,
  };
};

const yearBefore = (date: string): string => String(Number(yearOf(date)) - 1);

const returnGroup = ({ date, period }: Classification): string =>
  `PIT36|${period ?? (date === undefined ? '' : yearBefore(date))}`;

const FORM = /PIT-36 \(\d+\)|kodSystemowy="PIT-36 ?\(\d+\)"/;
const RECEIPT = /Po[sś]wiadczenie Odbioru|NazwaPodmiotuPrzyjmujacego/i;

export const taxReturnRules: readonly DocumentRule[] = [
  {
    docType: 'PIT-36',
    extensions: [
      'pdf',
      'xml',
    ],
    extract: readReturn,
    group: returnGroup,
    id: 'PIT36',
    party: 'US',
    periodFromDate: yearBefore,
    place: placeInYear,
    when: {
      all: [
        FORM,
      ],
    },
  },
  {
    docType: 'PIT-36',
    extensions: [
      'pdf',
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, FILED_AT),
      variant: 'UPO',
    }),
    group: returnGroup,
    id: 'PIT36_UPO',
    isSecondary: true,
    party: 'US',
    periodFromDate: yearBefore,
    place: placeInYear,
    when: {
      all: [
        /PIT-36/,
        RECEIPT,
      ],
    },
  },
  {
    docType: 'PIT-11',
    extensions: [
      'pdf',
      'xml',
    ],
    extract: ({ text }) => ({
      period: taxYear(text),
    }),
    id: 'PIT11',
    needs: [
      Need.Period,
    ],
    party: 'Employer',
    place: placeInYear,
    when: {
      all: [
        /PIT-11 \(\d+\)|kodSystemowy="PIT-11 ?\(\d+\)"/,
      ],
    },
  },
];
