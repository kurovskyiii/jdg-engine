import { ArchiveRoot } from '../../archive/archive-layout.ts';
import { Variant } from '../../archive/variant.ts';
import type { Extension } from '../../books/extension.ts';
import { findDate } from '../../calendar/iso-date.ts';
import type { DocumentKind } from '../../documents/document-kind.ts';
import { dateGroup } from '../../documents/group-key.ts';
import { placeInFolder } from '../../documents/placement.ts';

const COMPANY_CEIDG = `${ArchiveRoot.Company}/CEIDG`;

const ceidgKinds: readonly DocumentKind[] = [
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => ({
          date: findDate(text, [
            /Data i czas dor[eę]czenia: (?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
          ]),
          variant: Variant.Upo,
        }),
        group: dateGroup('CEIDG'),
        id: 'CEIDG_UPO_PDF',
        isSecondary: true,
        when: {
          all: [
            /URZ.DOWE PO.WIADCZENIE ODBIORU/i,
            /Ministerstwo Rozwoju/i,
          ],
        },
      },
      {
        extensions: [
          'xml',
        ],
        extract: ({ text }) => ({
          date: findDate(text, [
            /<doc_creation_date>(?<d>\d\d)\.(?<m>\d\d)\.(?<y>20\d\d)/,
          ]),
          variant: Variant.Upo,
        }),
        group: dateGroup('CEIDG'),
        id: 'CEIDG_UPO_XML',
        isSecondary: true,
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
        when: {
          all: [
            /CEIDG-1 Wniosek do Centralnej Ewidencji/i,
          ],
        },
      },
    ],
    party: 'CEIDG',
    place: placeInFolder(COMPANY_CEIDG),
    types: [
      'Application',
      'Application-Register',
      'Application-Update',
    ],
  },
  {
    forms: [
      {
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
        when: {
          all: [
            /Centralna Ewidencja i Informacja o Dzia[lł]alno[sś]ci Gospodarczej Rzeczypospolitej Polskiej/i,
          ],
        },
      },
    ],
    party: 'CEIDG',
    place: placeInFolder(COMPANY_CEIDG),
    types: [
      'Extract',
    ],
  },
];

export const ceidgExtension: Extension = {
  kinds: ceidgKinds,
  name: 'CEIDG',
};
