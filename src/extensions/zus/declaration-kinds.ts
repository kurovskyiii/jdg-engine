import { Section } from '../../archive/section.ts';
import { Variant } from '../../archive/variant.ts';
import { MONTH_CLOSES } from '../../calendar/deadline.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { DocType } from '../../documents/doc-type.ts';
import type { DocumentForm, DocumentKind } from '../../documents/document-kind.ts';
import { Importance, Money, Need } from '../../documents/document-kind.ts';
import { draGroup } from '../../documents/group-key.ts';
import { placeInPeriod } from '../../documents/placement.ts';
import { Every } from '../../settings/rules.ts';
import { DRA_TOTAL, parseDraFigures } from './parse-dra-figures.ts';

const ORIGINAL = '01';

const correction = (key: string | undefined): string | undefined =>
  key !== undefined && key !== ORIGINAL ? `${Variant.Correction}-${key}` : undefined;

const confirmation: DocumentForm = {
  extensions: [
    'pdf',
    'zip',
    'xml',
  ],
  extract: ({ text, ext }) => {
    const id = /Identyfikator ZUS DRA[\s\S]{0,160}?(\d\d) (\d\d)-(20\d\d)/.exec(text);
    return {
      data: ext === 'zip' ? parseDraFigures(text) : undefined,
      date: findDate(text, [
        DatePattern.delivered,
        /DataOdbioru>?(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
        DatePattern.yearMonthDay,
      ]),
      key: id?.[1],
      period: id ? `${id[3]}-${id[2]}` : undefined,
      variant: Variant.Upp,
    };
  },
  group: draGroup,
  id: 'ZUS_DRA_UPP',
  isSecondary: true,
  when: {
    all: [
      /Po[sś]wiadczenie/i,
      /Identyfikator ZUS DRA/i,
    ],
  },
};

const keduXml: DocumentForm = {
  extensions: [
    'xml',
  ],
  extract: ({ text }) => {
    const id =
      /<ZUSDRA[^>]*>\s?<I>\s?<p1>\d+<\/p1>\s?<p2>\s?<p1>(\d\d)<\/p1>\s?<p2>(20\d\d-\d\d)<\/p2>/.exec(
        text,
      );
    const total = DRA_TOTAL.exec(text)?.[1];
    const data = parseDraFigures(text);
    return {
      amount: total === undefined ? undefined : Number(total),
      data,
      date: findDate(text, [
        /<XIII>\s?<p1>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
        /data_utworzenia_KEDU>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
      ]),
      doubts:
        data === undefined || total === undefined
          ? [
              'declared amounts not read',
            ]
          : [],
      key: id?.[1],
      period: id?.[2],
      variant: correction(id?.[1]),
    };
  },
  group: draGroup,
  id: 'ZUS_DRA_KEDU_XML',
  when: {
    all: [
      /<KEDU/i,
      /ZUSDRA/,
    ],
  },
};

const printout: DocumentForm = {
  extensions: [
    'pdf',
  ],
  extract: ({ tight }) => {
    const id =
      /Identyfikator deklaracji \(numer\/mm\/rrrr\).{0,140}?(\d{2})(\d{2})\/(20\d{2})/.exec(tight);
    return {
      key: id?.[1],
      period: id ? `${id[3]}-${id[2]}` : undefined,
      variant: correction(id?.[1]),
    };
  },
  group: draGroup,
  id: 'ZUS_DRA_PDF',
  when: {
    all: [
      /DEKLARACJA ROZLICZENIOWA/i,
      /ZUS DRA/,
    ],
  },
};

export const zusDeclarationKinds: readonly DocumentKind[] = [
  {
    accounting: {
      ledger: Section.Zus,
      money: Money.Due,
    },
    expected: [
      {
        confirmedBy: Variant.Upp,
        deadline: MONTH_CLOSES,
        every: Every.Month,
        importance: Importance.Required,
        label: 'DRA',
      },
      // Why: the DRA for April settles the health contributions of the whole year before.
      {
        deadline: {
          monthDay: '05-20',
        },
        every: Every.Year,
        importance: Importance.Required,
        label: 'DRA for April (annual health settlement)',
        periodOf: (year) => `${Number(year) + 1}-04`,
      },
    ],
    figures: {
      files: /(?<!_UPP)\.xml$|_UPP\.zip$/i,
      read: parseDraFigures,
    },
    forms: [
      confirmation,
      keduXml,
      printout,
    ],
    needs: [
      Need.Period,
    ],
    party: 'ZUS',
    place: placeInPeriod(Section.Zus),
    section: Section.Zus,
    types: [
      DocType.Dra,
    ],
  },
];
