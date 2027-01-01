import { joinSpacedDigits, normalizeText } from '../text/normalize-text.ts';
import type { Catalog, KnownForm } from './catalog.ts';
import type {
  Classification,
  Condition,
  DocumentForm,
  DocumentKind,
  Extraction,
  FormInput,
} from './document-kind.ts';
import { BOOKS_CURRENCY, Confidence } from './document-kind.ts';
import type { SourceDocument } from './source-document.ts';

export const METADATA_DATE = 'date from file metadata';

type Classified = Pick<SourceDocument, 'ext' | 'fallbackDate' | 'isScan' | 'text'>;

const checkMeetsCondition = ({ all = [], any, none = [] }: Condition, text: string): boolean =>
  all.every((matcher) => matcher.test(text)) &&
  (any === undefined || any.some((matcher) => matcher.test(text))) &&
  !none.some((matcher) => matcher.test(text));

const checkIsForm = ({ form }: KnownForm, document: Classified, text: string): boolean =>
  form.extensions.includes(document.ext) && checkMeetsCondition(form.when, text);

function notesOf(found: Extraction, date: string | undefined): string[] {
  const notes: string[] = [];
  if (found.date === undefined && date !== undefined) {
    notes.push(METADATA_DATE);
  }
  notes.push(...(found.notes ?? []));
  if (date === undefined) {
    notes.push('no date');
  }
  return notes;
}

const inputOf = (document: Classified, text: string): FormInput => ({
  ext: document.ext,
  isScan: document.isScan === true,
  text,
  tight: joinSpacedDigits(text),
});

interface Reading {
  readonly form: DocumentForm;
  readonly found: Extraction;
  readonly kind: DocumentKind;
}

// Why: the first form that matches a document wins, so a specific one stands before a general one.
function readDocument(document: Classified, text: string, catalog: Catalog): Reading | undefined {
  for (const known of catalog.forms) {
    if (checkIsForm(known, document, text)) {
      const found = known.form.extract?.(inputOf(document, text)) ?? {};
      const kind = known.kind ?? catalog.kindOfType(found.docType ?? '', found.section);
      if (kind) {
        return {
          form: known.form,
          found,
          kind,
        };
      }
    }
  }
  return undefined;
}

export function classifyDocument(
  document: Classified,
  catalog: Catalog,
): Classification | undefined {
  const reading = readDocument(document, normalizeText(document.text), catalog);
  if (!reading) {
    return undefined;
  }
  const { form, found, kind } = reading;
  const date = found.date ?? document.fallbackDate;
  const classification: Classification = {
    amount: found.amount,
    confidence: date ? Confidence.High : Confidence.Low,
    currency: found.currency ?? (found.amount === undefined ? undefined : BOOKS_CURRENCY),
    data: found.data,
    date,
    docType: found.docType ?? kind.types[0],
    doubts: found.doubts ?? [],
    due: found.due,
    form,
    group: undefined,
    isPeriodAssumed: found.isPeriodAssumed === true,
    key: found.key,
    kind,
    notes: notesOf(found, date),
    number: found.number,
    original: found.original,
    party: found.party ?? kind.party,
    period: found.period,
    section: found.section ?? kind.section,
    variant: found.variant,
  };
  classification.group = form.group?.(classification);
  return classification;
}
