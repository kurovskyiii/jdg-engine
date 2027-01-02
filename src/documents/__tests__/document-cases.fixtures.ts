import { Section } from '../../archive/section.ts';

interface CaseDocument {
  readonly ext: string;
  readonly fallbackDate?: string | undefined;
  readonly isScan?: boolean;
  readonly name?: string | undefined;
  readonly text: string;
}

interface Expected {
  readonly amount?: number | undefined;
  readonly currency?: string | undefined;
  readonly data?: object | undefined;
  readonly date?: string | undefined;
  readonly docType?: string | undefined;
  readonly folder?: string | undefined;
  readonly group?: string | undefined;
  readonly key?: string | undefined;
  readonly notes?: readonly string[] | undefined;
  readonly number?: string | undefined;
  readonly party?: string | undefined;
  readonly period?: string | undefined;
  readonly rule?: string;
  readonly section?: Section | undefined;
  readonly variant?: string | undefined;
}

type Case = readonly [
  string,
  CaseDocument,
  Expected,
];

const KEDU = (key: string): string =>
  `<KEDU><ZUSDRA wersja="1"> <I> <p1>6</p1> <p2> <p1>${key}</p1> <p2>2026-01</p2> </p2> </I> <VI> <p1>0.00</p1> <p2>900.00</p2> </VI> <IX> <p1>0.00</p1> <p2>1000.00</p2> </IX> <X> <p1>x</p1> <p5>10000.00</p5> </X> <XIII> <p1>2026-02-14</p1> </XIII> </ZUSDRA></KEDU>`;

const ZUS_DECLARATIONS: readonly Case[] = [
  [
    'a DRA confirmation',
    {
      ext: 'pdf',
      text: 'Urzędowe Poświadczenie Przedłożenia Identyfikator ZUS DRA 01 01-2026 Data doręczenia: 2026-02-14',
    },
    {
      date: '2026-02-14',
      folder: 'Periods/2026/01/ZUS',
      group: 'DRA|2026-01|01',
      period: '2026-01',
      rule: 'ZUS_DRA_UPP',
      variant: 'UPP',
    },
  ],
  [
    'a DRA confirmation zip with the declaration inside',
    {
      ext: 'zip',
      text: `Poświadczenie Identyfikator ZUS DRA 01 01-2026 ${KEDU('01')}`,
    },
    {
      data: {
        health: 900,
        healthBase: 10000,
        total: 1000,
      },
      rule: 'ZUS_DRA_UPP',
    },
  ],
  [
    'a DRA declaration',
    {
      ext: 'xml',
      text: KEDU('01'),
    },
    {
      amount: 1000,
      date: '2026-02-14',
      key: '01',
      period: '2026-01',
      rule: 'ZUS_DRA_KEDU_XML',
      variant: undefined,
    },
  ],
  [
    'a DRA of a month of contribution holiday, with its base in the RCA',
    {
      ext: 'xml',
      text: KEDU('01')
        .replace(/<X>.*?<\/X> /, '')
        .replace('</KEDU>', '<ZUSRCA><X><p5>1441.80</p5></X></ZUSRCA></KEDU>'),
    },
    {
      amount: 1000,
      data: undefined,
      doubts: [],
      period: '2026-01',
      rule: 'ZUS_DRA_KEDU_XML',
    },
  ],
  [
    'a DRA correction',
    {
      ext: 'xml',
      text: KEDU('02'),
    },
    {
      rule: 'ZUS_DRA_KEDU_XML',
      variant: 'Correction-02',
    },
  ],
  [
    'an InFakt copy of a DRA',
    {
      ext: 'pdf',
      text: '6 01 012026 1234567890 copy',
    },
    {
      folder: '_Archive/Duplicates',
      key: '01',
      period: '2026-01',
      rule: 'ZUS_DRA_INFAKT_COPY',
      variant: 'InFakt-Copy',
    },
  ],
  [
    'a DRA printout',
    {
      ext: 'pdf',
      fallbackDate: '2026-03-10',
      text: 'DEKLARACJA ROZLICZENIOWA ZUS DRA Identyfikator deklaracji (numer/mm/rrrr) 0 2 0 2 / 2 0 2 6',
    },
    {
      key: '02',
      period: '2026-02',
      rule: 'ZUS_DRA_PDF',
      variant: 'Correction-02',
    },
  ],
];

