import { Variant } from '../../archive/variant.ts';
import type { Extension } from '../../books/extension.ts';
import { MONEY_PAPER } from '../../books/money-paper.ts';
import { yearOf } from '../../calendar/month.ts';
import { padTwo } from '../../calendar/pad-two.ts';
import type { DocumentKind, Extraction, FormInput } from '../../documents/document-kind.ts';
import { Certainty, Need } from '../../documents/document-kind.ts';
import { placeInFolder, placeInYear } from '../../documents/placement.ts';
import { findSigningDate } from '../../reading/signing-date.ts';
import { ANNUAL_FOLDER } from '../../settings/parse-documents.ts';
import type { OwnDocument, Rules } from '../../settings/rules.ts';
import { readNumber } from '../../text/word-pattern.ts';

// Why: a certificate names the year it is for, and one that does not is issued once that year is over.
const YEAR_MEANT = /(?<!\p{L})(?:за|for|za)(?: \p{L}+){0,2} (20\d\d)(?![\d.-])/iu;

function yearClosed(text: string, date: string | undefined): string | undefined {
  const [, named] = YEAR_MEANT.exec(text) ?? [];
  return named ?? (date === undefined ? undefined : String(Number(yearOf(date)) - 1));
}

function numberedType({ titles, type }: OwnDocument, text: string): string | undefined {
  const number = titles
    .map((title) => title.exec(text)?.groups?.number)
    .find((found) => found !== undefined);
  return number === undefined ? undefined : `${type}-${padTwo(readNumber(number))}`;
}

const readOwn =
  (own: OwnDocument) =>
  ({ text, isScan }: FormInput): Extraction => {
    const date = findSigningDate(text);
    const docType = own.titles.length > 0 ? numberedType(own, text) : own.type;
    return {
      date,
      docType: docType ?? own.type,
      doubts:
        docType === undefined
          ? [
              'number not read',
            ]
          : [],
      period: own.closesYear ? yearClosed(text, date) : undefined,
      variant: isScan === true ? Variant.SignedPaper : undefined,
    };
  };

const placeOfOwn = ({ folder }: OwnDocument): DocumentKind['place'] =>
  folder === ANNUAL_FOLDER ? placeInYear : placeInFolder(folder);

const ownKind = (own: OwnDocument): DocumentKind => ({
  forms: [
    {
      certainty: Certainty.Described,
      extensions: [
        'pdf',
        'png',
        'jpg',
        'jpeg',
      ],
      extract: readOwn(own),
      id: `OWN_${own.type}`,
      when: {
        all: [
          ...own.words,
          ...(own.titles.length > 0
            ? [
                own.titles,
              ]
            : []),
        ].map((ways) => ({
          test: (text) => ways.some((way) => way.test(text)),
        })),
        none: MONEY_PAPER,
      },
    },
  ],
  needs: [
    own.closesYear ? Need.Period : Need.Date,
  ],
  party: own.party,
  place: placeOfOwn(own),
  types: [
    own.type,
  ],
});

// Why: the rows are tried in the order of the sheet, since a paper may cite the title of another.
export const ownDocumentsExtension = ({ documents }: Rules): Extension => ({
  kinds: documents.map(ownKind),
  name: 'own-documents',
});
