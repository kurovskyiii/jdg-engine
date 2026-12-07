import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { loadEngine, plain, SAMPLE_ENV } from '../support/engine.mjs';

const { Text, Month } = loadEngine(SAMPLE_ENV);

describe('Text', () => {
  test('normalizes special spaces and dashes', () => {
    assert.equal(Text.normalize(' a b–c \n d '), 'a b-c d');
  });

  test('joins digits typed into form boxes', () => {
    assert.equal(Text.joinSpacedDigits('2 2 - 0 9 - 2 0 2 5'), '22-09-2025');
  });

  test('finds dates in numeric and word forms', () => {
    assert.equal(Text.findDate('dnia 19 czerwca 2026 r.', [Text.DATE.dmyWords]), '2026-06-19');
    assert.equal(Text.findDate('x 31.12.2025 y', [Text.DATE.ymd, Text.DATE.dmy]), '2025-12-31');
    assert.equal(Text.findDate('no date', [Text.DATE.ymd]), null);
    assert.equal(Text.findDate('2026-13-01', [Text.DATE.ymd]), null);
  });

  test('reads Polish and English amounts', () => {
    assert.equal(Text.money('8 725,00'), 8725);
    assert.equal(Text.money('-997,00'), -997);
    assert.equal(Text.money('1,441.80'), 1441.8);
    assert.equal(Text.money(undefined), null);
  });

  test('makes a file-name part', () => {
    assert.equal(Text.fileNamePart('FS 53951/MAG/08/2026'), 'FS-53951-MAG-08-2026');
  });
});

describe('Month', () => {
  test('steps over year boundaries', () => {
    assert.equal(Month.previous('2026-01-15'), '2025-12');
    assert.equal(Month.next('2025-12'), '2026-01');
    assert.deepEqual(plain(Month.range('2025-11', '2026-02')), ['2025-11', '2025-12', '2026-01', '2026-02']);
  });
});