const ZUS_HOLIDAY: readonly Case[] = [
  [
    'a holiday request confirmation',
    {
      ext: 'pdf',
      text: 'Poświadczenie Wniosek RWS Data doręczenia: 2026-11-12',
    },
    {
      date: '2026-11-12',
      group: 'RWS|2026-11-12',
      rule: 'ZUS_RWS_UPP',
      variant: 'UPP',
    },
  ],
  [
    'a holiday request',
    {
      ext: 'pdf',
      fallbackDate: '2026-11-12',
      text: 'RWS Wniosek o zwolnienie z obowiązku opłacenia składek Miesiąc i rok: 12.2026',
    },
    {
      period: '2026-12',
      rule: 'ZUS_RWS_REQUEST',
    },
  ],
  [
    'a holiday decision',
    {
      ext: 'pdf',
      text: 'Dotyczy: wniosku o zwolnienie z opłacenia składek za grudzień 2026. Warszawa 10 listopada 2026',
    },
    {
      date: '2026-11-10',
      folder: 'Periods/2026/12/ZUS',
      group: 'ZUSIN|2026-11-10',
      period: '2026-12',
      rule: 'ZUS_RWS_DECISION',
    },
  ],
  [
    'holiday instructions',
    {
      ext: 'pdf',
      fallbackDate: '2026-11-10',
      text: 'zwolniliśmy Pana z obowiązku opłacenia składek',
    },
    {
      period: undefined,
      rule: 'ZUS_RWS_INSTRUCTIONS',
    },
  ],
];

const ZUS_REGISTRATION: readonly Case[] = [
  [
    'a deregistration confirmation',
    {
      ext: 'pdf',
      text: 'Poświadczenie ZUS ZWUA Data doręczenia: 2026-04-03',
    },
    {
      docType: 'ZWUA',
      folder: 'Company/ZUS',
      group: 'ZFORM|ZWUA|2026-04-03',
      rule: 'ZUS_FORM_UPP',
    },
  ],
  [
    'a registration confirmation',
    {
      ext: 'xml',
      text: 'Poświadczenie ZUS ZUA 2026-04-06',
    },
    {
      docType: 'ZUA',
      rule: 'ZUS_FORM_UPP',
    },
  ],
  [
    'a health registration confirmation',
    {
      ext: 'zip',
      text: 'Poświadczenie ZUS ZZA 2025-09-22',
    },
    {
      docType: 'ZZA',
      rule: 'ZUS_FORM_UPP',
    },
  ],
  [
    'a deregistration',
    {
      ext: 'pdf',
      text: 'WYREJESTROWANIE Z UBEZPIECZEŃ ZUS ZWUA Data wypełnienia (dd/mm/rrrr) 0 3 / 0 4 / 2 0 2 6',
    },
    {
      date: '2026-04-03',
      group: 'ZFORM|ZWUA|2026-04-03',
      rule: 'ZUS_ZWUA',
    },
  ],
  [
    'a registration',
    {
      ext: 'pdf',
      text: 'ZUS ZUA ZGŁOSZENIE DO UBEZPIECZEŃ Data wypełnienia (dd/mm/rrrr) 06/04/2026',
    },
    {
      date: '2026-04-06',
      rule: 'ZUS_ZUA',
    },
  ],
  [
    'a registration whose first date is left empty',
    {
      ext: 'pdf',
      text: 'ZUS ZUA ZGŁOSZENIE DO UBEZPIECZEŃ 03. Data nadania (dd/mm/rrrr) 04. Nalepka "R" / / 01. Data nadania (dd/mm/rrrr) 0 6 / 0 4 / 2 0 2 6 Oświadczam',
    },
    {
      date: '2026-04-06',
      rule: 'ZUS_ZUA',
    },
  ],
  [
    'a health registration from CEIDG',
    {
      ext: 'xml',
      text: 'CEIDG-ZUS ZUSZZA <p3>2025-09-22</p3>',
    },
    {
      date: '2025-09-22',
      rule: 'ZUS_ZZA_XML',
    },
  ],
  [
    'a health registration posted on paper',
    {
      ext: 'pdf',
      text: 'ZUS ZZA UBEZPIECZENIA ZDROWOTNEGO Data nadania (dd/mm/rrrr) 04. Nalepka ab 22092025',
    },
    {
      date: '2025-09-22',
      rule: 'ZUS_ZZA',
    },
  ],
];

