import { ArchiveRoot } from '../../archive/archive-layout.ts';
import type { Extension } from '../../books/extension.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { DocumentKind } from '../../documents/document-kind.ts';
import { placeInFolder } from '../../documents/placement.ts';
import { ersteTransfers } from './erste-transfers.ts';

const accountKinds: readonly DocumentKind[] = [
  {
    forms: [
      {
        extensions: [
          'pdf',
        ],
        extract: ({ text }) => {
          const bank = /Erste/i.test(text) ? 'Erste' : 'Bank';
          return {
            date: findDate(text, [
              DatePattern.dayMonthYear,
            ]),
            party: /Santander/i.test(text) ? 'Santander' : bank,
            variant: /Data for a foreign transfer/i.test(text) ? 'EN' : 'PL',
          };
        },
        id: 'BANK_DETAILS',
        when: {
          any: [
            /Dane do przelewu zagranicznego/i,
            /Data for a foreign transfer/i,
          ],
        },
      },
    ],
    place: placeInFolder(`${ArchiveRoot.Company}/Bank`),
    types: [
      'Account-Details',
    ],
  },
];

export const ersteExtension: Extension = {
  kinds: accountKinds,
  name: 'Erste Bank Polska',
  transfers: ersteTransfers,
};
