import type { EntryStatus } from '../archive/entry-status.ts';
import type { Figures } from '../archive/figures.ts';
import type { Section } from '../archive/section.ts';
import type { Classification, Confidence } from '../documents/document-kind.ts';

export enum SpecialRule {
  Unsorted = 'UNSORTED',
  Duplicate = 'DUPLICATE',
  Sidecar = 'SIDECAR',
}

export interface KnownGroup {
  readonly base: string;
  readonly date: string;
  readonly folder: string;
}

export interface KnownInvoice {
  readonly amount: number;
  readonly currency: string | undefined;
  readonly date: string;
  readonly party: string;
}

export interface KnownDeclaration {
  readonly amount: number;
  readonly ledger: Section;
  readonly period: string;
}

export interface KnownArchive {
  readonly declarations: readonly KnownDeclaration[];
  readonly groups: ReadonlyMap<string, KnownGroup>;
  readonly hashes: ReadonlyMap<string, string>;
  readonly invoices: readonly KnownInvoice[];
  readonly paid: ReadonlySet<string>;
  readonly paths: ReadonlySet<string>;
}

export interface Rename {
  readonly folder: string;
  readonly from: string;
  readonly to: string;
}

export interface FiledFields {
  amount: number | undefined;
  currency: string | undefined;
  data: Figures | undefined;
  date: string | undefined;
  docType: string | undefined;
  due: string | undefined;
  group: string | undefined;
  number: string | undefined;
  party: string | undefined;
  period: string | undefined;
}

export interface WorkEntry extends FiledFields {
  confidence: Confidence;
  readonly ext: string;
  fileName: string;
  folder: string;
  readonly folderHint: string;
  found: Classification | undefined;
  readonly id: string;
  isSecondary: boolean;
  main: WorkEntry | undefined;
  mainKnown: KnownGroup | undefined;
  readonly name: string;
  notes: string[];
  renameKnown: Rename | undefined;
  rule: string;
  readonly sha256: string;
  status: EntryStatus;
}

export interface PlannedFile extends Readonly<FiledFields> {
  readonly confidence: Confidence;
  readonly ext: string;
  readonly fileName: string;
  readonly folder: string;
  readonly id: string;
  readonly name: string;
  readonly notes: readonly string[];
  readonly path: string;
  readonly renameKnown: Rename | undefined;
  readonly rule: string;
  readonly sha256: string;
  readonly status: EntryStatus;
}

export const pathOf = ({ folder, fileName }: Pick<WorkEntry, 'fileName' | 'folder'>): string =>
  `${folder}/${fileName}`;

export const stemOf = (fileName: string): string => fileName.replace(/\.[^.]+$/, '');

export interface FoundEntry extends WorkEntry {
  found: Classification;
}

export const checkIsFound = (entry: WorkEntry): entry is FoundEntry => entry.found !== undefined;
