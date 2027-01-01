import { describe, expect, it } from 'bun:test';

import { monthChecked, periodFolder, readPeriodFolder, Section } from '../section.ts';
import {
  checkHasVariant,
  checkIsConfirmationOrCopy,
  checkIsCorrection,
  Variant,
} from '../variant.ts';

describe('a folder of a period', () => {
  it('is read back as it was written', () => {
    const place = {
      month: '2026-11',
      section: Section.Zus,
    };

    expect(readPeriodFolder(periodFolder(place))).toEqual(place);
    expect(readPeriodFolder('Periods/2026/Annual')).toBeUndefined();
    expect(readPeriodFolder('Periods/2026/11/Other')).toBeUndefined();
  });

  it('is checked in the month its documents are settled', () => {
    expect(
      monthChecked({
        month: '2026-12',
        section: Section.Pit,
      }),
    ).toBe('2027-01');
    expect(
      monthChecked({
        month: '2026-12',
        section: Section.Income,
      }),
    ).toBe('2026-12');
  });
});

describe('a variant in a file name', () => {
  const named = (fileName: string) => ({
    fileName,
  });

  it('is found at the end, before another one and before a number', () => {
    expect(checkIsCorrection(named('x_DRA_for-2025-09_Correction-02_UPP.zip'))).toBe(true);
    expect(checkIsConfirmationOrCopy(named('x_DRA_for-2025-09_Correction-02_UPP.zip'))).toBe(true);
    expect(checkIsConfirmationOrCopy(named('x_DRA_InFakt-Copy.pdf'))).toBe(true);
    expect(checkHasVariant(named('x_Payment_Verification_2.pdf'), Variant.Verification)).toBe(true);
  });

  it('is not seen in a word that only begins like one', () => {
    expect(checkIsCorrection(named('x_Shop_Invoice-Correction_FA-1.pdf'))).toBe(false);
    expect(checkIsConfirmationOrCopy(named('x_UPPER_Invoice.pdf'))).toBe(false);
  });
});
