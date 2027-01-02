import type { Value } from './fake-sheet.ts';
import { FakeSheet } from './fake-sheet.ts';

export class FakeSpreadsheet {
  active: FakeSheet | undefined;
  readonly id: string;
  locale = 'en_GB';
  readonly name: string;
  private readonly nextSheetId: () => number;
  sheets: FakeSheet[] = [];
  timeZone = 'Europe/Warsaw';

  constructor(name: string, id: string, nextSheetId: () => number) {
    this.name = name;
    this.id = id;
    this.nextSheetId = nextSheetId;
  }

  addSheet(name: string, grid?: Value[][]): FakeSheet {
    const sheet = new FakeSheet(name, this.nextSheetId(), grid);
    this.sheets.push(sheet);
    return sheet;
  }

  deleteSheet(sheet: FakeSheet): void {
    this.sheets = this.sheets.filter((candidate) => candidate !== sheet);
  }

  getId(): string {
    return this.id;
  }

  getSheetByName(name: string): FakeSheet | null {
    return this.sheets.find((sheet) => sheet.name === name) ?? null;
  }

  getSheets(): FakeSheet[] {
    return [
      ...this.sheets,
    ];
  }

  getSpreadsheetTimeZone(): string {
    return this.timeZone;
  }

  getUrl(): string {
    return `https://sheets/${this.id}`;
  }

  insertSheet(name?: string): FakeSheet {
    return this.addSheet(name ?? `Sheet${this.sheets.length + 1}`);
  }

  moveActiveSheet(): void {
    const { active } = this;
    if (active) {
      this.sheets = [
        active,
        ...this.sheets.filter((sheet) => sheet !== active),
      ];
    }
  }

  setActiveSheet(sheet: FakeSheet): void {
    this.active = sheet;
  }

  setSpreadsheetLocale(locale: string): void {
    this.locale = locale;
  }

  setSpreadsheetTimeZone(timeZone: string): void {
    this.timeZone = timeZone;
  }
}
