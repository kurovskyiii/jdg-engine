import { describe, expect, it } from 'bun:test';

import { rowOf } from '../../archive/__tests__/index-row.fixtures.ts';
import { EntryStatus } from '../../archive/entry-status.ts';
import { buildCatalog } from '../../catalog/build-catalog.ts';
import {
  DOCUMENT_NAMES,
  DOCUMENTS,
  inboxDocuments,
} from '../../documents/__tests__/sample-documents.fixtures.ts';
import { Confidence } from '../../documents/document-kind.ts';
import type { SourceDocument } from '../../documents/source-document.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { checkIsSameGroupName } from '../check-is-same-group-name.ts';
import { planBatch } from '../plan-batch.ts';
import type { KnownArchive, PlannedFile } from '../plan-entry.ts';

const catalog = buildCatalog(SAMPLE_SETTINGS);
const NOTHING_KNOWN: KnownArchive = {
  groups: new Map(),
  hashes: new Map(),
  rows: [],
  paths: new Set(),
};

const plan = (
  documents: readonly SourceDocument[],
  known: Partial<KnownArchive> = {},
): PlannedFile[] =>
  planBatch({
    catalog,
    documents,
    known: {
      ...NOTHING_KNOWN,
      ...known,
    },
    parties: [],
  });

const documentOf = (
  fields: Partial<SourceDocument> & Pick<SourceDocument, 'id' | 'text'>,
): SourceDocument => ({
  ext: 'pdf',
  fallbackDate: '2026-02-20',
  folderHint: '_Inbox',
  name: `${fields.id}.pdf`,
  sha256: `sha-${fields.id}`,
  ...fields,
});

const ZUS_LETTER = 'Szanowny Panie KOWALSKI Inspektorat Warszawa,';
const ZUS_RECEIPT = 'Poświadczenie Odbioru Zakład Ubezpieczeń Społecznych Data odbioru:';

