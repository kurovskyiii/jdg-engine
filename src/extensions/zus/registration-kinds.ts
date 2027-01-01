import { ArchiveRoot } from '../../archive/archive-layout.ts';
import { Variant } from '../../archive/variant.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { DocumentForm, DocumentKind } from '../../documents/document-kind.ts';
import { Need } from '../../documents/document-kind.ts';
import { zusFormGroup } from '../../documents/group-key.ts';
import { placeInFolder } from '../../documents/placement.ts';

const COMPANY_ZUS = `${ArchiveRoot.Company}/ZUS`;

const FORMS: readonly [
  string,
  ...string[],
] = [
  'ZWUA',
  'ZUA',
  'ZZA',
  'ZCNA',
  'ZIUA',
  'ZFA',
  'ZPA',
  'ZIPA',
  'ZWPA',
  'ZBA',
  'ZAA',
];
const OTHER_FORM = /ZUS (ZCNA|ZIUA|ZFA|ZPA|ZIPA|ZWPA|ZBA|ZAA)\b/;
const XML_FORM = new RegExp(`<ZUS(${FORMS.join('|')})[ >]`);

const formType = (text: string): string =>
  FORMS.find((form) => text.includes(`ZUS ${form}`)) ?? 'ZZA';

interface FilledInForm {
  readonly docType: string;
  readonly extraDates?: readonly RegExp[];
  readonly id: string;
  readonly when: DocumentForm['when'];
}

const filledInForm = ({ id, docType, when, extraDates = [] }: FilledInForm): DocumentForm => ({
  extensions: [
    'pdf',
  ],
  extract: ({ tight }) => ({
    date: findDate(tight, [
      DatePattern.filledIn,
      ...extraDates,
    ]),
    docType,
  }),
  group: zusFormGroup(docType),
  id,
  when,
});

const forms: readonly DocumentForm[] = [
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
      variant: Variant.Upp,
    }),
    group: zusFormGroup(),
    id: 'ZUS_FORM_UPP',
    isSecondary: true,
    when: {
      all: [
        /Po[sś]wiadczenie/i,
      ],
      any: [
        /ZUS Z(?:UA|WUA|ZA)/,
        OTHER_FORM,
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
    extensions: [
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /<p3>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)<\/p3>/,
      ]),
      docType: 'ZZA',
    }),
    group: zusFormGroup('ZZA'),
    id: 'ZUS_ZZA_XML',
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
  {
    extensions: [
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /data_utworzenia_KEDU>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
      ]),
      docType: XML_FORM.exec(text)?.[1],
    }),
    group: zusFormGroup(),
    id: 'ZUS_FORM_XML',
    when: {
      all: [
        /<KEDU/i,
        XML_FORM,
      ],
      none: [
        /ZUSDRA/,
      ],
    },
  },
  {
    extensions: [
      'pdf',
    ],
    extract: ({ text, tight }) => ({
      date: findDate(tight, [
        DatePattern.filledIn,
      ]),
      docType: OTHER_FORM.exec(text)?.[1],
    }),
    group: zusFormGroup(),
    id: 'ZUS_FORM',
    when: {
      all: [
        /ZAK[LŁ]AD UBEZPIECZE[NŃ]/,
        /DANE ORGANIZACYJNE/i,
        OTHER_FORM,
      ],
    },
  },
];

// Why: the forms that register an owner, his insurance and his accounts differ in the code only.
export const zusRegistrationKinds: readonly DocumentKind[] = [
  {
    forms,
    needs: [
      Need.Date,
    ],
    party: 'ZUS',
    place: placeInFolder(COMPANY_ZUS),
    types: FORMS,
  },
];
