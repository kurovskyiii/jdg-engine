import { joinSpacedDigits, normalizeText } from '../text/normalize-text.ts';
import type { Classification, Condition, DocumentRule, Extraction } from './document-rule.ts';
import { Confidence } from './document-rule.ts';
import type { SourceDocument } from './source-document.ts';

export const METADATA_DATE = 'date from file metadata';

type Classified = Pick<SourceDocument, 'ext' | 'fallbackDate' | 'isScan' | 'name' | 'text'>;

const checkMeetsCondition = ({ all = [], any, none = [] }: Condition, text: string): boolean =>
  all.every((matcher) => matcher.test(text)) &&
  (any === undefined || any.some((matcher) => matcher.test(text))) &&
  !none.some((matcher) => matcher.test(text));

const checkRuleMatches = (rule: DocumentRule, document: Classified, text: string): boolean =>
  rule.extensions.includes(document.ext) && checkMeetsCondition(rule.when, text);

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

export function classifyDocument(
  document: Classified,
  rules: readonly DocumentRule[],
): Classification | undefined {
  const text = normalizeText(document.text);
  const rule = rules.find((candidate) => checkRuleMatches(candidate, document, text));
  if (!rule) {
    return undefined;
  }
  const found =
    rule.extract?.({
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
    docType: found.docType || rule.docType,
    doubts: found.doubts ?? [],
    group: undefined,
    isPeriodAssumed: found.isPeriodAssumed === true,
    key: found.key || undefined,
    notes: notesOf(found, date),
    number: found.number || undefined,
    party: found.party || rule.party,
    period: found.period || undefined,
    rule,
    section: found.section,
    variant: found.variant || undefined,
  };
  classification.group = rule.group?.(classification);
  return classification;
}
