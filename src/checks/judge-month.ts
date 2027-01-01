import type { IndexRow } from '../archive/index-row.ts';
import { DUE_DAY } from '../books/due-day.ts';
import { monthOf, nextMonth } from '../calendar/month.ts';
import { DocType } from '../documents/doc-type.ts';
import type { MonthlyExpectation } from '../documents/document-kind.ts';
import type { Awaited } from './awaited-documents.ts';
import { describeRow } from './match-income.ts';
import type { MonthFigures, MonthRecord, MonthStatuses } from './month-record.ts';
import type { MonthlyExpectations } from './monthly-expectations.ts';
import { dueDateOf } from './monthly-expectations.ts';
import { Status, worstStatus } from './status.ts';

const CENT = 0.01;

interface Day {
  readonly month: string;
  readonly today: string;
}

export interface Judgement {
  readonly expected: MonthlyExpectations;
  readonly today: string;
}

// Why: until its deadline a missing document is still to come, not missing.
function untilDue(
  verdict: Verdict,
  expectation: MonthlyExpectation | undefined,
  { month, today }: Day,
): Verdict {
  const [status, issue] = verdict;
  return status === Status.Bad && expectation && today < dueDateOf(expectation, month)
    ? [
        Status.Pending,
        issue,
      ]
    : verdict;
}

type Verdict = readonly [
  Status,
  string | undefined,
];

const money = (amount: number): string => amount.toFixed(2);

const NOTHING: Verdict = [
  Status.NotApplicable,
  undefined,
];

// Why: what the owner asked to wait for is his wish and no law, so a missing one only warns.
function judgeAwaited(awaited: readonly Awaited[]): Verdict {
  const missing = awaited.filter(({ status }) => status !== Status.Ok);
  const overdue = missing.filter(({ status }) => status === Status.Bad);
  if (overdue.length > 0) {
    return [
      Status.Warn,
      overdue.map(({ label }) => label).join('; '),
    ];
  }
  return missing.length > 0
    ? [
        Status.Pending,
        undefined,
      ]
    : NOTHING;
}

function judgeInvoice({ awaited, income: { invoices } }: MonthFigures): Verdict {
  const verdict = judgeAwaited(awaited.filter(({ type }) => type === DocType.Invoice));
  return verdict === NOTHING && invoices.length > 0
    ? [
        Status.Ok,
        undefined,
      ]
    : verdict;
}

// Why: a client has until the date on the invoice, and the bank a few days more; without that date
// the invoice waits until its month is checked.
const GRACE_DAYS = 5;
const DAY_MS = 86_400_000;
const ISO_LENGTH = 10;

const payableUntil = ({ date, due }: IndexRow): string =>
  due === ''
    ? `${nextMonth(monthOf(date))}-${DUE_DAY}`
    : new Date(Date.parse(due) + GRACE_DAYS * DAY_MS).toISOString().slice(0, ISO_LENGTH);

function judgeReceived({ income }: MonthFigures, today: string): Verdict {
  const overdue = income.unpaid.filter((invoice) => payableUntil(invoice) < today);
  if (overdue.length > 0) {
    return [
      Status.Bad,
      overdue.map((invoice) => `no payment for the invoice ${describeRow(invoice)}`).join('; '),
    ];
  }
  if (income.strays.length > 0) {
    return [
      Status.Warn,
      income.strays.join('; '),
    ];
  }
  if (income.invoices.length === 0) {
    return NOTHING;
  }
  return [
    income.unpaid.length > 0 ? Status.Pending : Status.Ok,
    undefined,
  ];
}

function judgeDiff({ income: { diffPct, unusual } }: MonthFigures): Verdict {
  if (unusual.length > 0) {
    return [
      Status.Warn,
      unusual.join('; '),
    ];
  }
  return diffPct === undefined
    ? NOTHING
    : [
        Status.Ok,
        undefined,
      ];
}

// Why: an optional paper is shown as missing in its column and never touches the month.
function shownPapers({ awaited }: MonthFigures): Status {
  const papers = awaited.filter(({ type }) => type !== DocType.Invoice);
  return papers.length > 0 ? worstStatus(papers.map(({ status }) => status)) : Status.NotApplicable;
}

function judgeExpenses({ expenses: { issues, total }, unchecked }: MonthFigures): Verdict {
  const doubts = unchecked.expenses;
  if (issues.length > 0 || doubts.length > 0) {
    return [
      issues.length > 0 ? Status.Bad : Status.Warn,
      [
        ...issues,
        ...doubts,
      ].join('; '),
    ];
  }
  return [
    total ? Status.Ok : Status.NotApplicable,
    undefined,
  ];
}