const ZUS_LETTERS: readonly Case[] = [
  [
    'a confirmation of a letter to ZUS',
    {
      ext: 'pdf',
      text: 'Poświadczenie Pismo ogólne POG Data doręczenia: 2026-05-02',
    },
    {
      group: 'ZUSOUT|2026-05-02',
      rule: 'ZUS_LETTER_OUT_UPP',
      variant: 'UPP',
    },
  ],
  [
    'a confirmation of a letter from ZUS',
    {
      ext: 'pdf',
      text: 'Poświadczenie Odbioru Zakład Ubezpieczeń Społecznych Data odbioru: 2026-06-10',
    },
    {
      date: '2026-06-10',
      rule: 'ZUS_IN_UPO',
      variant: 'UPO',
    },
  ],
  [
    'a letter from ZUS as XML',
    {
      ext: 'xml',
      fallbackDate: '2026-06-10',
      text: '<ns:Tytul>Pismo ZUS</ns:Tytul>',
    },
    {
      rule: 'ZUS_LETTER_XML',
    },
  ],
  [
    'a yearly balance',
    {
      ext: 'pdf',
      fallbackDate: '2026-03-01',
      text: 'ustaliliśmy na Pana koncie saldo na 31 grudnia 2025',
    },
    {
      folder: 'Periods/2025/Annual',
      period: '2025',
      rule: 'ZUS_ANNUAL_INFO',
    },
  ],
  [
    'a health overpayment',
    {
      ext: 'pdf',
      text: 'Warszawa, 12 maja 2026 rocznej nadpłaty składki na ubezpieczenie zdrowotne za rok 2025 w wysokości 146,70 zł',
    },
    {
      amount: 146.7,
      date: '2026-05-12',
      folder: 'Periods/2025/Annual',
      period: '2025',
      rule: 'ZUS_HEALTH_OVERPAYMENT',
    },
  ],
  [
    'a letter from ZUS',
    {
      ext: 'pdf',
      text: 'Szanowny Panie KOWALSKI Inspektorat w Warszawie Warszawa, 05.06.2026',
    },
    {
      date: '2026-06-05',
      folder: 'Company/ZUS',
      rule: 'ZUS_LETTER',
    },
  ],
];

const BOOK = 'Podatkowa Księga Przychodów i Rozchodów';

