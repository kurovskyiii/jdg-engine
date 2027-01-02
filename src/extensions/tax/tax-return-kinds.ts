import { Variant } from '../../archive/variant.ts';
import { findDate } from '../../calendar/iso-date.ts';
import { yearOf } from '../../calendar/month.ts';
import { DocType } from '../../documents/doc-type.ts';
import type {
  Classification,
  DocumentKind,
  Extraction,
  FormInput,
} from '../../documents/document-kind.ts';
import { Importance, Need } from '../../documents/document-kind.ts';
import { placeInYear } from '../../documents/placement.ts';
import { Every } from '../../settings/rules.ts';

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

const readReturn = ({ text }: FormInput): Extraction => {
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

export const taxReturnKinds: readonly DocumentKind[] = [
  {
    forms: [
      {
        extensions: [
          'pdf',
          'xml',
        ],
        extract: readReturn,
        group: returnGroup,
        id: 'PIT36',
        when: {
          all: [
            FORM,
          ],
        },
      },
      {
        extensions: [
          'pdf',
          'xml',
        ],
        extract: ({ text }) => ({
          date: findDate(text, FILED_AT),
          variant: Variant.Upo,
        }),
        group: returnGroup,
        id: 'PIT36_UPO',
        isSecondary: true,
        when: {
          all: [
            /PIT-36/,
            RECEIPT,
          ],
        },
      },
    ],
    party: 'US',
    periodFromDate: yearBefore,
    place: placeInYear,
    types: [
      DocType.Pit36,
    ],
    expected: [
      {
        deadline: {
          monthDay: '04-30',
        },
        every: Every.Year,
        importance: Importance.Required,
        label: 'PIT-36',
      },
    ],
  },
  {
    forms: [
      {
        extensions: [
          'pdf',
          'xml',
        ],
        extract: ({ text }) => ({
          period: taxYear(text),
        }),
        id: 'PIT11',
        when: {
          all: [
            /PIT-11 \(\d+\)|kodSystemowy="PIT-11 ?\(\d+\)"/,
          ],
        },
      },
    ],
    needs: [
      Need.Period,
    ],
    party: 'Employer',
    place: placeInYear,
    types: [
      'PIT-11',
    ],
  },
];
