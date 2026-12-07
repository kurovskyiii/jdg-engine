export enum SheetName {
  Index = 'Index',
  Log = 'Log',
  Monthly = 'Monthly',
  Summary = 'Summary',
  Annual = 'Annual',
  Adjustments = 'Adjustments',
}

export enum FolderPath {
  Inbox = '_Inbox',
  Unsorted = '_Inbox/_Unsorted',
  System = '_System',
  Duplicates = '_Archive/Duplicates',
  Sources = '_Archive/Sources',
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
] as const;

export type IndexColumn = (typeof INDEX_COLUMNS)[number];
