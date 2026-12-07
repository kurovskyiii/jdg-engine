export interface Report {
  readonly body: string;
  readonly subject: string;
}

export const pluralize = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

export const bulleted = (lines: readonly string[]): string[] => lines.map((line) => `- ${line}`);
