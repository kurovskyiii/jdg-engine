export type Report = (problem: string) => void;

export const IS_FINE = '✓';
export const STATUS = 'Status';
export const STATUS_HINT = 'Filled in by the engine: ✓ or what to correct';

// Why: a sheet the owner fills in has a header, a row of hints under it and a Status the engine writes,
// whatever it is about.
export interface OwnerTable<TColumn extends string> {
  readonly choices: Readonly<Partial<Record<TColumn, readonly string[]>>>;
  readonly columns: readonly TColumn[];
  readonly hints: Readonly<Record<TColumn, string>>;
  readonly widths: Readonly<Record<TColumn, number>>;
}

export type OwnerRow<TColumn extends string> = Readonly<Record<TColumn, string>>;

// Why: the columns are found by their headers, so the owner may reorder them.
export const placeOf = (header: readonly string[], column: string): number =>
  header.findIndex((cell) => cell.trim().toLowerCase() === column.toLowerCase());

const NO_PLACE = -1;

// Why: neither the hints nor the Status are words of the owner, so they read as empty.
export function rowsOf<TColumn extends string>(
  { columns }: OwnerTable<TColumn>,
  [header = [], ...rows]: readonly (readonly string[])[],
): OwnerRow<TColumn>[] {
  const statusAt = placeOf(header, STATUS);
  return rows.map((cells) => {
    const isHint = cells[statusAt] === STATUS_HINT;
    const entries = columns.map((column) => {
      const at = column === STATUS || isHint ? NO_PLACE : placeOf(header, column);
      return [
        column,
        (cells[at] ?? '').trim(),
      ] as const;
    });
    // biome-ignore lint/nursery/noUnsafeTypeAssertion: every column of the table has its entry.
    return Object.fromEntries(entries) as OwnerRow<TColumn>;
  });
}

const checkIsBlank = (row: Readonly<Record<string, string>>): boolean =>
  Object.values(row).every((cell) => cell === '');

export interface RowReading<TValue> {
  readonly status: string;
  readonly value: TValue | undefined;
}

// Why: a wrong row is left out and says why in its own Status, so one typo never stops the filing.
export const readRows = <TColumn extends string, TValue>(
  rows: readonly OwnerRow<TColumn>[],
  read: (row: OwnerRow<TColumn>, report: Report) => TValue,
): RowReading<TValue>[] =>
  rows.map((row) => {
    if (checkIsBlank(row)) {
      return {
        status: '',
        value: undefined,
      };
    }
    const problems: string[] = [];
    const value = read(row, (problem) => {
      problems.push(problem);
    });
    return problems.length > 0
      ? {
          status: problems.join('; '),
          value: undefined,
        }
      : {
          status: IS_FINE,
          value,
        };
  });

export const valuesOf = <TValue>(readings: readonly RowReading<TValue>[]): TValue[] =>
  readings.flatMap(({ value }) =>
    value === undefined
      ? []
      : [
          value,
        ],
  );
