import { Section } from '../archive/section.ts';
import { nextMonth } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import { DocType } from '../documents/doc-type.ts';
import type { DocumentKind, MonthlyExpectation } from '../documents/document-kind.ts';
import { Money } from '../documents/document-kind.ts';

export interface MonthlyExpectations {
  readonly act: MonthlyExpectation | undefined;
  readonly dra: MonthlyExpectation | undefined;
  readonly invoice: MonthlyExpectation | undefined;
  readonly pit: MonthlyExpectation | undefined;
  readonly received: MonthlyExpectation | undefined;
  readonly zus: MonthlyExpectation | undefined;
}

export function readExpectations({ kinds }: Catalog): MonthlyExpectations {
  const expected = (test: (kind: DocumentKind) => boolean): MonthlyExpectation | undefined =>
    kinds.find(test)?.monthly;
  const counting = (money: Money, ledger: Section): MonthlyExpectation | undefined =>
    expected((kind) => checkCounts(kind, money, ledger));
  return {
    act: expected(({ types }) => types.includes(DocType.Act)),
    dra: counting(Money.Due, Section.Zus),
    invoice: counting(Money.Due, Section.Income),
    pit: counting(Money.Paid, Section.Pit),
    received: counting(Money.Paid, Section.Income),
    zus: counting(Money.Paid, Section.Zus),
  };
}

export function dueDateOf({ dueDay, monthsLater = 0 }: MonthlyExpectation, month: string): string {
  let due = month;
  for (let later = 0; later < monthsLater; later += 1) {
    due = nextMonth(due);
  }
  return `${due}-${dueDay}`;
}
