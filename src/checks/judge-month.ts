import type { Client } from '../settings/settings.ts';
import type { MonthFigures, MonthRecord, MonthStatuses } from './month-record.ts';
import { Status, worstStatus } from './status.ts';

const CENT = 0.01;

export interface Judgement {
  readonly client: Client | undefined;
  readonly firstMonth: string;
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
  const invoice = judgeInvoice(figures, judgement);
  const received = judgeReceived(figures);
  const diff = judgeDiff(figures, judgement);
  const [dra, upp] = judgeDeclaration(figures);
  const zus = judgeZus(figures);
  const pit = judgePit(figures);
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
  ];
  const judged = [
    invoice,
    received,
    diff,
    dra,
    upp,
    zus,
    pit,
    health,
  ].map(([status]) => status);
  const statuses: MonthStatuses = {
    diff: diff[0],
    dra: dra[0],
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
