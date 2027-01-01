import { Section } from '../../archive/section.ts';
import { Variant } from '../../archive/variant.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { yearMonth } from '../../calendar/month-names.ts';
import { DocType } from '../../documents/doc-type.ts';
import type { DocumentKind, FormInput } from '../../documents/document-kind.ts';
import { Need } from '../../documents/document-kind.ts';
import { dateGroup } from '../../documents/group-key.ts';
import { placeInPeriod } from '../../documents/placement.ts';
import { findLetterDate } from '../../reading/letter-date.ts';

function holidayMonth(text: string): string | undefined {
  const groups = /sk[lł]adek za (?<mn>[a-ząćęłńóśźż]+) (?<y>20\d\d)/i.exec(text)?.groups;
  return groups ? yearMonth(groups.y ?? '', groups.mn ?? '') : undefined;
}

const readLetter = ({ text }: FormInput) => ({
  date: findLetterDate(text),
  period: holidayMonth(text),
});

const OF_ZUS_MONTH = {
  needs: [
    Need.Period,
  ],
  party: 'ZUS',
  place: placeInPeriod(Section.Zus),
  section: Section.Zus,
} as const satisfies Partial<DocumentKind>;

export const zusHolidayKinds: readonly DocumentKind[] = [
  {
    ...OF_ZUS_MONTH,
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
        group: dateGroup('RWS'),
        id: 'ZUS_RWS_UPP',
        isSecondary: true,
        when: {
          all: [
            /Po[sś]wiadczenie/i,
            /Wniosek RWS/i,
          ],
        },
      },
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => {
          const month = /Miesi[aą]c i rok:? (\d\d)\.(20\d\d)/.exec(text);
          return {
            period: month ? `${month[2]}-${month[1]}` : undefined,
          };
        },
        group: dateGroup('RWS'),
        id: 'ZUS_RWS_REQUEST',
        when: {
          all: [
            /RWS/,
            /Wniosek o zwolnienie z obowi[aą]zku op[lł]acenia sk[lł]adek/i,
          ],
        },
      },
    ],
    types: [
      'RWS-Request',
    ],
  },
  {
    ...OF_ZUS_MONTH,
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: readLetter,
        group: dateGroup('ZUSIN'),
        id: 'ZUS_RWS_DECISION',
        when: {
          all: [
            /Dotyczy: wniosku o zwolnienie z op[lł]acenia/i,
          ],
        },
      },
    ],
    types: [
      DocType.RwsDecision,
    ],
  },
  {
    ...OF_ZUS_MONTH,
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: readLetter,
        id: 'ZUS_RWS_INSTRUCTIONS',
        when: {
          all: [
            /zwolnili[sś]my Pa(?:na|ni[aą]|[nń]stwa) z obowi[aą]zku op[lł]acenia sk[lł]adek/i,
          ],
        },
      },
    ],
    types: [
      'RWS-Instructions',
    ],
  },
];
