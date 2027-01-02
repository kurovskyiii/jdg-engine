import { Variant } from '../../archive/variant.ts';
import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { DocumentForm } from '../../documents/document-kind.ts';
import { dateGroup } from '../../documents/group-key.ts';

// Why: ZUS confirms every letter and application by the same form, which only names what it confirms.
export const confirmationForm = ({
  group,
  id,
  of,
}: {
  readonly group: string;
  readonly id: string;
  readonly of: RegExp;
}): DocumentForm => ({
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
  group: dateGroup(group),
  id,
  isSecondary: true,
  when: {
    all: [
      /Po[sś]wiadczenie/i,
      of,
    ],
  },
});
