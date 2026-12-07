export interface SourceDocument {
  readonly ext: string;
  readonly fallbackDate: string | undefined;
  readonly folderHint: string;
  readonly id: string;
  readonly name: string;
  readonly sha256: string;
  readonly text: string;
}
