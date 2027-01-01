import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import { FolderPath } from '../../settings/archive-layout.ts';
import type { Owner } from '../../settings/settings.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Need, Section } from '../document-rule.ts';
import { DRA_TOTAL, parseDraFigures } from '../parse-dra-figures.ts';
import { draGroup } from './group-key.ts';
import { placeInFolder, placeInPeriod } from './placement.ts';

const ORIGINAL = '01';

const correction = (key: string | undefined): string | undefined =>
  key !== undefined && key !== ORIGINAL ? `Correction-${key}` : undefined;

const uppRule: DocumentRule = {
  docType: 'DRA',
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
      variant: 'UPP',
    };
  },
  group: draGroup,
  id: 'ZUS_DRA_UPP',
  isSecondary: true,
  party: 'ZUS',
  place: placeInPeriod(Section.Zus),
  when: {
    all: [
      /Po[sś]wiadczenie/i,
      /Identyfikator ZUS DRA/i,
    ],
  },
};

const keduRule: DocumentRule = {
  docType: 'DRA',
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
  needs: [
    Need.Period,
  ],
  party: 'ZUS',
  place: placeInPeriod(Section.Zus),
  when: {
    all: [
      /<KEDU/i,
      /ZUSDRA/,
    ],
  },
};

const infaktCopyRule = (owner: Owner): DocumentRule => ({
  docType: 'DRA',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => {
    const id = /^6 (\d\d) (\d\d)(20\d\d)/.exec(text);
    return {
      key: id?.[1],
      period: id ? `${id[3]}-${id[2]}` : undefined,
      variant: 'InFakt-Copy',
    };
  },
  group: draGroup,
  id: 'ZUS_DRA_INFAKT_COPY',
  isSecondary: true,
  party: 'ZUS',
  place: placeInFolder(FolderPath.Duplicates),
  when: {
    all: [
      new RegExp(String.raw`^6 01 \d{6} ${owner.nip}`),
    ],
  },
});

const pdfRule: DocumentRule = {
  docType: 'DRA',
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
  needs: [
    Need.Period,
  ],
  party: 'ZUS',
  place: placeInPeriod(Section.Zus),
  when: {
    all: [
      /DEKLARACJA ROZLICZENIOWA/i,
      /ZUS DRA/,
    ],
  },
};

export const zusDeclarationRules = (owner: Owner): DocumentRule[] => [
  uppRule,
  keduRule,
  infaktCopyRule(owner),
  pdfRule,
];
