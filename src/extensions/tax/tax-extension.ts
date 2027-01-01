import type { Extension } from '../../books/extension.ts';
import { taxKinds } from './tax-kinds.ts';

export const taxExtension: Extension = {
  kinds: taxKinds,
  name: 'tax office',
};
