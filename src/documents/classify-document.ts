import { joinSpacedDigits, normalizeText } from '../text/normalize-text.ts';
import type { Catalog, KnownForm } from './catalog.ts';
import type { Classification, Condition, Extraction } from './document-kind.ts';
import { Confidence } from './document-kind.ts';
import type { SourceDocument } from './source-document.ts';

export const METADATA_DATE = 'date from file metadata';

type Classified = Pick<SourceDocument, 'ext' | 'fallbackDate' | 'isScan' | 'name' | 'text'>;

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

// Why: the first form that matches a document wins, so a specific one stands before a general one.
export function classifyDocument(
  document: Classified,
  { forms }: Catalog,
): Classification | undefined {
  const text = normalizeText(document.text);
  const known = forms.find((candidate) => checkIsForm(candidate, document, text));
  if (!known) {
    return undefined;
  }
  const { form, kind } = known;
  const found =
    form.extract?.({
      ext: document.ext,
      isScan: document.isScan === true,
      name: document.name,
      text,
      tight: joinSpacedDigits(text),
    }) ?? {};
  const date = found.date || document.fallbackDate || undefined;
  const classification: Classification = {
    amount: found.amount,
    confidence: date ? Confidence.High : Confidence.Low,
    currency: found.currency || (found.amount === undefined ? undefined : 'PLN'),
    data: found.data,
    date,
    docType: found.docType || kind.types[0],
    doubts: found.doubts ?? [],
    form,
    group: undefined,
    isPeriodAssumed: found.isPeriodAssumed === true,
    key: found.key || undefined,
    kind,
    notes: notesOf(found, date),
    number: found.number || undefined,
    party: found.party || kind.party,
    period: found.period || undefined,
    section: found.section ?? kind.section,
    variant: found.variant || undefined,
  };
  classification.group = form.group?.(classification);
  return classification;
}