const TAX: readonly Case[] = [
  [
    'a yearly KPiR',
    {
      ext: 'pdf',
      fallbackDate: '2027-01-15',
      text: `${BOOK} Styczeń 2026 Lp. 1 ${BOOK} Luty 2026 Lp. 2`,
    },
    {
      folder: 'Periods/2026/Annual',
      notes: [
        'date from file metadata',
        'months 2026-01..2026-02',
      ],
      period: '2026',
      rule: 'KPIR_BOOK',
    },
  ],
  [
    'a monthly KPiR',
    {
      ext: 'pdf',
      fallbackDate: '2026-02-15',
      text: `${BOOK} Styczeń 2026`,
    },
    {
      folder: 'Periods/2026/01/PIT',
      period: '2026-01',
      rule: 'KPIR_BOOK',
    },
  ],
  [
    'a KPiR across two years',
    {
      ext: 'pdf',
      fallbackDate: '2026-02-15',
      text: `${BOOK} Grudzień 2025 ${BOOK} Styczeń 2026`,
    },
    {
      period: undefined,
      rule: 'KPIR_BOOK',
    },
  ],
  [
    'a KPiR summary',
    {
      ext: 'pdf',
      text: 'Zestawienie KPiR za rok 2025 wydruk 31 grudnia 2025',
    },
    {
      date: '2025-12-31',
      period: '2025',
      rule: 'KPIR_SUMMARY',
    },
  ],
  [
    'a PIT-5 calculation',
    {
      ext: 'pdf',
      fallbackDate: '2026-02-14',
      text: 'Obliczanie zaliczki na podatek dochodowy (dawniej PIT-5) Styczeń 2026 Razem 10 000,00 0,00 10 000,00 Składki na ubezpieczenie społeczne 0,00 0,00 Należna zaliczka za miesiąc 1 000,00',
    },
    {
      amount: 1000,
      data: {
        cost: 0,
        inc: 10_000,
        rev: 10_000,
        soc: 0,
      },
      period: '2026-01',
      rule: 'PIT5_CALC',
    },
  ],
  [
    'a PIT payment for a declaration',
    {
      ext: 'pdf',
      text: 'Potwierdzenie transakcji Autopay Symbol: PIT Deklaracja: 26M01 Data i godzina złożenia zlecenia płatniczego: 2026-02-18 21:50 Kwota całkowita: 1 000,00',
    },
    {
      amount: 1000,
      folder: 'Periods/2026/01/PIT',
      period: '2026-01',
      rule: 'LABELLED_TRANSFER',
    },
  ],
  [
    'a PIT payment by its date',
    {
      ext: 'pdf',
      text: 'Potwierdzenie transakcji Autopay Symbol: PIT Data i godzina złożenia zlecenia płatniczego: 2026-03-18 21:50',
    },
    {
      period: '2026-02',
      rule: 'LABELLED_TRANSFER',
    },
  ],
  [
    'a residence certificate',
    {
      ext: 'pdf',
      text: 'CFR-1 ZAŚWIADCZENIE O MIEJSCU ZAMIESZKANIA WARSZAWA, 01.10.2025',
    },
    {
      date: '2025-10-01',
      folder: 'Company/Tax',
      rule: 'CFR1',
    },
  ],
  [
    'a residence certificate application',
    {
      ext: 'pdf',
      text: 'Wniosek o wydanie zaświadczenia o miejscu zamieszkania',
    },
    {
      rule: 'CFR1_APPLICATION',
    },
  ],
  [
    'a taxpayer report',
    {
      ext: 'pdf',
      text: 'e-Urząd Skarbowy Raport podatnika',
    },
    {
      rule: 'US_TAXPAYER_REPORT',
    },
  ],
];

const CEIDG: readonly Case[] = [
  [
    'a CEIDG confirmation',
    {
      ext: 'pdf',
      text: 'URZĘDOWE POŚWIADCZENIE ODBIORU Ministerstwo Rozwoju Data i czas doręczenia: 22.09.2025',
    },
    {
      date: '2025-09-22',
      folder: 'Company/CEIDG',
      group: 'CEIDG|2025-09-22',
      rule: 'CEIDG_UPO_PDF',
    },
  ],
  [
    'a CEIDG confirmation as XML',
    {
      ext: 'xml',
      text: 'ceidg.gov.pl/CEIDG/Xsl <upo> <doc_creation_date>22.09.2025',
    },
    {
      date: '2025-09-22',
      rule: 'CEIDG_UPO_XML',
    },
  ],
  [
    'a registration application',
    {
      ext: 'pdf',
      text: 'CEIDG-1 Wniosek do Centralnej Ewidencji ✕ Wniosek o wpis do CEIDG Data złożenia wniosku 22-09-2025',
    },
    {
      date: '2025-09-22',
      docType: 'Application-Register',
      rule: 'CEIDG_APPLICATION',
    },
  ],
  [
    'an update application',
    {
      ext: 'pdf',
      text: 'CEIDG-1 Wniosek do Centralnej Ewidencji zmiana',
    },
    {
      docType: 'Application-Update',
      rule: 'CEIDG_APPLICATION',
    },
  ],
  [
    'a CEIDG extract',
    {
      ext: 'pdf',
      text: 'Centralna Ewidencja i Informacja o Działalności Gospodarczej Rzeczypospolitej Polskiej wygenerowano: 2026-08-14',
    },
    {
      date: '2026-08-14',
      rule: 'CEIDG_EXTRACT',
      variant: 'PL',
    },
  ],
  [
    'a CEIDG extract in English',
    {
      ext: 'pdf',
      text: 'Centralna Ewidencja i Informacja o Działalności Gospodarczej Rzeczypospolitej Polskiej Basic information was generated: 2026-08-14',
    },
    {
      rule: 'CEIDG_EXTRACT',
      variant: 'EN',
    },
  ],
];

