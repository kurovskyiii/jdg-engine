import { parseMoney } from '../text/parse-money.ts';
import type { Adjustment } from './index-row.ts';

const PERIOD = /^(from )?(20\d\d-\d\d)/i;
const SHARE = /%$/;
const PERCENT = 100;

// Why: the cells are read as they are shown, since a sheet keeps 11% as 0.11 and a month as a day.
export function parseAdjustments(rows: readonly (readonly string[])[]): Adjustment[] {
  return rows.slice(1).flatMap(([period = '', party = '', , amount = '']) => {
    const [, from, month] = PERIOD.exec(period.trim()) ?? [];
    const isShare = SHARE.test(amount.trim());
    const value = parseMoney(amount.replace('%', '')) ?? 0;
    return month === undefined
      ? []
      : [
          {
            amount: isShare ? value / PERCENT : value,
            isShare,
            isStanding: from !== undefined,
            month,
            party: party.trim(),
          },
        ];
  });
}