describe('planBatch', () => {
  const batch = new Map(
    plan(inboxDocuments(DOCUMENT_NAMES)).map((file) => [
      file.id.replace(/^doc\d+-/, ''),
      file,
    ]),
  );

  it.each([
    [
      'clientInvoice',
      'Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf',
    ],
    [
      'expenseInvoice',
      'Periods/2026/01/Expenses/2026-01-05_InFakt_Invoice.pdf',
    ],
    [
      'clientPayment',
      'Periods/2026/01/Income/2026-01-15_Acme_Payment.pdf',
    ],
    [
      'zusPayment',
      'Periods/2026/01/ZUS/2026-02-15_ZUS_Payment_for-2026-01.pdf',
    ],
    [
      'draXml',
      'Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01.xml',
    ],
    [
      'draUpp',
      'Periods/2026/01/ZUS/2026-02-14_ZUS_DRA_for-2026-01_UPP.pdf',
    ],
    [
      'pit5',
      'Periods/2026/01/PIT/2026-02-14_US_PIT-5_for-2026-01.pdf',
    ],
    [
      'kpir',
      'Periods/2026/Annual/2027-01-15_JDG_KPiR_for-2026.pdf',
    ],
    [
      'vendorContract',
      'Contracts/Office/2026-02-01_Office_Contract.pdf',
    ],
    [
      'clientAddendum',
      'Contracts/Acme/2026-02-03_Acme_Addendum-01.pdf',
    ],
    [
      'unknown',
      '_Unsorted/photo.pdf',
    ],
  ])('files %s under its own name', (name, path) => {
    expect(batch.get(name)?.path).toBe(path);
  });

  it('keeps the amounts and the declaration figures', () => {
    expect(batch.get('clientInvoice')?.amount).toBe(10_000);
    expect(batch.get('draXml')?.data).toEqual({
      health: 900,
      healthBase: 10_000,
      total: 1000,
    });
  });

  it('sends a file with the same bytes to the duplicates, even across the archive', () => {
    const [first, copy] = plan(
      inboxDocuments([
        'clientInvoice',
        'clientInvoice',
      ]).map((document) => ({
        ...document,
        sha256: 'same',
      })),
    );
    const [archived] = plan(
      inboxDocuments([
        'clientInvoice',
      ]),
      {
        hashes: new Map([
          [
            'sha-clientInvoice',
            'Periods/x.pdf',
          ],
        ]),
      },
    );

    expect(first?.status).toBe(EntryStatus.Filed);
    expect(copy?.path).toBe('_Archive/Duplicates/faktura.pdf');
    expect(copy?.notes).toEqual([
      'same bytes as doc0-clientInvoice',
    ]);
    expect(archived?.notes).toEqual([
      'same bytes as Periods/x.pdf',
    ]);
  });

  it('numbers a newcomer _2 and renames the archived holder of its name _1', () => {
    const [file] = plan(
      inboxDocuments([
        'clientInvoice',
      ]),
      {
        paths: new Set([
          'Periods/2026/01/Income/2026-01-02_Acme_Invoice_1-01-2026.pdf',
        ]),
      },
    );

    expect(file?.fileName).toBe('2026-01-02_Acme_Invoice_1-01-2026_2.pdf');
    expect(file?.renameKnown).toEqual({
      folder: 'Periods/2026/01/Income',
      from: '2026-01-02_Acme_Invoice_1-01-2026',
      to: '2026-01-02_Acme_Invoice_1-01-2026_1',
    });
  });

  it('numbers two documents of one name in a batch _1 and _2', () => {
    const letters = [
      'a',
      'b',
    ].map((id) =>
      documentOf({
        id,
        text: `${ZUS_LETTER} 05.06.2026 ${id}`,
      }),
    );

    expect(plan(letters).map(({ fileName }) => fileName)).toEqual([
      '2026-06-05_ZUS_Letter_1.pdf',
      '2026-06-05_ZUS_Letter_2.pdf',
    ]);
  });

  it('numbers a newcomer _3 when the archive already holds _1 and _2', () => {
    const base = 'Company/ZUS/2026-06-05_ZUS_Letter';
    const [file] = plan(
      [
        documentOf({
          id: 'a',
          text: `${ZUS_LETTER} 05.06.2026`,
        }),
      ],
      {
        paths: new Set([
          `${base}.pdf`,
          `${base}_1.pdf`,
          `${base}_2.pdf`,
        ]),
      },
    );

    expect(file?.fileName).toBe('2026-06-05_ZUS_Letter_3.pdf');
    expect(file?.renameKnown).toBeUndefined();
  });

  it('gives a payment from an unknown account the party of the invoice of its amount', () => {
    const payment = DOCUMENTS.clientPayment.text
      .replace('ACME LTD', 'SOME BANK')
      .replace('9 000,00', '10 000,00');
    const [, matched] = plan([
      ...inboxDocuments([
        'clientInvoice',
      ]),
      documentOf({
        id: 'p',
        text: payment,
      }),
    ]);
    const [unmatched] = plan(
      [
        documentOf({
          id: 'q',
          text: payment,
        }),
      ],
      {
        rows: [
          rowOf({
            amount: 5,
            date: '2026-01-01',
            docType: 'Invoice',
            folder: 'Periods/2026/01/Income',
            party: 'Office',
          }),
        ],
      },
    );

    expect(matched?.party).toBe('Acme');
    expect(matched?.notes).toEqual([
      'party of the document it pays: Acme',
    ]);
    expect(unmatched?.party).toBe('SOME-BANK');
  });

  it('pairs a confirmation with the declaration of its group and the group date', () => {
    const files = plan([
      documentOf({
        id: 'upp',
        text: DOCUMENTS.draUpp.text.replace('2026-02-14', '2026-02-16'),
      }),
      documentOf({
        ext: 'xml',
        id: 'dra',
        text: DOCUMENTS.draXml.text,
      }),
    ]);

    expect(files.map(({ fileName }) => fileName)).toEqual([
      '2026-02-14_ZUS_DRA_for-2026-01_UPP.pdf',
      '2026-02-14_ZUS_DRA_for-2026-01.xml',
    ]);
    expect(files[0]?.notes).toEqual([
      'date 2026-02-16 taken from related document',
    ]);
  });

  it('gives a confirmation dated only by its file the date its declaration states', () => {
    const files = plan([
      documentOf({
        fallbackDate: '2026-02-20',
        id: 'upp',
        text: 'Poświadczenie Identyfikator ZUS DRA 01 01-2026',
      }),
      documentOf({
        ext: 'xml',
        id: 'dra',
        text: DOCUMENTS.draXml.text,
      }),
    ]);

    expect(files[0]?.date).toBe('2026-02-14');
    expect(files[0]?.notes).toEqual([
      'date 2026-02-20 taken from related document',
    ]);
    expect(files[0]?.confidence).toBe(Confidence.High);
  });

  it('leaves undated a confirmation that matches no letter', () => {
    const files = plan([
      documentOf({
        fallbackDate: undefined,
        folderHint: 'a',
        id: 'receipt',
        text: ZUS_RECEIPT,
      }),
      documentOf({
        folderHint: 'b',
        id: 'letter',
        text: `${ZUS_LETTER} 10.06.2026`,
      }),
      documentOf({
        folderHint: 'c',
        id: 'other',
        text: `${ZUS_LETTER} 11.06.2026`,
      }),
    ]);

    expect(files[0]?.notes).toEqual([
      'no date found',
    ]);
  });

  it('names a confirmation after the archived declaration of its group', () => {
    const [file] = plan(
      [
        documentOf({
          id: 'upp',
          text: DOCUMENTS.draUpp.text,
        }),
      ],
      {
        groups: new Map([
          [
            'DRA|2026-01|01',
            {
              base: 'base',
              date: '2026-02-14',
              folder: 'Periods/2026/01/ZUS',
            },
          ],
        ]),
      },
    );

    expect(file?.path).toBe('Periods/2026/01/ZUS/base_UPP.pdf');
  });

  it('pairs a receipt with the letter it confirms within three days', () => {
    const files = plan([
      documentOf({
        folderHint: 'a',
        id: 'receipt',
        text: `${ZUS_RECEIPT} 2026-06-12`,
      }),
      documentOf({
        folderHint: 'b',
        id: 'letter',
        text: `${ZUS_LETTER} 10.06.2026`,
      }),
      documentOf({
        folderHint: 'c',
        id: 'older',
        text: `${ZUS_LETTER} 01.05.2026`,
      }),
    ]);

    expect(files[0]?.fileName).toBe('2026-06-10_ZUS_Letter_UPO.pdf');
    expect(files[0]?.notes).toContain('paired by source folder');
  });

  it('pairs a receipt with the letter of the folder above its own', () => {
    const files = plan([
      documentOf({
        folderHint: 'x/receipts',
        id: 'receipt',
        text: `${ZUS_RECEIPT} 2026-07-12`,
      }),
      documentOf({
        folderHint: 'x',
        id: 'letter',
        text: `${ZUS_LETTER} 10.06.2026`,
      }),
      documentOf({
        folderHint: 'y',
        id: 'other',
        text: `${ZUS_LETTER} 11.06.2026`,
      }),
    ]);

    expect(files[0]?.fileName).toBe('2026-06-10_ZUS_Letter_UPO.pdf');
  });

  it('leaves unsorted a document without a date and the confirmations of it', () => {
    const files = plan([
      documentOf({
        fallbackDate: undefined,
        id: 'letter',
        text: ZUS_LETTER,
      }),
      documentOf({
        fallbackDate: undefined,
        id: 'receipt',
        text: ZUS_RECEIPT,
      }),
    ]);

    expect(
      files.map(({ status, notes }) => [
        status,
        notes.at(-1),
      ]),
    ).toEqual([
      [
        'unsorted',
        'no date found',
      ],
      [
        'unsorted',
        'main document not filed',
      ],
    ]);
  });

  it('takes the tax year of a PIT-36 from its filing date', () => {
    const [file] = plan([
      documentOf({
        fallbackDate: '2026-04-13',
        id: 'pit',
        text: 'PIT-36 (33)',
      }),
    ]);

    expect(file?.path).toBe('Periods/2025/Annual/2026-04-13_US_PIT-36_for-2025.pdf');
  });

  it('keeps an editable source and a stylesheet beside their files', () => {
    const files = plan([
      documentOf({
        id: 'contract',
        name: 'umowa.pdf',
        text: DOCUMENTS.vendorContract.text,
      }),
      documentOf({
        ext: 'docx',
        id: 'source',
        name: 'umowa.docx',
        text: '',
      }),
      documentOf({
        ext: 'xml',
        id: 'upo',
        name: 'upo.xml',
        text: 'Poświadczenie Odbioru >ZUS< DataOdbioru>2026-06-10',
      }),
      documentOf({
        ext: 'xsl',
        id: 'style',
        name: 'upo.xsl',
        text: '',
      }),
      documentOf({
        ext: 'xsl',
        folderHint: 'elsewhere',
        id: 'lonely',
        name: 'lonely.xsl',
        text: '',
      }),
    ]);

    expect(files.map(({ path }) => path)).toEqual([
      'Contracts/Office/2026-02-01_Office_Contract.pdf',
      '_Archive/Sources/2026-02-01_Office_Contract.docx',
      'Company/ZUS/2026-06-10_ZUS_Letter_UPO.xml',
      'Company/ZUS/2026-06-10_ZUS_Letter_UPO.xsl',
      '_Unsorted/lonely.xsl',
    ]);
  });
});

