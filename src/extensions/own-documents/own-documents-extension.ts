import { Variant } from '../../archive/variant.ts';
import type { Extension } from '../../books/extension.ts';
import { MONEY_PAPER } from '../../books/money-paper.ts';
import { yearOf } from '../../calendar/month.ts';
import { padTwo } from '../../calendar/pad-two.ts';
import type {
  DocumentKind,
  Extraction,
  FormInput,
  YearlyExpectation,
} from '../../documents/document-kind.ts';
import { Certainty, Importance, Need } from '../../documents/document-kind.ts';
import { placeInFolder, placeInYear } from '../../documents/placement.ts';
import { findSigningDate } from '../../reading/signing-date.ts';
import { ANNUAL_FOLDER } from '../../settings/parse-rules.ts';
import type { OwnDocument, Rules, YearlyWait } from '../../settings/rules.ts';
import { readNumber } from '../../text/word-pattern.ts';

// Why: a certificate names the year it is for, and one that does not is issued once that year is over.
const YEAR_MEANT = /(?<!\p{L})(?:за|for|za)(?: \p{L}+){0,2} (20\d\d)(?![\d.-])/iu;

function yearClosed(text: string, date: string | undefined): string | undefined {
  const [, named] = YEAR_MEANT.exec(text) ?? [];
  return named ?? (date === undefined ? undefined : String(Number(yearOf(date)) - 1));
}

const checkClosesYear = ({ folder, yearly }: OwnDocument): boolean =>
  folder === ANNUAL_FOLDER || yearly !== undefined;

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
      period: checkClosesYear(own) ? yearClosed(text, date) : undefined,
      variant: isScan === true ? Variant.SignedPaper : undefined,
    };
  };

// Why: no law asks for the owner's own papers, so a missing one is a warning and never a failure; it
// is waited for from the first year one of them was for.
const yearlyOf = (
  { party, type }: OwnDocument,
  { due, isOptional }: YearlyWait,
): YearlyExpectation => ({
  due,
  importance: isOptional ? Importance.Informative : Importance.Advised,
  isExpected: (rows, year) => {
    const years = rows.filter(({ docType }) => docType === type).map(({ period }) => period);
    return years.length === 0 || years.some((first) => first <= year);
  },
  label: `${type} (${party})`,
});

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
    checkClosesYear(own) ? Need.Period : Need.Date,
  ],
  party: own.party,
  place: placeOfOwn(own),
  types: [
    own.type,
  ],
  ...(own.yearly
    ? {
        yearly: yearlyOf(own, own.yearly),
      }
    : {}),
});

// Why: the rows are tried in the order of the sheet, since a paper may cite the title of another.
export const ownDocumentsExtension = ({ documents }: Rules): Extension => ({
  kinds: documents.map(ownKind),
  name: 'own-documents',
});
