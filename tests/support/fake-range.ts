// In-memory Sheets: values only; a formatting call is accepted when Apps Script has a method of that
// name.
import type { FakeSheet, Value } from './fake-sheet.ts';

const FORMAT_METHODS = [
  'applyRowBanding',
  'createFilter',
  'setBackground',
  'setBackgrounds',
  'setBorder',
  'setFontColor',
  'setDataValidation',
  'setFontSize',
  'setFontStyle',
  'setFontWeight',
  'setHorizontalAlignment',
  'setNumberFormat',
  'setNumberFormats',
  'setVerticalAlignment',
  'setWrap',
] as const;

const ISO_DATE = /^(\d{4})-(\d\d)-(\d\d)$/;

// Why: Sheets reads a typed "2026-11-10" as a date, so it sorts among the dates of the column.
function keyOf(value: Value): Value {
  if (value instanceof Date) {
    return value.getTime();
  }
  const [, year, month, day] = typeof value === 'string' ? (ISO_DATE.exec(value) ?? []) : [];
  return year ? new Date(Number(year), Number(month) - 1, Number(day)).getTime() : value;
}

// Why: compares as JavaScript's < does, a date as its time, so mixed cells sort as Sheets would
// leave them.
function compare(one: Value, other: Value): number {
  const [left, right] = [
    keyOf(one),
    keyOf(other),
  ];
  if (typeof left === 'string' && typeof right === 'string') {
    if (left === right) {
      return 0;
    }
    return left < right ? -1 : 1;
  }
  const [leftNumber, rightNumber] = [
    Number(left),
    Number(right),
  ];
  if (leftNumber < rightNumber) {
    return -1;
  }
  return leftNumber > rightNumber ? 1 : 0;
}

export interface SortSpec {
  readonly ascending: boolean;
  readonly column: number;
}

export class FakeRange {
  readonly columns: number;
  readonly firstColumn: number;
  readonly firstRow: number;
  readonly rows: number;
  readonly sheet: FakeSheet;

  constructor(
    sheet: FakeSheet,
    at: readonly [
      number,
      number,
      number,
      number,
    ],
  ) {
    this.sheet = sheet;
    [this.firstRow, this.firstColumn, this.rows, this.columns] = at;
  }

  getDisplayValues(): string[][] {
    return this.getValues().map((row) => row.map(String));
  }

  getValue(): Value {
    return this.getValues()[0]?.[0];
  }

  getValues(): Value[][] {
    return Array.from(
      {
        length: this.rows,
      },
      (_, row) =>
        Array.from(
          {
            length: this.columns,
          },
          (__, column) => {
            const value = this.sheet.grid[this.firstRow - 1 + row]?.[this.firstColumn - 1 + column];
            return value ?? '';
          },
        ),
    );
  }

  setRichTextValues(
    values: readonly (readonly {
      text: string;
    }[])[],
  ): this {
    return this.setValues(values.map((row) => row.map(({ text }) => text)));
  }

  setValue(value: Value): this {
    this.sheet.put(this.firstRow, this.firstColumn, value);
    return this;
  }

  setValues(values: readonly (readonly Value[])[]): this {
    if (values.length !== this.rows || values.some((row) => row.length !== this.columns)) {
      throw new RangeError(
        `setValues size ${values.length}x${values[0]?.length} vs ${this.rows}x${this.columns}`,
      );
    }
    values.forEach((row, rowIndex) => {
      row.forEach((value, columnIndex) => {
        this.sheet.put(this.firstRow + rowIndex, this.firstColumn + columnIndex, value);
      });
    });
    return this;
  }

  sort(specs: readonly SortSpec[]): this {
    const rows = this.getValues().sort((one, other) => {
      for (const { column, ascending } of specs) {
        const order = compare(one[column - this.firstColumn], other[column - this.firstColumn]);
        if (order !== 0) {
          return ascending ? order : -order;
        }
      }
      return 0;
    });
    return this.setValues(rows);
  }
}

for (const method of FORMAT_METHODS) {
  Object.defineProperty(FakeRange.prototype, method, {
    value(this: FakeRange): FakeRange {
      return this;
    },
  });
}
