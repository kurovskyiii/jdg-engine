export const extensionOf = (fileName: string): string =>
  (fileName.split('.').pop() ?? '').toLowerCase();

export const checkIsXml = ({ fileName }: { readonly fileName: string }): boolean =>
  extensionOf(fileName) === 'xml';
