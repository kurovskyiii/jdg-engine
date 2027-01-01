import type { DocumentKind, SharedForm } from '../documents/document-kind.ts';
import type { InvoiceReader } from './invoice.ts';
import type { TransferReader } from './transfer.ts';

// Why: the core keeps the books and knows no bank, program or office. Each of them is an extension
// that adds kinds of its own or reads the invoices and the transfers the core already keeps.
export interface Extension {
  readonly forms?: readonly SharedForm[];
  readonly invoices?: readonly InvoiceReader[];
  readonly kinds?: readonly DocumentKind[];
  readonly name: string;
  readonly transfers?: readonly TransferReader[];
}