describe('checkIsSameGroupName', () => {
  it('tells the files of a group from a numbered namesake', () => {
    expect(checkIsSameGroupName('base.pdf', 'base')).toBe(true);
    expect(checkIsSameGroupName('base_UPP.zip', 'base')).toBe(true);
    expect(checkIsSameGroupName('base_1.pdf', 'base')).toBe(false);
  });

  it('files a type that has a folder of its own straight there', () => {
    const [file] = plan(
      inboxDocuments([
        'clientAddendum',
      ]),
      {
        paths: new Set([
          'Contracts/Acme/Addenda/2026-01-03_Acme_Addendum-02.pdf',
        ]),
      },
    );

    expect(file?.path).toBe('Contracts/Acme/Addenda/2026-02-03_Acme_Addendum-01.pdf');
  });

  it('names the payee of a card payment by the price in the currency of its invoice', () => {
    const [invoice, payment] = plan([
      documentOf({
        id: 'a',
        text: 'Invoice number ABC-1 Date of issue January 9, 2026 Cloud Tools Inc Bill to Jan Kowalski Total $20.00',
      }),
      documentOf({
        id: 'b',
        text: 'Transaction details Recipient information name and surname: CLOUDTOOLS.COM account number: 1 Sender information name and surname: JAN KOWALSKI account number: 2 reference: CARD 20.00 USD CLOUDTOOLS.COM amount: -81,40 PLN transaction date: 10.01.2026 r.',
      }),
    ]);

    expect(invoice?.party).toBe('Cloud-Tools');
    expect(payment?.party).toBe('Cloud-Tools');
  });
});
