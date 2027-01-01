import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { yearMonth } from '../../calendar/month-names.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Need, Section } from '../document-rule.ts';
import { dateGroup } from './group-key.ts';
import { findLetterDate } from './letter-date.ts';
import { placeInPeriod } from './placement.ts';

function holidayMonth(text: string): string | undefined {
  const groups = /sk[lł]adek za (?<mn>[a-ząćęłńóśźż]+) (?<y>20\d\d)/i.exec(text)?.groups;
  return groups ? yearMonth(groups.y ?? '', groups.mn ?? '') : undefined;
}

const decisionOrInstructions = ({ text }: { readonly text: string }) => ({
  date: findLetterDate(text),
  period: holidayMonth(text),
});

export const zusHolidayRules: readonly DocumentRule[] = [
  {
    docType: 'RWS-Request',
    extensions: [
      'pdf',
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        DatePattern.delivered,
        DatePattern.yearMonthDay,
      ]),
      variant: 'UPP',
    }),
    group: dateGroup('RWS'),
    id: 'ZUS_RWS_UPP',
    isSecondary: true,
    party: 'ZUS',
    place: placeInPeriod(Section.Zus),
    when: {
      all: [
        /Po[sś]wiadczenie/i,
        /Wniosek RWS/i,
      ],
    },
  },
  {
    docType: 'RWS-Request',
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
    needs: [
      Need.Period,
    ],
    party: 'ZUS',
    place: placeInPeriod(Section.Zus),
    when: {
      all: [
        /RWS/,
        /Wniosek o zwolnienie z obowi[aą]zku op[lł]acenia sk[lł]adek/i,
      ],
    },
  },
  {
    docType: 'RWS-Decision',
    extensions: [
      'pdf',
    ],
    extract: decisionOrInstructions,
    group: dateGroup('ZUSIN'),
    id: 'ZUS_RWS_DECISION',
    needs: [
      Need.Period,
    ],
    party: 'ZUS',
    place: placeInPeriod(Section.Zus),
    when: {
      all: [
        /Dotyczy: wniosku o zwolnienie z op[lł]acenia/i,
      ],
    },
  },
  {
    docType: 'RWS-Instructions',
    extensions: [
      'pdf',
    ],
    extract: decisionOrInstructions,
    id: 'ZUS_RWS_INSTRUCTIONS',
    needs: [
      Need.Period,
    ],
    party: 'ZUS',
    place: placeInPeriod(Section.Zus),
    when: {
      all: [
        /zwolnili[sś]my Pa(?:na|ni[aą]|[nń]stwa) z obowi[aą]zku op[lł]acenia sk[lł]adek/i,
      ],
    },
  },
];
