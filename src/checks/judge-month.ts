import type { MonthlyExpectation } from '../documents/document-kind.ts';
import { Importance } from '../documents/document-kind.ts';
import type { Client } from '../settings/rules.ts';
import type { MonthFigures, MonthRecord, MonthStatuses } from './month-record.ts';
import type { MonthlyExpectations } from './monthly-expectations.ts';
import { dueDateOf } from './monthly-expectations.ts';
import { Status, worstStatus } from './status.ts';

const CENT = 0.01;
// Why: a fee or a rounding moves the usual difference a little.
const TOLERANCE_PCT = 0.2;

interface Day {
  readonly month: string;
  readonly today: string;
}

export interface Judgement {
  readonly client: Client | undefined;
  readonly expected: MonthlyExpectations;
  readonly firstMonth: string;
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

interface PaperVerdict {
  readonly expectation: MonthlyExpectation;
  readonly verdict: Verdict;
}

// Why: the owner's own papers follow the work, so a month without an invoice owes none.
function judgePapers(
  { invoiced, month, papers }: MonthFigures,
  { client, expected, today }: Judgement,
): PaperVerdict[] {
  return expected.papers
    .filter(() => invoiced > 0 || !client)
    .map(({ expectation, type }) => ({
      expectation,
      verdict: untilDue(
        [
          papers.includes(type) ? Status.Ok : Status.Bad,
          `no ${type}`,
        ],
        expectation,
        {
          month,
          today,
        },
      ),
    }));
}

// Why: a missing paper is shown as missing, but the month only warns of one its owner asked for.
const asWarning = ([status, issue]: Verdict): Verdict => [
  status === Status.Bad ? Status.Warn : status,
  issue,
];

function judgeDiff({ diffPct }: MonthFigures, { client }: Judgement): Verdict {
  if (diffPct === undefined) {
    return [
      Status.NotApplicable,
      undefined,
    ];
  }
  const expected = client?.expectedDiffPct ?? 0;
  const isUsual = Math.abs(diffPct - expected) <= TOLERANCE_PCT;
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
  const { expected, today } = judgement;
  const day: Day = {
    month: figures.month,
    today,
  };
  const invoice = untilDue(judgeInvoice(figures, judgement), expected.invoice, day);
  const received = untilDue(judgeReceived(figures), expected.received, day);
  const papers = judgePapers(figures, judgement);
  const paperWarnings = papers
    .filter(({ expectation }) => expectation.importance !== Importance.Informative)
    .map(({ verdict }) => asWarning(verdict));
  const diff = judgeDiff(figures, judgement);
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
    ...paperWarnings.flatMap(problemOf),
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
  const judged = [
    ...paperWarnings,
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
    papers:
      papers.length > 0
        ? worstStatus(papers.map(({ verdict: [status] }) => status))
        : Status.NotApplicable,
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
