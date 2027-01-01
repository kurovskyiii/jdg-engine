// Made-up firms that set nothing but the NIP, the surname and the first month, and describe no document
// of their own: the engine has to serve each of them as it is.
import { beforeAll, describe, expect, it } from 'bun:test';

import { bundle } from '../../scripts/build.ts';
import { AppsScriptFake } from '../support/apps-script-fake.ts';
import type { Value } from '../support/fake-sheet.ts';
import { dropIntoInbox } from '../support/scenarios.ts';

interface Firm {
  readonly cells: Readonly<Record<string, Value>>;
  readonly documents: readonly string[];
  readonly nip: string;
  readonly paths: readonly string[];
  readonly surname: string;
  readonly tells: readonly string[];
  readonly title: string;
}

const FIRMS: readonly Firm[] = [
  {
    cells: {
      'Δ %': 0,
    },
    documents: [
      'Faktura VAT nr 1/12/2026 Data wystawienia: 2026-12-03 Termin płatności: 2026-12-17 Sprzedawca: Anna Lis NIP 1111111111 Nabywca: Green Field Sp. z o.o. NIP 9876543210 Razem do zapłaty: 4 000,00 PLN',
      'Faktura VAT nr 2/12/2026 Data wystawienia: 2026-12-10 Termin płatności: 2026-12-24 Sprzedawca: Anna Lis NIP 1111111111 Nabywca: Red Roof S.A. NIP 1112223344 Razem do zapłaty: 1 500,00 PLN',
      'Potwierdzenie przelewu przychodzącego Nadawca: GREEN FIELD SP Z O O ul. Polna 1 00-001 Warszawa Odbiorca: Anna Lis Tytuł: faktura 1/12/2026 Kwota: 4 000,00 PLN Data operacji: 2026-12-12',
      'Umowa o świadczenie usług zawarta w dniu 01.12.2026 pomiędzy: Red Roof S.A. z siedzibą w Krakowie a Anna Lis, zwaną dalej Wykonawcą',
    ],
    nip: '1111111111',
    paths: [
      'Contracts/Red-Roof/2026-12-01_Red-Roof_Contract.pdf',
      'Periods/2026/12/Income/2026-12-03_Green-Field_Invoice_1-12-2026.pdf',
      'Periods/2026/12/Income/2026-12-10_Red-Roof_Invoice_2-12-2026.pdf',
      'Periods/2026/12/Income/2026-12-12_Green-Field_Payment.pdf',
    ],
    surname: 'Lis',
    tells: [
      'no payment for the invoice Red-Roof 1500.00 (2026-12-10)',
    ],
    title: 'a designer with two clients, one of whom has not paid',
  },
  {
    cells: {
      'Δ %': '',
    },
    documents: [
      'Faktura/Invoice Nr/No. 5/12/2026 2026-12-01 Data wystawienia/Date of issue Sprzedawca/Seller: Piotr Wrona Nabywca/Buyer: Cloud Tools GmbH, Berlin NIP/VAT Code: 2222222222 Termin płatności/Due date: 2027-02-15 Razem do zapłaty 1 000,00 EUR',
      'Transfer confirmation Incoming Sender: 1/CLOUD TOOLS GMBH 2/HAUPTSTR 1 3/DE/BERLIN Recipient: Piotr Wrona Amount: 4,250.00 PLN Transaction date: 29 Dec 2026',
      'Invoice Invoice number INV-77 Date of issue December 5, 2026 Code House Inc 1 Main St Bill to Piotr Wrona Total $20.00',
      'Potwierdzenie transakcji Nadawca: Piotr Wrona Odbiorca: CODEHOUSE.COM Tytuł: PŁATNOŚĆ KARTĄ 20.00 USD Kwota: -81,40 PLN Data transakcji: 2026-12-06',
    ],
    nip: '2222222222',
    paths: [
      'Periods/2026/12/Expenses/2026-12-05_Code-House_Invoice.pdf',
      'Periods/2026/12/Expenses/2026-12-06_Code-House_Payment.pdf',
      'Periods/2026/12/Income/2026-12-01_Cloud-Tools_Invoice_5-12-2026.pdf',
      'Periods/2026/12/Income/2026-12-29_Cloud-Tools_Payment.pdf',
    ],
    surname: 'Wrona',
    tells: [],
    title: 'a programmer with a client and a shop abroad',
  },
  {
    cells: {
      Invoice: '',
      Received: '',
    },
    documents: [
      'Faktura VAT Data wystawienia: 2026-12-29 Sprzedawca: Corner Shop S.A. Nabywca: Ewa Sowa NIP 3333333333 Kwota całkowita 120,00 PLN',
    ],
    nip: '3333333333',
    paths: [
      'Periods/2026/12/Expenses/2026-12-29_Corner-Shop_Invoice.pdf',
    ],
    surname: 'Sowa',
    tells: [
      'no payment for the expense Corner-Shop 120.00 (2026-12-29)',
    ],
    title: 'a firm that sold nothing and has not shown how it paid',
  },
];

describe.each(FIRMS)('$title', ({ cells, documents, nip, paths, surname, tells }) => {
  const fake = new AppsScriptFake({
    now: '2027-01-21T09:00:00+01:00',
  });

  beforeAll(async () => {
    const settings = Object.fromEntries([
      [
        'JDG_FIRST_MONTH',
        '2026-12',
      ],
      [
        'JDG_OWNER_NIP',
        nip,
      ],
      [
        'JDG_OWNER_SURNAME',
        surname,
      ],
    ]);
    fake.load(await bundle(settings));
    fake.run('setup');
    dropIntoInbox(
      fake,
      documents.map((text, index) => ({
        ext: 'pdf',
        fallbackDate: '2027-01-20',
        id: `d${index}`,
        name: `d${index}.pdf`,
        text,
      })),
    );
    fake.run('processInbox');
  });

  it('has every document filed', () => {
    expect(fake.placedFiles()).toEqual(paths.map((path) => `JDG/${path}`));
  });

  it('has its month judged by its own documents alone', () => {
    const [, , , header = [], december = []] = fake.sheet('Checklist') ?? [];
    const cell = (label: string): Value => december[header.indexOf(label)];
    const notes = String(cell('Notes'))
      .split('; ')
      .filter((note) => note !== '' && !/ZUS|DRA/.test(note));

    expect(header).not.toContain('Act');
    expect(header).not.toContain('Papers');
    expect(
      Object.fromEntries(
        Object.keys(cells).map((label) => [
          label,
          cell(label),
        ]),
      ),
    ).toEqual(cells);
    expect(notes).toEqual([
      ...tells,
    ]);
  });
});
