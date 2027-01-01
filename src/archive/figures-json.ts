import type { Figures } from './figures.ts';

const numberIn = (record: Readonly<Record<string, unknown>>, key: string): number | undefined => {
  const value = record[key];
  return typeof value === 'number' ? value : undefined;
};

function figuresOfRecord(record: Readonly<Record<string, unknown>>): Figures | undefined {
  const health = numberIn(record, 'health');
  const healthBase = numberIn(record, 'healthBase');
  if (health !== undefined && healthBase !== undefined) {
    return {
      health,
      healthBase,
      total: numberIn(record, 'total'),
    };
  }
  const [rev, cost, inc, soc] = [
    'rev',
    'cost',
    'inc',
    'soc',
  ].map((key) => numberIn(record, key));
  if (rev === undefined || cost === undefined || inc === undefined || soc === undefined) {
    return undefined;
  }
  return {
    cost,
    inc,
    rev,
    soc,
  };
}

const checkIsRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Why: the Index keeps figures as JSON a person can edit, and rows written before 2026-12 hold
// "total": null.
export function readFigures(json: string): Figures | undefined {
  if (json === '') {
    return undefined;
  }
  try {
    const value: unknown = JSON.parse(json);
    return checkIsRecord(value) ? figuresOfRecord(value) : undefined;
  } catch {
    return undefined;
  }
}

// Why: the Index has always spelled a missing DRA total as null.
export const writeFigures = (figures: Figures): string =>
  JSON.stringify(figures, (_key, value: unknown) => (value === undefined ? null : value));