const BANK_DETAILS: readonly Case[] = [
  [
    'bank details',
    {
      ext: 'pdf',
      text: 'Dane do przelewu zagranicznego Santander 01.08.2026',
    },
    {
      date: '2026-08-01',
      folder: 'Company/Bank',
      party: 'Santander',
      rule: 'BANK_DETAILS',
      variant: 'PL',
    },
  ],
  [
    'bank details in English',
    {
      ext: 'pdf',
      text: 'Data for a foreign transfer Erste',
    },
    {
      party: 'Erste',
      variant: 'EN',
    },
  ],
  [
    'bank details of another bank',
    {
      ext: 'pdf',
      text: 'Dane do przelewu zagranicznego',
    },
    {
      party: 'Bank',
    },
  ],
];

const CONTRACTS: readonly Case[] = [
  [
    'an addendum to the client contract',
    {
      ext: 'pdf',
      text: 'ADDENDUM No. 1 to License Agreement No. 7/2025 dated January 10, 2025 between Acme Ltd and Jan Kowalski. Warsaw February 3, 2026',
    },
    {
      date: '2026-02-03',
      docType: 'Addendum-01',
      folder: 'Contracts/Acme',
      party: 'Acme',
      rule: 'OWN_Addendum',
    },
  ],
  [
    'an appendix',
    {
      ext: 'pdf',
      text: 'APPENDIX No 2 to 7/2025 Acme Ltd',
    },
    {
      docType: 'Appendix-02',
      rule: 'OWN_Appendix',
    },
  ],
  [
    'an act',
    {
      ext: 'pdf',
      text: 'ACT OF LICENSE RIGHTS NO. 3 under 7/2025 Acme Ltd',
    },
    {
      docType: 'Act-03',
    },
  ],
  [
    'an acceptance certificate',
    {
      ext: 'pdf',
      text: 'ACCEPTANCE AND TRANSFER OF RIGHTS CERTIFICATE 7/2025 Acme Ltd',
    },
    {
      docType: 'Acceptance-Certificate',
    },
  ],
  [
    'a scan of a signed act, read in Ukrainian first',
    {
      ext: 'pdf',
      isScan: true,
      text: 'AKT Noll ПРИЙНЯТТЯ ТА ПЕРЕДАЧІ до Договору № 7/2025 Acme Ltd. Warsaw September 30, 2026',
    },
    {
      date: '2026-09-30',
      docType: 'Act-11',
      rule: 'OWN_Act',
      variant: 'Signed-Paper',
    },
  ],
  [
    'a scan of an act whose English number OCR lost, titled in Cyrillic on its own line',
    {
      ext: 'pdf',
      isScan: true,
      text: 'АКТ №11\nприймання-передачі до Договору № 7/2025 Acme Ltd\nLICENSE RIGHTS МОЛІ\nWarsaw September 30, 2026',
    },
    {
      date: '2026-09-30',
      docType: 'Act-11',
      variant: 'Signed-Paper',
    },
  ],
  [
    'a scan of an addendum read in Ukrainian',
    {
      ext: 'pdf',
      isScan: true,
      text: 'ДОДАТКОВА УГОДА Ne 1 ДО ДОГОВОРУ № 7/2025 Acme Ltd',
    },
    {
      docType: 'Addendum-01',
      variant: 'Signed-Paper',
    },
  ],
  [
    'a scan of an appendix read in Ukrainian',
    {
      ext: 'pdf',
      text: 'ДОДАТОК Ne 1 до Договору № 7/2025 Acme Ltd',
    },
    {
      docType: 'Appendix-01',
      variant: undefined,
    },
  ],
  [
    'a scan of an acceptance certificate read in Ukrainian',
    {
      ext: 'pdf',
      text: 'АКТ ПРИЙМАННЯ-ПЕРЕДАЧІ прав 7/2025 Acme Ltd',
    },
    {
      docType: 'Acceptance-Certificate',
    },
  ],
  [
    'the client contract',
    {
      ext: 'pdf',
      text: 'LICENSE AGREEMENT No. 7/2025 Acme Ltd',
    },
    {
      docType: 'License-Agreement',
    },
  ],
  [
    'a vendor contract',
    {
      ext: 'pdf',
      text: 'Umowa nr 12/2026 pomiędzy Virtual Office Sp. z o.o. a Jan KOWALSKI. Zawarta w dniu 01.02.2026',
    },
    {
      date: '2026-02-01',
      folder: 'Contracts/Office',
      party: 'Office',
      rule: 'CONTRACT',
    },
  ],
  [
    'vendor terms',
    {
      ext: 'pdf',
      text: 'Regulamin świadczenia usługi Virtual Office Sp. z o.o.',
    },
    {
      docType: 'Terms',
      folder: 'Contracts/Office',
      party: 'Office',
      rule: 'TERMS',
    },
  ],
  [
    'a vendor privacy policy',
    {
      ext: 'pdf',
      text: 'ZASADY PRZETWARZANIA DANYCH OSOBOWYCH Virtual Office Sp. z o.o.',
    },
    {
      docType: 'Privacy-Policy',
      rule: 'PRIVACY_POLICY',
    },
  ],
];

