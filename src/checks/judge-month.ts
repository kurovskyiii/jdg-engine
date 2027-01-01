import { nextMonth } from '../calendar/month.ts';
import type { Client } from '../settings/settings.ts';
import type { MonthFigures, MonthRecord, MonthStatuses } from './month-record.ts';
import { Status, worstStatus } from './status.ts';

const CENT = 0.01;

export interface Judgement {
  readonly client: Client | undefined;
  readonly firstMonth: string;
  readonly today: string;
}

// Why: declarations and payments of a month are due on its 20th, and the act signed for it by the
// 20th of the month after; until then a missing one is still to come, not missing.
const DUE_DAY = '20';

const dueDateOf = (month: string): string => `${month}-${DUE_DAY}`;

function untilDue(verdict: Verdict, due: string, today: string): Verdict {
  const [status, issue] = verdict;
  return status === Status.Bad && today < due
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

function judgeInvoice(
  { month, invoiced }: MonthFigures,
  { client, firstMonth }: Judgement,
): Verdict {
  if (!client || (month === firstMonth && !invoiced)) {
    return [
      Status.NotApplicable,
      undefined,
    ];
  }
  return [
    invoiced ? Status.Ok : Status.Bad,
    'no client invoice',
  ];
}

function judgeReceived({ invoiced, received }: MonthFigures): Verdict {
  if (!invoiced) {
    return [
      Status.NotApplicable,
      undefined,
    ];
  }
  return [
    received ? Status.Ok : Status.Bad,
    'invoice not paid / no bank confirmation',
  ];
}

function judgeAct({ invoiced, hasAct }: MonthFigures): Verdict {
  if (!invoiced) {
    return [
      Status.NotApplicable,
      undefined,
    ];
  }
  return [
    hasAct ? Status.Ok : Status.Bad,
    'no signed act',
  ];
}

function judgeDiff({ diffPct }: MonthFigures, { client }: Judgement): Verdict {
  if (diffPct === undefined) {
    return [
      Status.NotApplicable,
      undefined,
    ];
  }
  const expected = client?.expectedDiffPct ?? 0;
  const isUsual = Math.abs(diffPct - expected) <= (client?.tolerancePct ?? 0);
  return [
    isUsual ? Status.Ok : Status.Warn,
    `received ${diffPct.toFixed(1)}% vs invoice (usual ${expected}%)`,
  ];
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
  const { today } = judgement;
  const due = dueDateOf(figures.month);
  const invoice = untilDue(judgeInvoice(figures, judgement), due, today);
  const received = untilDue(judgeReceived(figures), due, today);
  const act = untilDue(judgeAct(figures), dueDateOf(nextMonth(figures.month)), today);
  const diff = judgeDiff(figures, judgement);
  const expenses = judgeExpenses(figures);
  const [draVerdict, uppVerdict] = judgeDeclaration(figures);
  const dra = untilDue(draVerdict, due, today);
  const upp = untilDue(uppVerdict, due, today);
  // Why: a payment that does not match its declaration is wrong at once, whatever the date.
  const zus = figures.zusPaid ? judgeZus(figures) : untilDue(judgeZus(figures), due, today);
  const pit = figures.pitPaid ? judgePit(figures) : untilDue(judgePit(figures), due, today);
  const health = judgeHealth(figures);
  const issues = [
    ...problemOf(invoice),
    ...problemOf(received),
    ...problemOf(diff),
    ...(figures.fee
      ? [
          `bank fee ${money(figures.fee)} (Adjustments)`,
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
  // Why: an act is signed on paper, often months later, so it is shown but never fails a month.
  const judged = [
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
    act: act[0],
    diff: diff[0],
    dra: dra[0],
    expenses: expenses[0],
    health: health[0],
    invoice: invoice[0],
    offset: figures.offset ? Status.Info : Status.NotApplicable,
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
