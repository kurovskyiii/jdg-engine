export const extensionOf = (fileName: string): string =>
  (fileName.split('.').pop() ?? '').toLowerCase();
