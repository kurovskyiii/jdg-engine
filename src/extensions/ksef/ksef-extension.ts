import type { Extension } from '../../books/extension.ts';
import { ksefPrintout } from './ksef-printout.ts';
import { ksefXml } from './ksef-xml.ts';

export const ksefExtension: Extension = {
  invoices: [
    ksefXml,
    ksefPrintout,
  ],
  name: 'KSeF',
};
