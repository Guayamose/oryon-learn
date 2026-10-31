import { describe, expect, it } from 'vitest';
import { prerequisiteClosure, studyOrder, type GraphData } from '@/lib/graph-types';

const lesson = (id: string, module: string, order: number, deps: string[]) => ({
  id,
  module,
  order,
  deps,
  title: id,
  url: `/${id}/`,
  minutes: 30,
  level: 'core',
  concepts: [],
  written: true,
});

// a → b → d, a → c → d, e suelta
const data = {
  stages: [],
  edges: [],
  concepts: [],
  modules: [
    { id: 'm1', lessons: ['a', 'b', 'c'] },
    { id: 'm2', lessons: ['d', 'e'] },
  ],
  lessons: [lesson('a', 'm1', 1, []), lesson('b', 'm1', 2, ['a']), lesson('c', 'm1', 3, ['a']), lesson('d', 'm2', 1, ['b', 'c']), lesson('e', 'm2', 2, [])],
} as unknown as GraphData;

describe('ruta hacia un objetivo', () => {
  it('reúne todos los prerrequisitos transitivos y nada más', () => {
    expect([...prerequisiteClosure(data, ['d'])].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect([...prerequisiteClosure(data, ['e'])]).toEqual(['e']);
  });

  it('da un orden de estudio válido y estable', () => {
    const order = studyOrder(data, prerequisiteClosure(data, ['d']));
    expect(order).toEqual(['a', 'b', 'c', 'd']);
  });
});
