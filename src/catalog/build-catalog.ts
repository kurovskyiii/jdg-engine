import type { Extension } from '../books/extension.ts';
import { formsOfExtension } from '../books/forms-of-extension.ts';
import { invoiceKinds } from '../books/invoice-kinds.ts';
import { labelledInvoiceReader } from '../books/labelled-invoice.ts';
import { labelledTransferReader } from '../books/labelled-transfer.ts';
import { paymentKinds } from '../books/payment-kinds.ts';
import type { Catalog } from '../documents/catalog.ts';
import { createCatalog } from '../documents/catalog.ts';
import { ceidgExtension } from '../extensions/ceidg/ceidg-extension.ts';
import { contractsExtension } from '../extensions/contracts/contracts-extension.ts';
import { ersteExtension } from '../extensions/erste/erste-extension.ts';
import { infaktExtension } from '../extensions/infakt/infakt-extension.ts';
import { ksefExtension } from '../extensions/ksef/ksef-extension.ts';
import { taxExtension } from '../extensions/tax/tax-extension.ts';
import { zusExtension } from '../extensions/zus/zus-extension.ts';
import type { Settings } from '../settings/settings.ts';

const coreOf = ({ owner }: Settings): Extension => ({
  invoices: [
    labelledInvoiceReader(owner),
  ],
  kinds: [
    ...paymentKinds,
    ...invoiceKinds,
  ],
  name: 'core',
  transfers: [
    labelledTransferReader,
  ],
});

// Why: a new bank, program or office is one more extension in this list, and nothing else changes.
const extensionsOf = (settings: Settings): readonly Extension[] => [
  zusExtension(settings),
  taxExtension,
  ceidgExtension,
  infaktExtension(settings),
  ksefExtension,
  ersteExtension,
  contractsExtension(settings),
];

export function buildCatalog(settings: Settings): Catalog {
  const extensions = [
    ...extensionsOf(settings),
    coreOf(settings),
  ];
  return createCatalog({
    kinds: extensions.flatMap(({ kinds = [] }) => kinds),
    shared: extensions.flatMap((extension) => formsOfExtension(extension, settings)),
  });
}
