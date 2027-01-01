import { Section } from '../archive/section.ts';
import { nextMonth } from '../calendar/month.ts';
import { checkCounts } from '../documents/accounting.ts';
import type { Catalog } from '../documents/catalog.ts';
import type { DocumentKind, MonthlyExpectation } from '../documents/document-kind.ts';
import { Money } from '../documents/document-kind.ts';

export interface MonthlyPaper {
  readonly expectation: MonthlyExpectation;
  readonly type: string;
}

export interface MonthlyExpectations {
  readonly dra: MonthlyExpectation | undefined;
  readonly invoice: MonthlyExpectation | undefined;
  readonly papers: readonly MonthlyPaper[];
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
    dra: counting(Money.Due, Section.Zus),
    invoice: counting(Money.Due, Section.Income),
    // Why: a paper of the owner's own counts no money, and only such are expected monthly without it.
    papers: kinds.flatMap(({ accounting, monthly, types: [type] }) =>
      monthly && !accounting
        ? [
            {
              expectation: monthly,
              type,
            },
          ]
        : [],
    ),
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
