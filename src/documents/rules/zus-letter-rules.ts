import { DatePattern, findDate } from '../../calendar/iso-date.ts';
import type { Owner } from '../../settings/settings.ts';
import { parseMoney } from '../../text/parse-money.ts';
import type { DocumentRule } from '../document-rule.ts';
import { Need } from '../document-rule.ts';
import { dateGroup } from './group-key.ts';
import { findLetterDate } from './letter-date.ts';
import { placeInFolder, placeInYear } from './placement.ts';

const COMPANY_ZUS = 'Company/ZUS';

const outgoingConfirmationRule: DocumentRule = {
  docType: 'Letter-Out',
  extensions: [
    'pdf',
    'xml',
  ],
  extract: ({ text }) => ({
    date: findDate(text, [
      DatePattern.delivered,
      DatePattern.yearMonthDay,
    ]),
    variant: 'UPP',
  }),
  group: dateGroup('ZUSOUT'),
  id: 'ZUS_LETTER_OUT_UPP',
  isSecondary: true,
  party: 'ZUS',
  place: placeInFolder(COMPANY_ZUS),
  when: {
    all: [
      /Po[sś]wiadczenie/i,
      /Pismo og[oó]lne POG/i,
    ],
  },
};

const incomingConfirmationRule: DocumentRule = {
  docType: 'Letter',
  extensions: [
    'pdf',
    'xml',
  ],
  extract: ({ text }) => ({
    date: findDate(text, [
      /Data odbioru:? (?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/i,
      /DataOdbioru>(?<y>20\d\d)-(?<m>\d\d)-(?<d>\d\d)/,
      DatePattern.yearMonthDay,
    ]),
    variant: 'UPO',
  }),
  group: dateGroup('ZUSIN'),
  id: 'ZUS_IN_UPO',
  isSecondary: true,
  party: 'ZUS',
  place: placeInFolder(COMPANY_ZUS),
  when: {
    all: [
      /Zak[lł]ad Ubezpiecze[nń] Spo[lł]ecznych|>ZUS</i,
    ],
    any: [
      /Po[sś]wiadczenie Odbioru/i,
      /DataOdbioru/,
    ],
  },
};

const letterXmlRule: DocumentRule = {
  docType: 'Letter',
  extensions: [
    'xml',
  ],
  group: dateGroup('ZUSIN'),
  id: 'ZUS_LETTER_XML',
  isSecondary: true,
  party: 'ZUS',
  place: placeInFolder(COMPANY_ZUS),
  when: {
    all: [
      /<\w+:Tytul>Pismo ZUS/,
    ],
  },
};

const annualInfoRule: DocumentRule = {
  docType: 'Annual-Info',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => ({
    period: /na 31 grudnia (20\d\d)/.exec(text)?.[1],
  }),
  id: 'ZUS_ANNUAL_INFO',
  needs: [
    Need.Period,
  ],
  party: 'ZUS',
  place: placeInYear,
  when: {
    all: [
      /ustalili[sś]my na (?:Pana|Pani|Pa[nń]stwa) koncie saldo/i,
    ],
  },
};

const healthOverpaymentRule: DocumentRule = {
  docType: 'Health-Overpayment',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => ({
    amount: parseMoney(/w wysoko[sś]ci:? ?([\d ]+,\d\d) ?z[lł]/i.exec(text)?.[1]),
    date: findLetterDate(text),
    period: /zdrowotne za rok (20\d\d)/i.exec(text)?.[1],
  }),
  group: dateGroup('ZUSIN'),
  id: 'ZUS_HEALTH_OVERPAYMENT',
  needs: [
    Need.Amount,
    Need.Date,
    Need.Period,
  ],
  party: 'ZUS',
  place: placeInYear,
  when: {
    all: [
      /rocznej nadp[lł]aty sk[lł]adki na ubezpieczenie zdrowotne/i,
    ],
  },
};

const noArrearsRule: DocumentRule = {
  docType: 'No-Arrears-Certificate',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => ({
    date: findLetterDate(text),
  }),
  id: 'ZUS_NO_ARREARS',
  needs: [
    Need.Date,
  ],
  party: 'ZUS',
  place: placeInFolder(COMPANY_ZUS),
  when: {
    all: [
      /ZA[SŚ]WIADCZENIE O NIEZALEGANIU W OP[LŁ]ACANIU SK[LŁ]ADEK/i,
    ],
  },
};

const letterRule = (owner: Owner): DocumentRule => ({
  docType: 'Letter',
  extensions: [
    'pdf',
  ],
  extract: ({ text }) => ({
    date: findLetterDate(text),
  }),
  group: dateGroup('ZUSIN'),
  id: 'ZUS_LETTER',
  needs: [
    Need.Date,
  ],
  party: 'ZUS',
  place: placeInFolder(COMPANY_ZUS),
  when: {
    all: [
      /Szanown[yai] Pa(?:nie|ni|[nń]stwo)/i,
      new RegExp(`${owner.nip}|${owner.surname}`),
    ],
    any: [
      /Oddzia[lł] w /i,
      /Inspektorat/i,
      /Zak[lł]ad Ubezpiecze[nń]/i,
      /PUE/,
    ],
  },
});

export const zusLetterRules = (owner: Owner): DocumentRule[] => [
  outgoingConfirmationRule,
  incomingConfirmationRule,
  letterXmlRule,
  annualInfoRule,
  healthOverpaymentRule,
  noArrearsRule,
  letterRule(owner),
];
