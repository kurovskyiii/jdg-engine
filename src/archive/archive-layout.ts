export enum SheetName {
  Index = 'Index',
  Log = 'Log',
  Checklist = 'Checklist',
  Summary = 'Summary',
  Adjustments = 'Adjustments',
  Documents = 'Documents',
  Parties = 'Parties',
}

export enum FolderPath {
  Inbox = '_Inbox',
  Unsorted = '_Unsorted',
  System = '_System',
  Duplicates = '_Archive/Duplicates',
  Sources = '_Archive/Sources',
}

export enum ArchiveRoot {
  Company = 'Company',
  Contracts = 'Contracts',
  Periods = 'Periods',
}

export const INDEX_BOOK = 'JDG Index';

export const INDEX_COLUMNS = [
  'added',
  'date',
  'period',
  'folder',
  'fileName',
  'party',
  'docType',
  'number',
  'amount',
  'currency',
  'group',
  'sha256',
  'fileId',
  'url',
  'rule',
  'confidence',
  'notes',
  'originalName',
  'status',
  'data',
  'due',
] as const;

export type IndexColumn = (typeof INDEX_COLUMNS)[number];
