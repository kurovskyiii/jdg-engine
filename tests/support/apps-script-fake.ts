// In-memory Google Apps Script: runs a built Code.gs in a context of its own, with a clock stopped at
// `now`, and keeps what it sent, logged and scheduled.
import { createHash } from 'node:crypto';
import vm from 'node:vm';

import { FakeBlob, fromBytes, toBytes } from './fake-blob.ts';
import { FakeDrive } from './fake-drive.ts';
import { FakeFile } from './fake-file.ts';
import type { FakeFolder } from './fake-folder.ts';
import type { Value } from './fake-sheet.ts';
import { FakeSpreadsheet } from './fake-spreadsheet.ts';
import type { FakeTrigger } from './fake-trigger-builder.ts';
import { FakeTriggerBuilder } from './fake-trigger-builder.ts';
import { createStoppedDate } from './stopped-clock.ts';

export interface Mail {
  readonly body: string;
  readonly subject: string;
  readonly to: string;
}

export interface FileMeta {
  readonly sha256Checksum: string;
  readonly trashed: boolean;
}

export interface AppsScriptOptions {
  readonly book?: Readonly<Record<string, Value[][]>>;
  readonly meta?: Readonly<Record<string, FileMeta>>;
  readonly now: string;
}

interface FetchRequest {
  readonly url: string;
}

interface FetchOptions {
  readonly payload: readonly number[];
}

const ISO_DATE_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d/;
const OK = 200;
const NOT_FOUND = 404;

const response = (code: number, body: unknown) => ({
  getContentText: () => JSON.stringify(body),
  getResponseCode: () => code,
});

function formatDate(date: Date, timeZone: string, pattern: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      minute: '2-digit',
      month: '2-digit',
      timeZone,
      year: 'numeric',
    })
      .formatToParts(date)
      .map(({ type, value }) => [
        type,
        value,
      ]),
  );
  return pattern
    .replace('yyyy', parts.year ?? '')
    .replace('MM', parts.month ?? '')
    .replace('dd', parts.day ?? '')
    .replace('HH', parts.hour ?? '')
    .replace('mm', parts.minute ?? '');
}

export class AppsScriptFake {
  readonly books = new Map<string, FakeSpreadsheet>();
  readonly context: vm.Context;
  readonly documents = new Map<string, string>();
  readonly drive: FakeDrive;
  readonly logs: string[] = [];
  readonly mails: Mail[] = [];
  readonly properties = new Map<string, string>();
  readonly projectTriggers: FakeTrigger[] = [];
  unzip: (blob: FakeBlob) => FakeBlob[] = () => [];

  constructor({ now, book, meta = {} }: AppsScriptOptions) {
    const StoppedDate = createStoppedDate(Date.parse(now));
    const makeDate = (at?: number): Date =>
      at === undefined ? new StoppedDate() : new StoppedDate(at);
    this.drive = new FakeDrive(makeDate);
    this.context = vm.createContext(this.services(StoppedDate, meta));
    const root = this.drive.folderAt('JDG');
    this.properties.set('ROOT_ID', root.id);
    for (const path of [
      '_Inbox',
      '_Unsorted',
      '_System',
      'Periods',
    ]) {
      this.drive.folderAt(`JDG/${path}`);
    }
    if (book) {
      const spreadsheet = this.createBook('JDG Index');
      this.properties.set('INDEX_ID', spreadsheet.id);
      for (const [name, rows] of Object.entries(book)) {
        spreadsheet.addSheet(
          name,
          rows.map((row) =>
            row.map((value) =>
              typeof value === 'string' && ISO_DATE_TIME.test(value)
                ? makeDate(Date.parse(value))
                : value,
            ),
          ),
        );
      }
    }
  }

  get triggers(): string[] {
    return this.projectTriggers.map(({ description }) => description);
  }

  book(): FakeSpreadsheet | undefined {
    return this.books.get(this.properties.get('INDEX_ID') ?? '');
  }

  createBook(name: string): FakeSpreadsheet {
    const book = new FakeSpreadsheet(name, this.drive.nextId('ss'), () => this.drive.nextNumber());
    this.books.set(book.id, book);
    return book;
  }

  load(code: string): this {
    vm.runInContext(code, this.context, {
      filename: 'Code.gs',
    });
    return this;
  }

  placedFiles(): string[] {
    return [
      ...this.drive.files.values(),
    ]
      .filter(({ name, trashed }) => name !== 'ocr' && !trashed && name !== 'JDG Index')
      .map((file) => this.drive.pathOf(file))
      .sort();
  }

  putFile(
    folder: FakeFolder,
    file: {
      content: string;
      created?: string;
      name: string;
      type: string;
    },
  ): FakeFile {
    return new FakeFile(
      this.drive,
      {
        content: file.content,
        name: file.name,
        parent: folder,
      },
      {
        ...(file.created === undefined
          ? {}
          : {
              created: file.created,
            }),
        type: file.type,
      },
    );
  }

  run(entryPoint: string): void {
    vm.runInContext(`${entryPoint}()`, this.context);
  }

  sheet(name: string): Value[][] | undefined {
    return this.book()?.getSheetByName(name)?.values();
  }