const INVOICES: readonly Case[] = [
  [
    'a client invoice',
    {
      ext: 'pdf',
      text: 'Faktura/Invoice Nr/No. 1/01/2026 Data wystawienia 2026-01-02 Sprzedawca/Seller JAN KOWALSKI Nabywca/Buyer Acme Ltd London Razem do zapłaty 10 000,00 PLN',
    },
    {
      amount: 10_000,
      currency: 'PLN',
      date: '2026-01-02',
      folder: 'Periods/2026/01/Income',
      number: '1/01/2026',
      rule: 'CLIENT_INVOICE',
    },
  ],
  [
    'a client invoice in euro',
    {
      ext: 'pdf',
      text: 'Faktura/Invoice 2026-01-02 Acme Ltd Total due 1 000,00 EUR',
    },
    {
      amount: 1000,
      currency: 'EUR',
      number: undefined,
    },
  ],
  [
    'an expense invoice',
    {
      ext: 'pdf',
      text: 'Faktura VAT nr 15/01/2026 Data wystawienia: 2026-01-05 Sprzedawca: INFAKT Sp. z o.o. Nabywca: Jan KOWALSKI NIP 1234567890 Do zapłaty: 442,65 PLN',
    },
    {
      amount: 442.65,
      date: '2026-01-05',
      docType: 'Invoice',
      folder: 'Periods/2026/01/Expenses',
      number: '15/01/2026',
      party: 'InFakt',
      rule: 'EXPENSE_INVOICE',
    },
  ],
  [
    'a KSeF printout from a vendor the settings do not name',
    {
      ext: 'pdf',
      text: 'e-Faktura Nr FS-1234/26/AB1/12 Nr KSeF: 1111111111-20261222-AAAA-19 2026-12-22 Data wystawienia Sprzedawca: ŻÓŁTY SKLEP S.A. Adres: Długa 1 Nabywca: Jan Kowalski NIP: 1234567890 Razem do zapłaty: 204,99 PLN',
    },
    {
      amount: 204.99,
      date: '2026-12-22',
      folder: 'Periods/2026/12/Expenses',
      notes: [],
      number: 'FS-1234/26/AB1/12',
      party: 'ZOLTY-SKLEP',
      rule: 'KSEF_PDF',
    },
  ],
  [
    'a KSeF printout whose heading Drive reads after the number',
    {
      ext: 'pdf',
      text: 'Nr FS-1234/26/AB1/12 Nr KSeF: 1111111111-20261222-AAAA-19 2026-12-22 Data wystawienia Sprzedawca: Anna Nowak Usługi Adres: Długa 1 e-Faktura Nabywca: Jan Kowalski NIP: 1234567890',
    },
    {
      number: 'FS-1234/26/AB1/12',
      party: 'Anna-Nowak-Uslugi',
    },
  ],
  [
    'a KSeF printout with a space in the number',
    {
      ext: 'pdf',
      text: 'Nr FV 77/ABC/2026 Nr KSeF: 1111111111-20261229-BBBB-C8 e-Faktura 2026-12-29 Data wystawienia Sprzedawca: Blue Door S.A. Adres: Długa 1 Nabywca: Jan Kowalski NIP: 1234567890',
    },
    {
      number: 'FV 77/ABC/2026',
      party: 'Blue-Door',
    },
  ],
  [
    'an invoice whose values Drive reads before their labels',
    {
      ext: 'pdf',
      text: 'FAKTURA Adres faktury: Jan KOWALSKI Suma Siedziba firmy: Flexispot GmbH, Köln Kwota całkowita 759,00 zł 26ABCD001234 Numer faktury 60000001 Numer zamówienia 2026-11-20 15:17:01 Data zamówienia 2026-11-21 14:47:20 Data dostawy 2026-11-23 14:47:21 Data faktury Opis Cena jednostkowa',
    },
    {
      amount: 759,
      date: '2026-11-23',
      party: 'FlexiSpot',
    },
  ],
  [
    'an invoice whose seller has no label before the address',
    {
      ext: 'pdf',
      text: 'Faktura VAT Nabywca Jan Kowalski NIP: 1234567890 Sprzedawca Blue Door sp. z o.o. Długa 1 00-100 Warszawa 2026-12-22',
    },
    {
      party: 'Blue-Door',
    },
  ],
  [
    'an invoice whose two columns run together',
    {
      ext: 'pdf',
      fallbackDate: '2026-12-22',
      text: 'Faktura 2026-12-22 Sprzedawca Nabywca Blue Door Sp. z o.o. Jan Kowalski NIP: 1234567890',
    },
    {
      notes: [
        'date from file metadata',
      ],
      party: 'Blue-Door',
    },
  ],
  [
    'an invoice whose row of values stands apart from the row of their labels',
    {
      ext: 'pdf',
      text: 'FAKTURA 26ABCD001234 60000001 2026-11-20 15:17:01 2026-11-21 14:47:20 2026-11-23 14:47:21 Numer faktury Numer zamówienia Data zamówienia Data dostawy Data faktury Adres faktury: Jan KOWALSKI Kwota całkowita 759,00 zł Flexispot GmbH, Köln',
    },
    {
      date: '2026-11-23',
      number: '26ABCD001234',
      party: 'FlexiSpot',
    },
  ],
  [
    'a pro forma from an unknown vendor',
    {
      ext: 'pdf',
      fallbackDate: '2026-03-01',
      text: 'Proforma Nabywca 1234567890',
    },
    {
      docType: 'Proforma',
      notes: [
        'date from file metadata',
      ],
      party: 'Unknown',
    },
  ],
];

