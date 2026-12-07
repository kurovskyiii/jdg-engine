import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { DocumentRule } from '../document-rule.ts';
import { zusFormGroup } from './group-key.ts';
import { placeInFolder } from './placement.ts';

const COMPANY_ZUS = 'Company/ZUS';

function formType(text: string): string {
  if (/ZUS ZWUA/.test(text)) {
    return 'ZWUA';
  }
  return /ZUS ZUA/.test(text) ? 'ZUA' : 'ZZA';
}

interface FilledInForm {
  readonly docType: string;
  readonly extraDates?: readonly RegExp[];
  readonly id: string;
  readonly when: DocumentRule['when'];
}

const filledInForm = ({ id, docType, when, extraDates = [] }: FilledInForm): DocumentRule => ({
  docType,
  extensions: [
    'pdf',
  ],
  extract: ({ tight }) => ({
    date: findDate(tight, [
      DatePattern.filledIn,
      ...extraDates,
    ]),
  }),
  group: zusFormGroup(docType),
  id,
  party: 'ZUS',
  place: placeInFolder(COMPANY_ZUS),
  when,
});

export const zusRegistrationRules: readonly DocumentRule[] = [
  {
    extensions: [
      'pdf',
      'zip',
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        DatePattern.delivered,
        DatePattern.yearMonthDay,
      ]),
      docType: formType(text),
      variant: 'UPP',
    }),
    group: zusFormGroup(),
    id: 'ZUS_FORM_UPP',
    isSecondary: true,
    party: 'ZUS',
    place: placeInFolder(COMPANY_ZUS),
    when: {
      all: [
        /Po[sś]wiadczenie/i,
      ],
      any: [
        /ZUS ZUA/,
        /ZUS ZWUA/,
        /ZUS ZZA/,
      ],
    },
  },
  filledInForm({
    docType: 'ZWUA',
    id: 'ZUS_ZWUA',
    when: {
      all: [
        /WYREJESTROWANIE Z UBEZPIECZE[NŃ]/i,
        /ZUS ZWUA/,
      ],
    },
  }),
  filledInForm({
    docType: 'ZUA',
    id: 'ZUS_ZUA',
    when: {
      all: [
        /ZUS ZUA/,
        /ZG[LŁ]OSZENIE DO UBEZPIECZE[NŃ]/i,
      ],
    },
  }),
  {
    docType: 'ZZA',
    extensions: [
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /<p3>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)<\/p3>/,
      ]),
    }),
    group: zusFormGroup('ZZA'),
    id: 'ZUS_ZZA_XML',
    party: 'ZUS',
    place: placeInFolder(COMPANY_ZUS),
    when: {
      all: [
        /CEIDG-ZUS/,
        /ZUSZZA/,
      ],
    },
  },
  filledInForm({
    docType: 'ZZA',
    extraDates: [
      /Data nadania \(dd ?\/ ?mm ?\/ ?rrrr\) 04\. Nalepka .{1,3} ?(?<d>\d\d)(?<m>\d\d)(?<y>20\d\d)/,
    ],
    id: 'ZUS_ZZA',
    when: {
      all: [
        /ZUS ZZA/,
        /UBEZPIECZENIA ZDROWOTNEGO/i,
      ],
      none: [
        /CEIDG-1 Wniosek/i,
      ],
    },
  }),
];