  private services(
    clock: unknown,
    meta: Readonly<Record<string, FileMeta>>,
  ): Record<string, unknown> {
    return {
      Charts: {
        Position: {
          // biome-ignore lint/style/useNamingConvention: Apps Script spells this name so.
          TOP: 'TOP',
        },
      },
      console,
      Date: clock,
      DocumentApp: {
        openById: (id: string) => ({
          getBody: () => ({
            getText: () => this.documents.get(id) ?? '',
          }),
        }),
      },
      DriveApp: this.driveApp(),
      LockService: {
        getScriptLock: () => ({
          releaseLock: () => undefined,
          tryLock: () => true,
        }),
      },
      Logger: {
        log: (...values: unknown[]) => this.logs.push(values.join(' ')),
      },
      MailApp: {
        sendEmail: (to: string, subject: string, body: string) =>
          this.mails.push({
            body,
            subject,
            to,
          }),
      },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: (key: string) => this.properties.get(key) ?? null,
          setProperty: (key: string, value: string) => this.properties.set(key, value),
        }),
      },
      ScriptApp: {
        deleteTrigger: (trigger: FakeTrigger) =>
          this.projectTriggers.splice(this.projectTriggers.indexOf(trigger), 1),
        // biome-ignore lint/style/useNamingConvention: Apps Script spells this name so.
        getOAuthToken: () => 'token',
        getProjectTriggers: () => [
          ...this.projectTriggers,
        ],
        newTrigger: (name: string) => new FakeTriggerBuilder(name, this.projectTriggers),
      },
      Session: {
        getEffectiveUser: () => ({
          getEmail: () => 'me@example.com',
        }),
      },
      SpreadsheetApp: this.spreadsheetApp(),
      UrlFetchApp: this.urlFetchApp(meta),
      Utilities: {
        computeDigest: (_algorithm: string, bytes: readonly number[]) =>
          toBytes(createHash('sha256').update(fromBytes(bytes)).digest()),
        DigestAlgorithm: {
          // biome-ignore lint/style/useNamingConvention: Apps Script spells this name so.
          SHA_256: 'SHA_256',
        },
        formatDate,
        newBlob: (data: string, type?: string, name?: string) => new FakeBlob(data, type, name),
        unzip: (blob: FakeBlob) => this.unzip(blob),
      },
    };
  }

  private driveApp(): Record<string, unknown> {
    const { drive } = this;
    return {
      getFileById: (id: string) => {
        const file = drive.files.get(id);
        if (!file) {
          throw new Error(`no file ${id}`);
        }
        return file;
      },
      getFolderById: (id: string) => {
        const folder = drive.folders.get(id);
        if (!folder) {
          throw new Error(`no folder ${id}`);
        }
        return folder;
      },
      getRootFolder: () => drive.root,
    };
  }

  private spreadsheetApp(): Record<string, unknown> {
    return {
      BandingTheme: {
        // biome-ignore lint/style/useNamingConvention: Apps Script spells this name so.
        LIGHT_GREY: 'LIGHT_GREY',
      },
      BorderStyle: {
        // biome-ignore lint/style/useNamingConvention: Apps Script spells this name so.
        SOLID: 'SOLID',
      },
      create: (name: string) => {
        const book = this.createBook(name);
        book.insertSheet('Sheet1');
        const file = new FakeFile(
          this.drive,
          {
            content: '',
            name,
            parent: this.drive.root,
          },
          {
            id: book.id,
          },
        );
        file.bookId = book.id;
        return book;
      },
      newDataValidation: () => {
        const rule = {
          build: () => rule,
          requireValueInList: () => rule,
          setAllowInvalid: () => rule,
        };
        return rule;
      },
      newRichTextValue: () => {
        const value = {
          build: () => value,
          setLinkUrl: () => value,
          setText: (text: string) => {
            value.text = text;
            return value;
          },
          text: '',
        };
        return value;
      },
      open: (file: FakeFile) => this.books.get(file.bookId ?? ''),
      openById: (id: string) => this.books.get(id),
    };
  }

  private urlFetchApp(meta: Readonly<Record<string, FileMeta>>): Record<string, unknown> {
    return {
      fetch: (_url: string, { payload }: FetchOptions) => {
        const body = fromBytes(payload)
          .toString('utf8')
          .split('\r\n\r\n')
          .slice(2)
          .join('\r\n\r\n')
          .replace(/\r\n--jdg\d+--$/, '');
        const file = new FakeFile(
          this.drive,
          {
            content: '',
            name: 'ocr',
            parent: this.drive.root,
          },
          {
            id: this.drive.nextId('doc'),
          },
        );
        this.documents.set(file.id, body);
        return response(OK, {
          id: file.id,
        });
      },
      fetchAll: (requests: readonly FetchRequest[]) =>
        requests.map(({ url }) => {
          const id = /files\/([^?]+)/.exec(url)?.[1] ?? '';
          const file = this.drive.files.get(id);
          const known = meta[id];
          if (known) {
            return response(OK, known);
          }
          return file
            ? response(OK, {
                sha256Checksum: createHash('sha256').update(file.getBlob().buffer).digest('hex'),
                trashed: file.trashed,
              })
            : response(NOT_FOUND, {});
        }),
    };
  }
}
