import { beforeAll, describe, expect, it } from 'bun:test';

import { parse } from 'acorn';

import { bundle } from '../../scripts/build.ts';
import { INDEX_COLUMNS } from '../../src/archive/archive-layout.ts';
import { inboxDocuments } from '../../src/documents/__tests__/sample-documents.fixtures.ts';
import {
  SAMPLE_DOCUMENT_CELLS,
  SAMPLE_ENVIRONMENT,
  SAMPLE_PARTY_CELLS,
} from '../../src/settings/__tests__/settings.fixtures.ts';
import { AppsScriptFake } from '../support/apps-script-fake.ts';
import { dropIntoInbox } from '../support/scenarios.ts';

type SourceDocumentDrop = Parameters<typeof dropIntoInbox>[1][number];

describe('the engine from an empty Drive', () => {
  const fake = new AppsScriptFake({
    now: '2026-02-21T09:00:00+01:00',
  });

  let code = '';

  beforeAll(async () => {
    code = await bundle(SAMPLE_ENVIRONMENT);
    fake.properties.delete('ROOT_ID');
    fake.load(code);
  });

  it('is written in the ES2020 syntax the Apps Script parser reads', () => {
    expect(() =>
      parse(code, {
        ecmaVersion: 2020,
        sourceType: 'script',
      }),
    ).not.toThrow();
  });

  it('setup creates the sheets and the triggers', () => {
    fake.run('setup');

    expect(
      fake
        .book()
        ?.getSheets()
        .map((sheet) => sheet.getName()),
    ).toEqual([
      'Index',
      'Log',
      'Checklist',
      'Summary',
      'Adjustments',
      'Documents',
      'Parties',
    ]);
    expect(fake.triggers).toEqual([
      'processInbox every 15m',
      'monthlyCheck day 21 9h',
      'annualCheck day 22 9h',
      'syncTriggers every 1h',
    ]);
  });

  it('syncTriggers leaves current triggers alone and restores a deleted one', () => {
    const [inbox] = fake.projectTriggers;
    fake.run('syncTriggers');

    expect(fake.projectTriggers[0]).toBe(inbox);

    fake.projectTriggers.splice(1, 1);
    fake.run('syncTriggers');

    expect(fake.triggers).toContain('monthlyCheck day 21 9h');
    expect(fake.triggers).toHaveLength(4);
    expect(fake.logs.at(-1)).toBe('Triggers rebuilt from the schedule.');
  });

  it('processInbox reads the rules of the owner and marks the one it cannot', () => {
    const rules = fake.book()?.getSheetByName('Documents');
    for (const cells of SAMPLE_DOCUMENT_CELLS.slice(2)) {
      rules?.appendRow(cells);
    }
    const parties = fake.book()?.getSheetByName('Parties');
    for (const cells of SAMPLE_PARTY_CELLS.slice(2)) {
      parties?.appendRow(cells);
    }
    rules?.appendRow([
      'Thanks',
      'Acme',
    ]);

    fake.run('processInbox');

    const [header, hint, ...statuses] = (fake.sheet('Documents') ?? []).map((row) =>
      String(row.at(-1)),
    );
    expect(header).toBe('Status');
    expect(hint).toContain('Filled in by the engine');
    expect(statuses.slice(0, -1).every((status) => status.startsWith('✓'))).toBe(true);
    expect(statuses.at(-1)).toBe('say in Must contain which words tell this document');
    expect(fake.sheet('Checklist')?.[1]?.[0]).toContain(
      'rows to correct in Parties, Documents or Adjustments: 1',
    );
  });

  it('processInbox files the documents and indexes them', () => {
    dropIntoInbox(
      fake,
      inboxDocuments([
        'clientInvoice',
        'clientPayment',
        'draXml',
        'draUpp',
        'zusPayment',
        'pit5',
        'unknown',
      ]),
    );

    fake.run('processInbox');

    expect(fake.placedFiles()).toEqual([
      'JDG/Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf',
      'JDG/Periods/2026/01/Income/2026-01-15_Acme_Payment.pdf',
      'JDG/Periods/2026/01/PIT/2026-02-14_US_PIT-5_for-2026-01.pdf',
      'JDG/Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01.xml',
      'JDG/Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01_UPP.pdf',
      'JDG/Periods/2026/01/ZUS/2026-02-15_ZUS_Payment_for-2026-01.pdf',
      'JDG/_Unsorted/photo.pdf',
    ]);
    expect(fake.sheet('Index')).toHaveLength(8);
  });

  it('processInbox files anew a file moved back to the inbox', () => {
    const invoice = [
      ...fake.drive.files.values(),
    ].find(({ name }) => name.endsWith('_Acme_Invoice_1-01-2026.pdf'));
    invoice?.moveTo(fake.drive.folderAt('JDG/_Inbox'));

    fake.run('processInbox');

    expect(fake.placedFiles()).toContain(
      'JDG/Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf',
    );
    expect(fake.sheet('Index')).toHaveLength(8);
  });

  it('processInbox reads anew a document whose row asks for it', () => {
    const grid = fake.book()?.getSheetByName('Index')?.grid ?? [];
    const [header = []] = grid;
    const row = grid.find((cells) =>
      String(cells[header.indexOf('fileName')]).endsWith('_Acme_Invoice_1-01-2026.pdf'),
    );
    if (row) {
      row[header.indexOf('amount')] = '';
      row[header.indexOf('status')] = 'again';
    }

    fake.run('processInbox');

    const [, ...rows] = fake.sheet('Index') ?? [];
    const invoice = rows.find((cells) =>
      String(cells[header.indexOf('fileName')]).endsWith('_Acme_Invoice_1-01-2026.pdf'),
    );
    expect(invoice?.[header.indexOf('amount')]).toBe(10_000);
    expect(invoice?.[header.indexOf('status')]).toBe('filed');
    expect(rows).toHaveLength(7);
  });

  it('monthlyCheck writes the Checklist sheet and mails the result', () => {
    fake.run('monthlyCheck');

    expect(fake.sheet('Checklist')?.[0]?.[0]).toBe('JDG · Checklist');
    expect(fake.mails.at(-1)?.subject).toMatch(/^❌ JDG - Monthly \/ 2026-01 · \d+ issues?$/);
  });

  it('annualCheck mails nothing when nothing is due', () => {
    const mails = fake.mails.length;

    fake.run('annualCheck');

    expect(fake.mails).toHaveLength(mails);
  });

  it('processInbox shows an expense in the Checklist and Summary sheets', () => {
    dropIntoInbox(fake, [
      {
        ext: 'pdf',
        fallbackDate: '2026-02-20',
        id: 'shop',
        name: 'shop.pdf',
        text: 'Faktura Nr FS-1/26/A Nr KSeF: 1 2026-02-18 Data wystawienia Sprzedawca: Blue Door S.A. Nabywca: Jan KOWALSKI Razem do zapłaty: 50,00 PLN',
      },
    ]);

    fake.run('processInbox');

    const [, , , header = [], ...rows] = fake.sheet('Checklist') ?? [];
    const cells = rows.map((row) => String(row[header.indexOf('Expenses')]));
    expect(cells.find((cell) => cell.includes('HYPERLINK'))).toMatch(/drive\/folder\d+", "⏳"\)$/);
    const year = rows.find(([label]) => label === '2026') ?? [];
    expect(year[header.indexOf('Status')]).toBe('in progress');
    expect(year[header.indexOf('Notes')]).toMatch(
      /^still to come: KPiR by 2027-01-20, .*; keep until 2032-12-31$/,
    );
    expect(fake.sheet('Summary')?.[2]).toEqual([
      'Month',
      'Received',
      'Expenses',
      'ZUS',
      'PIT',
      'Left',
    ]);
    const years = rows.find(([label]) => label === 'Year') ?? [];
    for (const label of [
      'Invoice',
      'Received',
      'Expenses',
      'ZUS paid',
      'Offset',
      'PIT paid',
      'Status',
      'Notes',
    ]) {
      expect(years.indexOf(label)).toBe(header.indexOf(label));
    }
  });

  it('processInbox redraws the Checklist once a field is corrected in the Index', () => {
    const notes = (): string => JSON.stringify(fake.sheet('Checklist'));
    dropIntoInbox(fake, [
      {
        ext: 'pdf',
        fallbackDate: '2026-02-20',
        id: 'blurred',
        name: 'blurred.pdf',
        text: 'Faktura Data wystawienia: 2026-02-19 Sprzedawca: Red Door S.A. Nabywca: Jan KOWALSKI',
      },
    ]);
    fake.run('processInbox');

    expect(notes()).toContain('check 2026-02-19_Red-Door_Invoice.pdf (Index)');

    const index = fake.book()?.getSheetByName('Index');
    const [header = [], ...rows] = index?.grid ?? [];
    const row = rows.find((cells) =>
      String(cells[header.indexOf('fileName')]).includes('_Red-Door_'),
    );
    expect(row?.[header.indexOf('status')]).toBe('check');
    if (row) {
      row[header.indexOf('status')] = 'filed';
      row[header.indexOf('amount')] = 20;
    }
    fake.run('processInbox');

    expect(notes()).not.toContain('(Index)');
  });

  it('processInbox gives a crowded type a folder of its own', () => {
    const act = (number: number): SourceDocumentDrop => ({
      ext: 'pdf',
      fallbackDate: '2026-02-20',
      id: `act${number}`,
      name: `act${number}.pdf`,
      text: `LICENSE RIGHTS NO. ${number} 7/2025 Acme Ltd Warsaw January ${number}, 2026`,
    });
    dropIntoInbox(
      fake,
      [
        1,
        2,
        3,
        4,
        5,
      ].map(act),
    );
    fake.run('processInbox');

    expect(fake.placedFiles()).toContain('JDG/Contracts/Acme/2026-01-05_Acme_Act-05.pdf');

    dropIntoInbox(fake, [
      act(6),
    ]);
    fake.run('processInbox');

    const acts = fake.placedFiles().filter((path) => path.includes('_Act-0'));
    expect(acts).toHaveLength(6);
    expect(acts.every((path) => path.startsWith('JDG/Contracts/Acme/Acts/'))).toBe(true);
    const [header = [], ...rows] = fake.sheet('Index') ?? [];
    const folders = rows
      .filter((row) => String(row[header.indexOf('docType')]).startsWith('Act-'))
      .map((row) => row[header.indexOf('folder')]);
    expect(new Set(folders)).toEqual(
      new Set([
        'Contracts/Acme/Acts',
      ]),
    );

    dropIntoInbox(fake, [
      act(7),
    ]);
    fake.run('processInbox');

    expect(fake.placedFiles()).toContain('JDG/Contracts/Acme/Acts/2026-01-07_Acme_Act-07.pdf');
  });

  it('a new rule files what nobody could tell before', () => {
    expect(fake.placedFiles()).toContain('JDG/_Unsorted/photo.pdf');

    dropIntoInbox(fake, [
      {
        ext: 'pdf',
        fallbackDate: '2026-02-20',
        id: 'insurance',
        name: 'scan.pdf',
        text: 'Polisa ubezpieczenia Blue Umbrella Warszawa, 5 lutego 2026',
      },
    ]);
    fake.run('processInbox');

    expect(fake.placedFiles()).toContain('JDG/_Unsorted/scan.pdf');

    fake.book()?.getSheetByName('Documents')?.appendRow([
      'Policy',
      'Umbrella',
      'Polisa + Blue Umbrella',
      '',
      '',
      'Company/Insurance',
    ]);
    fake.run('processInbox');

    expect(fake.placedFiles()).toContain('JDG/Company/Insurance/2026-02-05_Umbrella_Policy.pdf');
    expect(fake.placedFiles()).toContain('JDG/_Unsorted/photo.pdf');
  });

  it('forgetTrashed marks a file moved to the trash as deleted', () => {
    [
      ...fake.drive.files.values(),
    ]
      .find(({ name }) => name.endsWith('_Acme_Payment.pdf'))
      ?.setTrashed(true);

    fake.run('forgetTrashed');

    const [header = [], ...rows] = fake.sheet('Index') ?? [];
    const payment = rows.find((row) =>
      String(row[header.indexOf('fileName')]).endsWith('_Acme_Payment.pdf'),
    );
    expect(payment?.[header.indexOf('status')]).toBe('deleted');
  });
});

describe('a book made by an older version', () => {
  const fake = new AppsScriptFake({
    book: {
      Adjustments: [
        [
          'period',
          'party',
          'type',
          'amount',
          'comment',
        ],
        [
          '2026-01-01T00:00:00',
          'Shop',
          'Discount',
          12.5,
          'my words',
        ],
        [
          '2026-06-01T00:00:00',
          'Shop',
          'Bank fee',
          5,
        ],
      ],
      Index: [
        [
          ...INDEX_COLUMNS,
        ],
      ],
      Log: [
        [
          'time',
        ],
      ],
    },
    now: '2026-02-21T09:00:00+01:00',
  });

  beforeAll(async () => {
    fake.load(await bundle(SAMPLE_ENVIRONMENT));
    dropIntoInbox(
      fake,
      [
        'Faktura Data wystawienia: 2026-01-10 Sprzedawca: Shop S.A. Nabywca: Jan KOWALSKI Razem do zapłaty: 50,00 PLN',
        'Potwierdzenie przelewu Nadawca: Jan Kowalski Odbiorca: Shop S.A. Tytuł: zakup Kwota: -37,50 PLN Data operacji: 2026-01-11',
      ].map((text, index) => ({
        ext: 'pdf',
        fallbackDate: '2026-01-12',
        id: `d${index}`,
        name: `d${index}.pdf`,
        text,
      })),
    );
    fake.run('processInbox');
    fake.run('processInbox');
  });

  it('gets the sheets it lacks, and its rows keep their words under the hints', () => {
    const [header = [], hints = [], ...rows] = fake.sheet('Adjustments') ?? [];

    expect(fake.sheet('Parties')?.[0]?.[0]).toBe('Party');
    expect(fake.sheet('Documents')?.[0]?.[0]).toBe('Document');
    expect(header.slice(-2)).toEqual([
      'Document link',
      'Status',
    ]);
    expect(hints[header.indexOf('period')]).toContain('The one month');
    expect(rows.map((row) => row.slice(0, 5))).toEqual([
      [
        '2026-01',
        'Shop',
        'Discount',
        '12.5',
        'my words',
      ],
      [
        '2026-06',
        'Shop',
        'Bank fee',
        '5',
        '',
      ],
    ]);
  });

  it('tells which row explained a difference and which explains nothing', () => {
    const [header = [], , ...rows] = fake.sheet('Adjustments') ?? [];

    expect(rows.map((row) => String(row[header.indexOf('Status')]))).toEqual([
      '✓',
      'explains nothing: no invoice or declaration of this party for this month',
    ]);
    expect(JSON.stringify(fake.sheet('Checklist'))).toContain('Shop: Discount 12.50 (Adjustments)');
  });
});

describe('a card payment that comes before its invoice', () => {
  const fake = new AppsScriptFake({
    now: '2026-02-01T09:00:00+01:00',
  });
  const drop = (id: string, text: string): void => {
    dropIntoInbox(fake, [
      {
        ext: 'pdf',
        fallbackDate: '2026-01-12',
        id,
        name: `${id}.pdf`,
        text,
      },
    ]);
    fake.run('processInbox');
  };
  const names = (): string[] => {
    const [header = [], ...rows] = fake.sheet('Index') ?? [];
    return rows.map((row) => String(row[header.indexOf('fileName')])).sort();
  };

  it('is named after the shop as soon as the invoice says who it is', async () => {
    fake.load(await bundle(SAMPLE_ENVIRONMENT));
    fake.run('setup');

    drop(
      'card',
      'Potwierdzenie przelewu Nadawca: Jan Kowalski Odbiorca: Tytuł: karta Kwota: -50,00 PLN Data operacji: 2026-01-11',
    );
    expect(names()).toEqual([
      '2026-01-11_Unknown_Payment.pdf',
    ]);

    drop(
      'bill',
      'Faktura Data wystawienia: 2026-01-10 Sprzedawca: Shop S.A. Nabywca: Jan KOWALSKI Razem do zapłaty: 50,00 PLN',
    );
    expect(names()).toEqual([
      '2026-01-10_Shop_Invoice.pdf',
      '2026-01-11_Shop_Payment.pdf',
    ]);
  });
});
