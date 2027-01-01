import { describe, expect, it } from 'bun:test';

import { parseDraFigures } from '../../documents/reading/parse-dra-figures.ts';
import { parsePit5Figures } from '../../documents/reading/parse-pit5-figures.ts';
import { readFigures, writeFigures } from '../figures-json.ts';

describe('figures in the Index', () => {
  it('are written with a missing total as null and read back', () => {
    const json = writeFigures({
      health: 1,
      healthBase: 2,
      total: undefined,
    });

    expect(json).toBe('{"health":1,"healthBase":2,"total":null}');
    expect(readFigures(json)).toEqual({
      health: 1,
      healthBase: 2,
      total: undefined,
    });
  });

  it('read PIT-5 figures', () => {
    expect(readFigures('{"rev":3,"cost":1,"inc":2,"soc":0}')).toEqual({
      cost: 1,
      inc: 2,
      rev: 3,
      soc: 0,
    });
  });

  it('read nothing from an empty cell, broken JSON or another shape', () => {
    expect(readFigures('')).toBeUndefined();
    expect(readFigures('{')).toBeUndefined();
    expect(readFigures('[1]')).toBeUndefined();
    expect(readFigures('{"rev":1}')).toBeUndefined();
  });
});

describe('declaration figures', () => {
  it('are read only from a complete declaration', () => {
    expect(parseDraFigures('<VI> <p1>0</p1> <p2>1</p2>')).toBeUndefined();
    expect(parseDraFigures('<X><p5>2.00</p5></X> <VI> <p1>0</p1> <p2>1</p2>')).toEqual({
      health: 1,
      healthBase: 2,
      total: undefined,
    });
    expect(parsePit5Figures('Obliczanie zaliczki')).toBeUndefined();
  });
});
