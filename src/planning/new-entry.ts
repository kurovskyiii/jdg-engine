import { EntryStatus } from '../archive/entry-status.ts';
import { Confidence } from '../documents/document-kind.ts';
import type { SourceDocument } from '../documents/source-document.ts';
import type { WorkEntry } from './plan-entry.ts';

export const newEntry = (document: SourceDocument): WorkEntry => ({
  amount: undefined,
  confidence: Confidence.None,
  currency: undefined,
  data: undefined,
  date: undefined,
  docType: undefined,
  due: undefined,
  ext: document.ext,
  fileName: '',
  folder: '',
  folderHint: document.folderHint,
  found: undefined,
  group: undefined,
  id: document.id,
  isSecondary: false,
  main: undefined,
  mainKnown: undefined,
  name: document.name,
  notes: [],
  number: undefined,
  party: undefined,
  period: undefined,
  renameKnown: undefined,
  rule: '',
  sha256: document.sha256,
  status: EntryStatus.Unsorted,
});
