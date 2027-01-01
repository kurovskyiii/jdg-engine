// Why: every payer of ZUS contributions and of income tax has an account whose first digits never
// change, whatever bank or service sends the money: 60000002 026 for ZUS and 10100071 222 for the
// mikrorachunek podatkowy.
const ZUS_ACCOUNT = /60000002026\d{13}/;
const TAX_ACCOUNT = /10100071222[12]\d{12}/;

// Why: only a transfer to a tax office has the symbol of a tax form among its fields.
const TAX_FIELD =
  /Symbol(?: formularza)?(?: lub p[lł]atno[sś]ci)?:? (?:PIT|PP[EL]|VAT|PCC)|\/SFP\//;

const ZUS_NAME = /Zak[lł]?ad Ubezpiecze[nń]? Spo[lł]?ecznych|\bZUS\b/i;
const TAX_NAME = /Urz[aą]d Skarbowy|Krajowa Administracja Skarbowa|Izba Administracji Skarbowej/i;

// Why: a payment made on a website reaches the bank as one to the service that carried it, so only
// its title tells what was paid; anyone else may write "PIT" or "ZUS" in the title of a bill.
const PAYMENT_SERVICE =
  /Autopay|Blue Media|Krajowa Izba Rozliczeniowa|Paybynet|PayU\b|PayPro|Przelewy24|Krajowy Integrator P[lł]atno[sś]ci|Tpay|Dotpay|eCard|Polskie ePłatności|imoje|Paynow/i;
const ZUS_TITLE = /\bZUS\b|sk[lł]adk[aięi]/i;
const TAX_TITLE =
  /\bPIT(?:-?\d+\w*)?\b|\bPPE\b|podat(?:ek|ku) dochodow|mikrorachun|zaliczk\w+ na podatek/i;

export enum PublicPayee {
  Tax = 'US',
  Zus = 'ZUS',
}

export interface TransferParties {
  readonly payee: string;
  readonly title: string;
}

function payeeByAccount(text: string): PublicPayee | undefined {
  const digits = text.replace(/[\s-]/g, '');
  if (ZUS_ACCOUNT.test(digits)) {
    return PublicPayee.Zus;
  }
  return TAX_ACCOUNT.test(digits) || TAX_FIELD.test(text) ? PublicPayee.Tax : undefined;
}

export function payeeByName(name: string): PublicPayee | undefined {
  if (ZUS_NAME.test(name)) {
    return PublicPayee.Zus;
  }
  return TAX_NAME.test(name) ? PublicPayee.Tax : undefined;
}

function payeeByTitle({ payee, title }: TransferParties): PublicPayee | undefined {
  if (!PAYMENT_SERVICE.test(payee)) {
    return undefined;
  }
  if (ZUS_TITLE.test(title)) {
    return PublicPayee.Zus;
  }
  return TAX_TITLE.test(title) ? PublicPayee.Tax : undefined;
}

export const findPublicPayee = (text: string, parties: TransferParties): PublicPayee | undefined =>
  payeeByAccount(text) ?? payeeByName(parties.payee) ?? payeeByTitle(parties);
