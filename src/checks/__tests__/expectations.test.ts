import { describe, expect, it } from 'bun:test';

import { FEBRUARY } from '../../archive/__tests__/index-row.fixtures.ts';
import { SAMPLE_CATALOG } from '../../catalog/__tests__/sample-catalog.fixtures.ts';
import type { Catalog } from '../../documents/catalog.ts';
import { createCatalog } from '../../documents/catalog.ts';
import { DocType } from '../../documents/doc-type.ts';
import { Importance } from '../../documents/document-kind.ts';
import { SAMPLE_SETTINGS } from '../../settings/__tests__/settings.fixtures.ts';
import { buildMonthRecords } from '../build-month-records.ts';
import { Status } from '../status.ts';

const withoutAct = FEBRUARY.filter(({ docType }) => !docType.startsWith(DocType.Act));

const february = (catalog: Catalog, today: string) =>
  buildMonthRecords({
    adjustments: [],
    catalog,
    months: [
      '2026-02',
    ],
    rows: withoutAct,
    settings: SAMPLE_SETTINGS,
    today,
  })[0]?.statuses;

const requiringAct = createCatalog({
  ...SAMPLE_CATALOG,
  kinds: SAMPLE_CATALOG.kinds.map((kind) =>
    kind.types.includes(DocType.Act) && kind.monthly
      ? {
          ...kind,
          monthly: {
            ...kind.monthly,
            importance: Importance.Required,
          },
        }
      : kind,
  ),
});

const withoutActKind = createCatalog({
  ...SAMPLE_CATALOG,
  kinds: SAMPLE_CATALOG.kinds.filter(({ types }) => !types.includes(DocType.Act)),
});

describe('what the catalogue expects every month', () => {
  it('is shown but fails no month when it only informs', () => {
    expect(february(SAMPLE_CATALOG, '2026-04-01')).toMatchObject({
      act: Status.Bad,
      status: Status.Ok,
    });
  });

  it('fails the month when it is required, once its deadline has passed', () => {
    expect(february(requiringAct, '2026-04-01')?.status).toBe(Status.Bad);
    expect(february(requiringAct, '2026-03-19')?.status).toBe(Status.Pending);
  });

  it('is asked of no one whose catalogue does not hold it', () => {
    expect(february(withoutActKind, '2026-04-01')?.act).toBe(Status.NotApplicable);
  });
});
