// Each folder of src imports only from the folders before it, so a change of one never reaches back.

import path from 'node:path';

import { describe, expect, it } from 'bun:test';
import { Glob } from 'bun';

const LAYERS = [
  'calendar',
  'text',
  'schedule',
  'settings',
  'archive',
  'documents',
  'reading',
  'books',
  'extensions',
  'catalog',
  'ledger',
  'planning',
  'checks',
  'integrations',
  'entrypoints',
  'main.ts',
];
// Why: the planner files documents and the checks judge what is filed; neither needs the other.
const APART = [
  'planning',
  'checks',
];

const SOURCE = path.resolve(import.meta.dir, '../../src');

const layerOf = (file: string): string => path.relative(SOURCE, file).split(path.sep)[0] ?? '';

async function findImports(): Promise<
  {
    readonly file: string;
    readonly from: string;
    readonly target: string;
    readonly to: string;
  }[]
> {
  const files = [
    ...new Glob('**/*.ts').scanSync(SOURCE),
  ].filter((file) => !file.includes('__tests__'));
  const imports = await Promise.all(
    files.map(async (file) => {
      const absolute = path.join(SOURCE, file);
      const code = await Bun.file(absolute).text();
      return [
        ...code.matchAll(/from '(\.[^']+)'/g),
      ].map(([, imported = '']) => {
        const target = path.resolve(path.dirname(absolute), imported);
        return {
          file,
          from: layerOf(absolute),
          target,
          to: layerOf(target),
        };
      });
    }),
  );
  return imports.flat();
}

describe('the layers of the engine', () => {
  it('keep every extension to itself, so one is added or removed alone', async () => {
    const extensionOf = (file: string): string => file.split(path.sep)[1] ?? '';
    const mixed = (await findImports()).filter(
      ({ file, from, to, target }) =>
        from === 'extensions' &&
        to === 'extensions' &&
        extensionOf(file) !== extensionOf(path.relative(SOURCE, target)),
    );

    expect(mixed).toEqual([]);
  });

  it('import only downwards, and the planner and the checks not at all from each other', async () => {
    const wrong = (await findImports()).filter(
      ({ from, to }) =>
        LAYERS.indexOf(to) > LAYERS.indexOf(from) ||
        (from !== to && APART.includes(from) && APART.includes(to)),
    );

    expect(wrong).toEqual([]);
  });
});
