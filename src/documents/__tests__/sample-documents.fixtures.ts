// Synthetic documents in the shape of the real ones, for the owner and client of SAMPLE_ENV.
import type { SourceDocument } from '../source-document.ts';

interface SampleDocument {
  readonly ext: string;
  readonly fallbackDate?: string;
  readonly name: string;
  readonly text: string;
}

export const DOCUMENTS = {
  clientInvoice: {
    name: 'faktura.pdf',
    ext: 'pdf',
    text: 'Faktura/Invoice Nr/No. 1/01/2026 Data wystawienia 2026-01-02 Sprzedawca JAN KOWALSKI NIP 1234567890 Nabywca Acme Ltd London Razem do zapłaty 10 000,00 PLN',
  },
  expenseInvoice: {
    name: 'infakt.pdf',
    ext: 'pdf',
    text: 'Faktura VAT nr 15/01/2026 Data wystawienia: 2026-01-05 Sprzedawca: INFAKT Sp. z o.o. Nabywca: Jan KOWALSKI NIP 1234567890 Do zapłaty: 442,65 PLN',
  },
  clientPayment: {
    name: 'payment.pdf',
    ext: 'pdf',
    text: 'Transaction details transaction date: 15.01.2026 Sender information name and surname: ACME LTD account number 1 Recipient information name and surname: JAN KOWALSKI account number 2 reference: invoice 1/01/2026 amount: 9 000,00 PLN',
  },
  zusPayment: {
    name: 'zus.pdf',
    ext: 'pdf',
    text: 'Transaction details transaction date: 15.02.2026 Sender information name and surname: JAN KOWALSKI account number 2 Recipient information name and surname: Zakład Ubezpieczeń Społecznych account number 3 reference: DRA amount: -1 000,00 PLN',
  },
  draXml: {
    name: 'dra.xml',
    ext: 'xml',
    text: '<KEDU><ZUSDRA wersja="1"> <I> <p1>6</p1> <p2> <p1>01</p1> <p2>2026-01</p2> </p2> </I> <VI> <p1>0.00</p1> <p2>900.00</p2> </VI> <IX> <p1>0.00</p1> <p2>1000.00</p2> </IX> <X> <p1>x</p1> <p5>10000.00</p5> </X> <XIII> <p1>2026-02-14</p1> </XIII> </ZUSDRA></KEDU>',
  },
  draUpp: {
    name: 'upp.pdf',
    ext: 'pdf',
    text: 'Urzędowe Poświadczenie Przedłożenia Identyfikator ZUS DRA 01 01-2026 Data doręczenia: 2026-02-14',
  },
  pit5: {
    name: 'pit5.pdf',
    ext: 'pdf',
    fallbackDate: '2026-02-14',
    text: 'Obliczanie zaliczki na podatek dochodowy (dawniej PIT-5) Styczeń 2026 Razem 10 000,00 0,00 10 000,00 Składki na ubezpieczenie społeczne 0,00 0,00 Należna zaliczka za miesiąc 1 000,00',
  },
  kpir: {
    name: 'kpir.pdf',
    ext: 'pdf',
    fallbackDate: '2027-01-15',
    text: 'Podatkowa Księga Przychodów i Rozchodów Styczeń 2026 Lp. 1 Podatkowa Księga Przychodów i Rozchodów Luty 2026 Lp. 2',
  },
  vendorContract: {
    name: 'umowa.pdf',
    ext: 'pdf',
    text: 'Umowa nr 12/2026 pomiędzy Virtual Office Sp. z o.o. a Jan KOWALSKI. Zawarta w dniu 01.02.2026',
  },
  clientAddendum: {
    name: 'addendum.pdf',
    ext: 'pdf',
    text: 'ADDENDUM No. 1 to License Agreement No. 7/2025 dated January 10, 2025 between Acme Ltd and Jan Kowalski. Warsaw February 3, 2026',
  },
  unknown: {
    name: 'photo.pdf',
    ext: 'pdf',
    text: 'nothing recognisable here',
  },
} satisfies Readonly<Record<string, SampleDocument>>;

export type DocumentName = keyof typeof DOCUMENTS;

export const DOCUMENT_NAMES: readonly DocumentName[] = [
  'clientInvoice',
  'expenseInvoice',
  'clientPayment',
  'zusPayment',
  'draXml',
  'draUpp',
  'pit5',
  'kpir',
  'vendorContract',
  'clientAddendum',
  'unknown',
];

export const inboxDocuments = (names: readonly DocumentName[]): SourceDocument[] =>
  names.map((key, index) => {
    const document: SampleDocument = DOCUMENTS[key];
    return {
      ext: document.ext,
      fallbackDate: document.fallbackDate ?? '2026-02-20',
      folderHint: '_Inbox',
      id: `doc${index}-${key}`,
      name: document.name,
      sha256: `sha-${key}`,
      text: document.text,
    };
  });
