import { Section } from '../archive/section.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { DocumentKind, MonthlyExpectation } from '../documents/document-kind.ts';
import { Money } from '../documents/document-kind.ts';

export interface MonthlyExpectations {
  readonly dra: MonthlyExpectation | undefined;
  readonly pit: MonthlyExpectation | undefined;
  readonly zus: MonthlyExpectation | undefined;
}

export function readExpectations({ kinds }: Catalog): MonthlyExpectations {
  const expected = (test: (kind: DocumentKind) => boolean): MonthlyExpectation | undefined =>
    kinds.find(test)?.monthly;
  const counting = (money: Money, ledger: Section): MonthlyExpectation | undefined =>
    expected((kind) => checkCounts(kind, money, ledger));
  return {
    dra: counting(Money.Due, Section.Zus),
    pit: counting(Money.Paid, Section.Pit),
    zus: counting(Money.Paid, Section.Zus),
  };
}

export const dueDateOf = ({ dueDay }: MonthlyExpectation, month: string): string =>
  `${month}-${dueDay}`;
