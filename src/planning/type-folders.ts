import { ArchiveRoot } from '../archive/archive-layout.ts';
import { checkIsArchived } from '../archive/entry-status.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { baseTypeOf } from '../documents/doc-type.ts';

// Why: a year has its months to keep the documents apart, while a contract or a company folder only
// grows, so a type that fills it gets a folder of its own there.
const GROWING_FOLDER = new RegExp(`^(?:${ArchiveRoot.Contracts}|${ArchiveRoot.Company})/[^/]+$`);
const MOST_IN_FOLDER = 5;

const PLURALS: readonly (readonly [
  RegExp,
  string,
])[] = [
  [
    /endix$/,
    'endices',
  ],
  [
    /endum$/,
    'enda',
  ],
  [
    /([^aeiou])y$/,
    '$1ies',
  ],
  [
    /(x|ch|sh)$/,
    '$1es',
  ],
  // Why: a code such as ZZA has no plural, and Terms is one already.
  [
    /([a-rt-z])$/,
    '$1s',
  ],
];

function pluralOf(type: string): string {
  const [ending, plural] = PLURALS.find(([pattern]) => pattern.test(type)) ?? [];
  return ending && plural ? type.replace(ending, plural) : type;
}

export function typeFolderOf(folder: string, docType: string): string | undefined {
  return GROWING_FOLDER.test(folder) && docType
    ? `${folder}/${pluralOf(baseTypeOf(docType))}`
    : undefined;
}

export const foldersOf = (paths: ReadonlySet<string>): Set<string> =>
  new Set(
    [
      ...paths,
    ].map((path) => path.slice(0, path.lastIndexOf('/'))),
  );

export interface Move {
  readonly fileId: string;
  readonly fileName: string;
  readonly from: string;
  readonly to: string;
}

// Why: a document is counted once, however many files it has: a scan, an XML, a confirmation.
export function planTypeMoves(rows: readonly IndexRow[]): Move[] {
  const filed = rows.filter(({ status }) => checkIsArchived(status));
  const crowds = new Map<string, IndexRow[]>();
  for (const row of filed) {
    const to = typeFolderOf(row.folder, row.docType);
    if (to) {
      crowds.set(to, [
        ...(crowds.get(to) ?? []),
        row,
      ]);
    }
  }
  return [
    ...crowds,
  ].flatMap(([to, members]) => {
    const documents = new Set(members.map(({ date, docType }) => `${date}|${docType}`));
    return documents.size > MOST_IN_FOLDER
      ? members.map(({ fileId, fileName, folder }) => ({
          fileId,
          fileName,
          from: folder,
          to,
        }))
      : [];
  });
}
