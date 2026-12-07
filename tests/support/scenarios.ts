// What a run of Code.gs left behind, in a form a test compares: sheets, e-mails and file paths.
import type { AppsScriptFake } from './apps-script-fake.ts';
import { FakeBlob } from './fake-blob.ts';
import type { Value } from './fake-sheet.ts';

export interface InboxDocument {
  readonly ext: string;
  readonly fallbackDate: string | undefined;
  readonly id: string;
  readonly name: string;
  readonly text: string;
}

const pad = (value: number): string => String(value).padStart(2, '0');

const dayOf = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

function cellOf(value: Value): Value {
  if (value instanceof Date) {
    return dayOf(value);
  }
  if (typeof value === 'number') {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\dT00:00:00$/.test(value)) {
    return value.slice(0, 10);
  }
  return value ?? '';
}

function trimmed(row: readonly Value[]): Value[] {
  const cells = row.map(cellOf);
  while (cells.length > 0 && cells.at(-1) === '') {
    cells.pop();
  }
  return cells;
}

export function tableOf(rows: readonly (readonly Value[])[] | undefined): Value[][] {
  const table = (rows ?? []).map(trimmed);
  while (table.length > 0 && table.at(-1)?.length === 0) {
    table.pop();
  }
  return table;
}

export function snapshotOf(
  fake: AppsScriptFake,
  sheets: readonly string[],
): Record<string, unknown> {
  const snapshot: Record<string, unknown> = {
    mails: fake.mails.map(({ subject, body }) => ({
      body: body.replace(/https:\/\/sheets\/\S+/g, 'URL'),
      subject,
    })),
  };
  for (const name of sheets) {
    snapshot[name] = tableOf(fake.sheet(name));
  }
  return snapshot;
}

// Why: a zip in the inbox unzips to one kedu.xml that holds its text, as a ZUS UPP does.
export function dropIntoInbox(fake: AppsScriptFake, documents: readonly InboxDocument[]): void {
  const inbox = fake.drive.folderAt('JDG/_Inbox');
  const zips = new Map<string, string>();
  for (const document of documents) {
    const content = document.ext === 'zip' ? `ZIP:${document.id}` : document.text;
    if (document.ext === 'zip') {
      zips.set(content, document.text);
    }
    fake.putFile(inbox, {
      content,
      ...(document.fallbackDate
        ? {
            created: `${document.fallbackDate}T12:00:00+01:00`,
          }
        : {}),
      name: document.name,
      type: document.ext === 'xml' ? 'text/xml' : 'application/pdf',
    });
  }
  fake.unzip = (blob: FakeBlob) => {
    const text = zips.get(blob.getDataAsString());
    return text === undefined
      ? []
      : [
          new FakeBlob(text, 'text/xml', 'kedu.xml'),
        ];
  };
}
