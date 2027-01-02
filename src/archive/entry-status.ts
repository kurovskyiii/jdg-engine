export enum EntryStatus {
  Filed = 'filed',
  Again = 'again',
  Check = 'check',
  Unsorted = 'unsorted',
  Duplicate = 'duplicate',
  Deleted = 'deleted',
}

// Why: a document with a field left to check is filed like any other and waits in its place.
export const checkIsArchived = (status: string): boolean =>
  status === EntryStatus.Filed || status === EntryStatus.Check;
