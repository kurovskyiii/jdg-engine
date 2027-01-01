import type { DraFigures, Pit5Figures } from '../archive/figures.ts';
import { checkIsDraFigures } from '../archive/figures.ts';
import type { IndexRow } from '../archive/index-row.ts';
import { checkIsConfirmationOrCopy, checkIsCorrection } from '../archive/variant.ts';
import { DocType } from '../documents/doc-type.ts';

export interface DeclarationFigures {
  readonly dra: ReadonlyMap<string, DraFigures>;
  readonly pit5: ReadonlyMap<string, Pit5Figures>;
}

const XML = /\.xml$/i;

// Why: the last PIT-5 of a period counts, even one whose figures could not be read.
function setOrDelete<TValue>(
  map: Map<string, TValue>,
  key: string,
  value: TValue | undefined,
): void {
  if (value === undefined) {
    map.delete(key);
  } else {
    map.set(key, value);
  }
}

// Why: the declaration XML wins over the copy of it inside the UPP zip.
export function readDeclarationFigures(rows: readonly IndexRow[]): DeclarationFigures {
  const dra = new Map<string, DraFigures>();
  const pit5 = new Map<string, Pit5Figures>();
  for (const row of rows) {
    const { data, docType, fileName, period } = row;
    const isXml = XML.test(fileName);
    const isMain = isXml && !checkIsConfirmationOrCopy(row);
    if (
      docType === DocType.Dra &&
      !checkIsCorrection(row) &&
      data &&
      checkIsDraFigures(data) &&
      (!dra.has(period) || isMain)
    ) {
      dra.set(period, data);
    }
    if (docType === DocType.Pit5) {
      setOrDelete(pit5, period, data && !checkIsDraFigures(data) ? data : undefined);
    }
  }
  return {
    dra,
    pit5,
  };
}
