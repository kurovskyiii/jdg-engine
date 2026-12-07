import { monthOf, previousMonth } from '../calendar/month.ts';
import type { Settings } from '../settings/settings.ts';
import { roundToCents } from '../text/parse-money.ts';
import { readDeclarationFigures } from './declaration-figures.ts';
import { checkHealthBase } from './health-base.ts';
import type { Adjustment, IndexRow } from './index-row.ts';
import { checkIsConfirmationOrCopy, checkIsCorrection } from './index-row.ts';
import { judgeMonth } from './judge-month.ts';
import type { MonthRecord } from './month-record.ts';

const PERCENT = 100;

export interface MonthRecordsInput {
  readonly adjustments: readonly Adjustment[];
  readonly months: readonly string[];
  readonly rows: readonly IndexRow[];
  readonly settings: Pick<Settings, 'client' | 'firstMonth'>;
}

const totalOf = (rows: readonly IndexRow[]): number =>
  roundToCents(rows.reduce((sum, { amount }) => sum + Math.abs(amount ?? 0), 0));

const checkIsReadableDeclaration = (row: IndexRow): boolean =>
  !checkIsConfirmationOrCopy(row) && !/\.xsl$|\.zip$/.test(row.fileName);

const adjusted = (
  adjustments: readonly Adjustment[],
  party: string | undefined,
  month: string,
): number =>
  roundToCents(
    adjustments
      .filter((adjustment) => adjustment.party === party && adjustment.month === month)
      .reduce((sum, { amount }) => sum + amount, 0),
  );

// Why: a month holds the client's invoice and its payment, and the declarations filed in it for the
// month before.
export function buildMonthRecords({
  rows,
  adjustments,
  months,
  settings,
}: MonthRecordsInput): MonthRecord[] {
  const figures = readDeclarationFigures(rows);
  const client = settings.client?.name;
  return months.map((month) => {
    const period = previousMonth(month);
    const ofClient = (docType: string): IndexRow[] =>
      rows.filter(
        (row) =>
          client !== undefined &&
          row.party === client &&
          row.docType === docType &&
          monthOf(row.date) === month,
      );
    const forPeriod = (test: (row: IndexRow) => boolean): IndexRow[] =>
      rows.filter((row) => row.period === period && test(row));
    const draDocuments = forPeriod(
      (row) => row.docType === 'DRA' && checkIsReadableDeclaration(row) && !checkIsCorrection(row),
    );
    const invoiced = totalOf(ofClient('Invoice'));
    const received = totalOf(ofClient('Payment'));
    const fee = adjusted(adjustments, client, month);
    const declaredTotal = figures.dra.get(period)?.total;
    return judgeMonth(
      {
        diffPct:
          invoiced && received ? ((received + fee - invoiced) / invoiced) * PERCENT : undefined,
        dra: declaredTotal
          ? declaredTotal
          : totalOf(draDocuments.filter(({ fileName }) => /\.xml$/.test(fileName))),
        fee,
        hasDra: draDocuments.length > 0,
        hasUpp: forPeriod((row) => row.docType === 'DRA' && /_UPP/.test(row.fileName)).length > 0,
        health: checkHealthBase(period, figures),
        invoiced,
        isHoliday: forPeriod((row) => /RWS-Decision/.test(row.docType)).length > 0,
        month,
        offset: adjusted(adjustments, 'ZUS', period),
        period,
        pit5: totalOf(forPeriod((row) => row.docType === 'PIT-5')),
        pitPaid: totalOf(forPeriod((row) => row.docType === 'PIT-Payment')),
        received,
        zusPaid: totalOf(forPeriod((row) => row.party === 'ZUS' && row.docType === 'Payment')),
      },
      settings,
    );
  });
}