const TRANSFER = (sender: string, recipient: string, rest: string): string =>
  `Transaction details transaction date: 15.01.2026 Sender information name and surname: ${sender} account number 1 Recipient information name and surname: ${recipient} account number 2 ${rest}`;

const PAYMENTS: readonly Case[] = [
  [
    'a payment from the client',
    {
      ext: 'pdf',
      text: TRANSFER(
        'ACME LTD',
        'JAN KOWALSKI',
        'reference: invoice 1/01/2026 amount: 9 000,00 PLN',
      ),
    },
    {
      amount: 9000,
      date: '2026-01-15',
      folder: 'Periods/2026/01/Income',
      party: 'Acme',
      rule: 'BANK_TRANSFER',
      section: Section.Income,
    },
  ],
  [
    'a ZUS payment',
    {
      ext: 'pdf',
      text: TRANSFER(
        'JAN KOWALSKI',
        'Zakład Ubezpieczeń Społecznych',
        'reference: DRA amount: -1 000,00 PLN',
      ),
    },
    {
      folder: 'Periods/2025/12/ZUS',
      party: 'ZUS',
      period: '2025-12',
      section: Section.Zus,
    },
  ],
  [
    'a PIT payment',
    {
      ext: 'pdf',
      text: TRANSFER('JAN KOWALSKI', 'Urząd Skarbowy', 'reference: PIT-5 amount: -961,00 PLN'),
    },
    {
      docType: 'PIT-Payment',
      party: 'US',
      section: Section.Pit,
    },
  ],
  [
    'a payment to a vendor',
    {
      ext: 'pdf',
      text: TRANSFER(
        'JAN KOWALSKI',
        'Virtual Office Sp. z o.o.',
        'reference: FV 1 amount: -100,00 PLN',
      ),
    },
    {
      folder: 'Periods/2026/01/Expenses',
      notes: [],
      party: 'Office',
      section: Section.Expenses,
      variant: undefined,
    },
  ],
  [
    'a verification transfer to someone unknown',
    {
      ext: 'pdf',
      name: 'verification.pdf',
      text: TRANSFER('JAN KOWALSKI', 'John Doe', 'reference: weryfikacja amount: -1,00 PLN'),
    },
    {
      notes: [
        'counterparty not recognised: John Doe',
      ],
      party: 'Unknown',
      variant: 'Verification',
    },
  ],
  [
    'a statement item for ZUS',
    {
      ext: 'pdf',
      text: 'Print-out date Transaction date PRZELEW NA RACHUNEK ZUS -500,00 PLN 2026-03-15 From account: 1 JAN KOWALSKI To account: 2 Zakład Ubezpieczeń Społecznych Reference: ZUS',
    },
    {
      amount: -500,
      date: '2026-03-15',
      party: 'ZUS',
      period: '2026-02',
      rule: 'BANK_STATEMENT_ITEM',
    },
  ],
  [
    'a statement item whose sum Drive reads last of all',
    {
      ext: 'pdf',
      text: 'Print-out date: 2026-03-16 Transaction date 2026-03-15 Booking date 2026-03-15 PRZELEW NA RACHUNEK ZUS From account: 1 JAN KOWALSKI To account: 2 Zakład Ubezpieczeń Społecznych Reference: ZUS 03.2026 -1 500,00 PLN The document is a printout',
    },
    {
      amount: -1500,
      date: '2026-03-15',
      party: 'ZUS',
      period: '2026-02',
      rule: 'BANK_STATEMENT_ITEM',
    },
  ],
  [
    'a statement item for the tax office',
    {
      ext: 'pdf',
      text: 'Print-out date Transaction date -961,00 PLN 2026-03-15 From account: 1 JAN KOWALSKI To account: 2 Urząd Skarbowy Reference: PIT',
    },
    {
      party: 'US',
      section: Section.Pit,
    },
  ],
  [
    'a statement item from the client',
    {
      ext: 'pdf',
      text: 'Print-out date Transaction date 9 000,00 PLN 2026-03-15 From account: 1 Acme Ltd To account: 2 JAN KOWALSKI Reference: 1',
    },
    {
      party: 'Acme',
      section: Section.Income,
    },
  ],
  [
    'a statement item without an amount',
    {
      ext: 'pdf',
      fallbackDate: '2026-03-15',
      text: 'Print-out date Transaction date nothing',
    },
    {
      amount: undefined,
      party: 'Unknown',
      section: Section.Expenses,
    },
  ],
];

export const DOCUMENT_CASES: readonly Case[] = [
  ...ZUS_DECLARATIONS,
  ...ZUS_HOLIDAY,
  ...ZUS_REGISTRATION,
  ...ZUS_LETTERS,
  ...TAX,
  ...CEIDG,
  ...BANK_DETAILS,
  ...CONTRACTS,
  ...INVOICES,
  ...PAYMENTS,
];
