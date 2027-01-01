import { ArchiveRoot } from '../../archive/archive-layout.ts';
import type { IndexRow } from '../../archive/index-row.ts';
import { readPeriodFolder, Section } from '../../archive/section.ts';
import { Variant } from '../../archive/variant.ts';
import { DUE_DAY } from '../../books/due-day.ts';
import type { Extension } from '../../books/extension.ts';
import { yearOf } from '../../calendar/month.ts';
import { padTwo } from '../../calendar/pad-two.ts';
import { DocType } from '../../documents/doc-type.ts';
import type { DocumentKind, Extraction, FormInput } from '../../documents/document-kind.ts';
import { Certainty, Importance, Need } from '../../documents/document-kind.ts';
import { placeInFolder, placeInYear } from '../../documents/placement.ts';
import { findSigningDate } from '../../reading/signing-date.ts';
import { ANNUAL_FOLDER } from '../../settings/parse-rules.ts';
import type { OwnDocument, Rules } from '../../settings/rules.ts';
import { readNumber } from '../../text/word-pattern.ts';

// Why: a certificate names the year it is for, and one that does not is issued once that year is over.
const YEAR_MEANT = /(?<!\p{L})(?:за|for|za)(?: \p{L}+){0,2} (20\d\d)(?![\d.-])/iu;

function yearClosed(text: string, date: string | undefined): string | undefined {
  const [, named] = YEAR_MEANT.exec(text) ?? [];
  return named ?? (date === undefined ? undefined : String(Number(yearOf(date)) - 1));
}

const checkClosesYear = ({ expected, folder }: OwnDocument): boolean =>
  folder === ANNUAL_FOLDER || expected?.every === 'year';

function numberedType({ type, words }: OwnDocument, text: string): string | undefined {
  const number = words
    .flat()
    .map((word) => word.exec(text)?.groups?.number)
    .find((found) => found !== undefined);
  return number === undefined ? undefined : `${type}-${padTwo(readNumber(number))}`;
}

const readOwn =
  (own: OwnDocument) =>
  ({ text, isScan }: FormInput): Extraction => {
    const date = findSigningDate(text);
    const docType = own.isNumbered ? numberedType(own, text) : own.type;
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

const checkIsSale = ({ docType, folder }: IndexRow): boolean =>
  docType === DocType.Invoice && readPeriodFolder(folder)?.section === Section.Income;

// Why: no law asks for the owner's own papers, so a missing one is a warning and never a failure.
const importanceOf = (isOptional: boolean): Importance =>
  isOptional ? Importance.Informative : Importance.Advised;

function expectationOf({
  expected,
  party,
  type,
}: OwnDocument): Pick<DocumentKind, 'monthly' | 'yearly'> {
  if (!expected) {
    return {};
  }
  const importance = importanceOf(expected.isOptional);
  return expected.every === 'month'
    ? {
        monthly: {
          dueDay: DUE_DAY,
          importance,
          monthsLater: 1,
        },
      }
    : {
        yearly: {
          due: expected.due,
          importance,
          isExpected: (rows, year) =>
            rows.some((row) => checkIsSale(row) && yearOf(row.date) === year),
          label: `${type} (${party})`,
        },
      };
}

function placeOfOwn(own: OwnDocument): DocumentKind['place'] {
  const { folder, party } = own;
  if (folder !== undefined && folder !== ANNUAL_FOLDER) {
    return placeInFolder(folder);
  }
  return checkClosesYear(own) ? placeInYear : placeInFolder(`${ArchiveRoot.Contracts}/${party}`);
}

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
      id: `RULE_${own.type}`,
      when: {
        all: own.words.map((ways) => ({
          test: (text) => ways.some((way) => way.test(text)),
        })),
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
  ...expectationOf(own),
});

// Why: the rows are tried in the order of the sheet, since a paper may cite the title of another.
export const ownDocumentsExtension = ({ documents }: Rules): Extension => ({
  kinds: documents.map(ownKind),
  name: 'own-documents',
});
