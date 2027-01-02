import { FakeRange } from './fake-range.ts';

export type Value = unknown;

const ALPHABET_START = 64;
const ALPHABET = 26;
const MAX_ROWS = 1000;

const columnNumber = (letters: string): number =>
  [
    ...letters,
  ].reduce(
    (number, letter) => number * ALPHABET + (letter.codePointAt(0) ?? 0) - ALPHABET_START,
    0,
  );

const isBlank = (value: Value): boolean => value === '' || value === null || value === undefined;

export class FakeSheet {
  charts: unknown[] = [];
  grid: Value[][];
  readonly id: number;
  readonly name: string;

  constructor(name: string, id: number, grid: Value[][] = []) {
    this.name = name;
    this.id = id;
    this.grid = grid;
  }

  appendRow(values: readonly Value[]): this {
    const row = this.getLastRow() + 1;
    values.forEach((value, index) => {
      this.put(row, index + 1, value);
    });
    return this;
  }

  clear(): this {
    this.grid = [];
    this.charts = [];
    return this;
  }

  clearConditionalFormatRules(): this {
    return this;
  }

  deleteRow(row: number): this {
    this.grid.splice(row - 1, 1);
    return this;
  }

  getBandings(): {
    remove(): void;
  }[] {
    return [];
  }

  getCharts(): unknown[] {
    return this.charts;
  }

  getDataRange(): FakeRange {
    return new FakeRange(this, [
      1,
      1,
      Math.max(this.getLastRow(), 1),
      Math.max(this.getLastColumn(), 1),
    ]);
  }

  getFilter(): null {
    return null;
  }

  getLastColumn(): number {
    return this.grid.reduce((last, row) => {
      const filled = row.findLastIndex((value) => !isBlank(value)) + 1;
      return Math.max(last, filled);
    }, 0);
  }

  getMaxRows(): number {
    return MAX_ROWS;
  }

  getLastRow(): number {
    return this.grid.findLastIndex((row) => row.some((value) => !isBlank(value))) + 1;
  }

  getName(): string {
    return this.name;
  }

  getRange(
    ...at:
      | [
          string,
        ]
      | [
          number,
          number,
          number?,
          number?,
        ]
  ): FakeRange {
    if (typeof at[0] === 'string') {
      const [, first = '', last = ''] = /^([A-Z]+):([A-Z]+)$/.exec(at[0]) ?? [];
      return new FakeRange(this, [
        1,
        columnNumber(first),
        Math.max(this.getLastRow(), 1),
        columnNumber(last) - columnNumber(first) + 1,
      ]);
    }
    const [row, column = 1, rows = 1, columns = 1] = at;
    return new FakeRange(this, [
      row,
      column,
      rows,
      columns,
    ]);
  }

  getSheetId(): number {
    return this.id;
  }

  hideColumns(): this {
    return this;
  }

  insertRowAfter(row: number): this {
    this.grid.splice(row, 0, []);
    return this;
  }

  insertChart(chart: unknown): void {
    this.charts.push(chart);
  }

  newChart(): unknown {
    const builder: object = new Proxy(
      {},
      {
        get: (_target, key) =>
          key === 'build'
            ? () => ({
                chart: true,
              })
            : () => builder,
      },
    );
    return builder;
  }

  put(row: number, column: number, value: Value): void {
    while (this.grid.length < row) {
      this.grid.push([]);
    }
    const cells = this.grid[row - 1] ?? [];
    while (cells.length < column) {
      cells.push('');
    }
    cells[column - 1] = value;
  }

  removeChart(): this {
    return this;
  }

  setColumnWidth(): this {
    return this;
  }

  setFrozenColumns(): this {
    return this;
  }

  setFrozenRows(): this {
    return this;
  }

  values(): Value[][] {
    return this.grid.slice(0, this.getLastRow()).map((row) => [
      ...row,
    ]);
  }
}