function judgeZus({ dra, zusPaid, offset, isHoliday, period }: MonthFigures): Verdict {
  if (!zusPaid) {
    return [
      isHoliday ? Status.NotApplicable : Status.Bad,
      `no ZUS payment for ${period}`,
    ];
  }
  const isMatching = !dra || Math.abs(dra - (zusPaid + offset)) < CENT;
  const withOffset = offset ? ` + offset ${money(offset)}` : '';
  return [
    isMatching ? Status.Ok : Status.Bad,
    `ZUS paid ${money(zusPaid)}${withOffset} vs DRA ${money(dra)}`,
  ];
}

function judgePit({ pit5, pitPaid, period }: MonthFigures): Verdict {
  if (!pit5) {
    return [
      Status.NotApplicable,
      undefined,
    ];
  }
  const isPaid = Boolean(pitPaid) && Math.abs(pit5 - pitPaid) < CENT;
  return [
    isPaid ? Status.Ok : Status.Bad,
    pitPaid ? `PIT paid ${pitPaid} vs PIT-5 ${pit5}` : `no PIT payment for ${period}`,
  ];
}

function judgeHealth({ health }: MonthFigures): Verdict {
  if (health.status !== Status.Warn) {
    return [
      health.status,
      undefined,
    ];
  }
  return [
    health.status,
    `health base in DRA ${money(health.base)} ≠ income of ${health.incomeMonth} ${money(health.expected)}`,
  ];
}

function judgeDeclaration({ hasDra, hasUpp, period }: MonthFigures): readonly [
  Verdict,
  Verdict,
] {
  const dra: Verdict = [
    hasDra ? Status.Ok : Status.Bad,
    `no DRA for ${period}`,
  ];
  const upp: Verdict = hasDra
    ? [
        hasUpp ? Status.Ok : Status.Bad,
        `no UPP for DRA ${period}`,
      ]
    : [
        Status.NotApplicable,
        undefined,
      ];
  return [
    dra,
    upp,
  ];
}

const problemOf = ([status, issue]: Verdict): string[] =>
  issue !== undefined && (status === Status.Bad || status === Status.Warn)
    ? [
        issue,
      ]
    : [];

export function judgeMonth(figures: MonthFigures, judgement: Judgement): MonthRecord {
  const { expected, today } = judgement;
  const day: Day = {
    month: figures.month,
    today,
  };
  const invoice = judgeInvoice(figures);
  const received = judgeReceived(figures, today);
  const papers = judgeAwaited(
    figures.awaited.filter(({ isOptional, type }) => !isOptional && type !== DocType.Invoice),
  );
  const diff = judgeDiff(figures);
  const expenses = judgeExpenses(figures);
  const [draVerdict, uppVerdict] = judgeDeclaration(figures);
  const dra = untilDue(draVerdict, expected.dra, day);
  const upp = untilDue(uppVerdict, expected.dra, day);
  // Why: a payment that does not match its declaration is wrong at once, whatever the date.
  const zus = figures.zusPaid ? judgeZus(figures) : untilDue(judgeZus(figures), expected.zus, day);
  const pit = figures.pitPaid ? judgePit(figures) : untilDue(judgePit(figures), expected.pit, day);
  const health = judgeHealth(figures);
  const issues = [
    ...problemOf(invoice),
    ...problemOf(received),
    ...problemOf(papers),
    ...problemOf(diff),
    ...(figures.income.fee
      ? [
          `bank fee ${money(figures.income.fee)} (Adjustments)`,
        ]
      : []),
    ...problemOf(expenses),
    ...problemOf(dra),
    ...problemOf(upp),
    ...problemOf(zus),
    ...(figures.offset
      ? [
          `ZUS offset ${money(figures.offset)} (Adjustments)`,
        ]
      : []),
    ...problemOf(pit),
    ...problemOf(health),
    ...figures.unchecked.other,
  ];
  const judged = [
    papers,
    invoice,
    received,
    diff,
    expenses,
    dra,
    upp,
    zus,
    pit,
    health,
  ].map(([status]) => status);
  if (figures.unchecked.other.length > 0) {
    judged.push(Status.Warn);
  }
  const statuses: MonthStatuses = {
    diff: diff[0],
    dra: dra[0],
    expenses: expenses[0],
    health: health[0],
    invoice: invoice[0],
    offset: figures.offset ? Status.Info : Status.NotApplicable,
    papers: shownPapers(figures),
    pit: pit[0],
    received: received[0],
    status: worstStatus(judged),
    upp: upp[0],
    zus: zus[0],
  };
  return {
    ...figures,
    issues,
    statuses,
  };
}
