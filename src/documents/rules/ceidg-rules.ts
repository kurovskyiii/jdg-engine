import { findDate } from '../../calendar/iso-date.ts';
import type { DocumentRule } from '../document-rule.ts';
import { dateGroup } from './group-key.ts';
import { placeInFolder } from './placement.ts';

const COMPANY_CEIDG = 'Company/CEIDG';

export const ceidgRules: readonly DocumentRule[] = [
  {
    docType: 'Application',
    extensions: [
      'pdf',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /Data i czas dor[eę]czenia: (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
      ]),
      variant: 'UPO',
    }),
    group: dateGroup('CEIDG'),
    id: 'CEIDG_UPO_PDF',
    isSecondary: true,
    party: 'CEIDG',
    place: placeInFolder(COMPANY_CEIDG),
    when: {
      all: [
        /URZ.DOWE PO.WIADCZENIE ODBIORU/i,
        /Ministerstwo Rozwoju/i,
      ],
    },
  },
  {
    docType: 'Application',
    extensions: [
      'xml',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /<doc_creation_date>(?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
      ]),
      variant: 'UPO',
    }),
    group: dateGroup('CEIDG'),
    id: 'CEIDG_UPO_XML',
    isSecondary: true,
    party: 'CEIDG',
    place: placeInFolder(COMPANY_CEIDG),
    when: {
      all: [
        /ceidg\.gov\.pl\/CEIDG\/Xsl/i,
        /<upo/,
      ],
    },
  },
  {
    extensions: [
      'pdf',
    ],
    extract: ({ text, tight }) => ({
      date: findDate(tight, [
        /Data z[lł]o[zż]enia(?: wniosku)? (?<d>\d\d)-(?<m>\d\d)-(?<y>20\d\d)/,
      ]),
      docType: /✕ Wniosek o wpis do CEIDG/.test(text)
        ? 'Application-Register'
        : 'Application-Update',
    }),
    group: dateGroup('CEIDG'),
    id: 'CEIDG_APPLICATION',
    party: 'CEIDG',
    place: placeInFolder(COMPANY_CEIDG),
    when: {
      all: [
        /CEIDG-1 Wniosek do Centralnej Ewidencji/i,
      ],
    },
  },
  {
    docType: 'Extract',
    extensions: [
      'pdf',
    ],
    extract: ({ text }) => ({
      date: findDate(text, [
        /(?:wygenerowano|was generated):? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
      ]),
      variant: /Basic information/.test(text) ? 'EN' : 'PL',
    }),
    id: 'CEIDG_EXTRACT',
    party: 'CEIDG',
    place: placeInFolder(COMPANY_CEIDG),
    when: {
      all: [
        /Centralna Ewidencja i Informacja o Dzia[lł]alno[sś]ci Gospodarczej Rzeczypospolitej Polskiej/i,
      ],
    },
  },
];
