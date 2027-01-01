import type { Section } from '../archive/section.ts';
import type { DocumentKind, Money } from './document-kind.ts';

export const checkCounts = (
  kind: DocumentKind | undefined,
  money: Money,
  ...ledgers: readonly Section[]
): boolean => kind?.accounting?.money === money && ledgers.includes(kind.accounting.ledger);
