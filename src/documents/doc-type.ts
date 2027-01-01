// Why: the checks and the planner name these types, so their spelling has one home.
export enum DocType {
  Act = 'Act',
  Dra = 'DRA',
  Invoice = 'Invoice',
  InvoiceCorrection = 'Invoice-Correction',
  Kpir = 'KPiR',
  NonresidentTax = 'Nonresident-Tax',
  OwnTransfer = 'Own-Transfer',
  Payment = 'Payment',
  Pit36 = 'PIT-36',
  Pit5 = 'PIT-5',
  PitPayment = 'PIT-Payment',
  Proforma = 'Proforma',
  Receipt = 'Receipt',
  Refund = 'Refund',
  RwsDecision = 'RWS-Decision',
  TaxPayment = 'Tax-Payment',
}

const NUMBER = /-\d\d$/;

// Why: a numbered document, "Act-15", is one of its type.
export const baseTypeOf = (docType: string): string => docType.replace(NUMBER, '');
