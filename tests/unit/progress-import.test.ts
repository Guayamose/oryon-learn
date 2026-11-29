import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseProgressImport } from '@/lib/progress/import';

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
});
const { useProgress, exportProgress } = await import('@/lib/progress/store');
const at = '2026-11-29T12:34:56.789Z';
const valid = {
  app: 'atlas', version: 1, exportedAt: at,
  lessons: { 'm00-l01': { visitedAt: at, completedAt: at, read: 0.75 } },
  exercises: { 'm00-l01#example': { correct: true, attempts: 2, at } },
  diagnostics: { m00: { at, skippable: ['m00-l01'], score: 1 } },
  last: { lessonId: 'm00-l01', url: '/m00-herramientas/01-entornos-reproducibles/', title: 'Entornos', at },
};

beforeEach(() => { useProgress.getState().reset(); storage.clear(); });
afterAll(() => vi.unstubAllGlobals());

describe('importación de progreso', () => {
  it('conserva un backup v1 válido y su exportación sin cambiar versiones ni datos', () => {
    useProgress.getState().importState(JSON.stringify(valid));
    const exported = JSON.parse(exportProgress());
    expect(exported).toMatchObject({ ...valid, exportedAt: expect.any(String) });
    expect(exported.version).toBe(1);
    expect(JSON.parse(storage.get('atlas-progress')!).version).toBe(1);
  });

  it('acepta el formato histórico sin metadatos y registros opcionales ausentes', () => {
    expect(parseProgressImport(JSON.stringify({ lessons: valid.lessons }))).toEqual({ lessons: valid.lessons, exercises: {}, diagnostics: {}, last: undefined });
    expect(parseProgressImport(JSON.stringify({ lessons: { 'future-lesson-id': {} } })).lessons).toEqual({ 'future-lesson-id': {} });
  });

  it('acepta fechas ISO con zona y no normaliza datos válidos', () => {
    const date = '2024-02-29T23:00:00+01:00';
    expect(parseProgressImport(JSON.stringify({ lessons: { x: { visitedAt: date, read: 0 } } })).lessons.x.visitedAt).toBe(date);
  });

  const invalid = [
    ['JSON truncado', '{'], ['raíz nula', 'null'], ['raíz como lista', '[]'],
    ['sin lessons', '{}'], ['lessons como cadena', '{"lessons":"mal"}'],
    ['lessons como lista', '{"lessons":[]}'], ['lección nula', '{"lessons":{"x":null}}'],
    ['fecha numérica', '{"lessons":{"x":{"visitedAt":42}}}'],
    ['fecha imposible', '{"lessons":{"x":{"visitedAt":"2026-02-31T12:00:00.000Z"}}}'],
    ['lectura fuera de rango', '{"lessons":{"x":{"read":1.1}}}'],
    ['lectura nula', '{"lessons":{"x":{"read":null}}}'],
    ['exercises como lista', '{"lessons":{},"exercises":[]}'],
    ['correct de tipo incorrecto', JSON.stringify({ ...valid, exercises: { x: { correct: 'true', attempts: 1, at } } })],
    ['intentos negativos', JSON.stringify({ ...valid, exercises: { x: { correct: true, attempts: -1, at } } })],
    ['intentos fraccionarios', JSON.stringify({ ...valid, exercises: { x: { correct: true, attempts: 1.5, at } } })],
    ['fecha de ejercicio ausente', '{"lessons":{},"exercises":{"x":{"correct":true,"attempts":1}}}'],
    ['diagnóstico nulo', '{"lessons":{},"diagnostics":{"m00":null}}'],
    ['skippable de tipo incorrecto', JSON.stringify({ ...valid, diagnostics: { m00: { at, score: 1, skippable: [3] } } })],
    ['score de tipo incorrecto', JSON.stringify({ ...valid, diagnostics: { m00: { at, score: '1', skippable: [] } } })],
    ['last nulo', '{"lessons":{},"last":null}'],
    ['url de tipo incorrecto', JSON.stringify({ ...valid, last: { ...valid.last, url: 1 } })],
    ['app incorrecta', JSON.stringify({ ...valid, app: 'other' })],
    ['versión incompatible', JSON.stringify({ ...valid, version: 2 })],
  ];
  it.each(invalid)('rechaza %s sin cambiar el estado ni el backup persistido', (_name, json) => {
    useProgress.getState().importState(JSON.stringify(valid));
    const state = useProgress.getState();
    const saved = storage.get('atlas-progress');
    expect(() => state.importState(json)).toThrow(/válido|válida|válido:/);
    expect(useProgress.getState()).toBe(state);
    expect(storage.get('atlas-progress')).toBe(saved);
    expect(JSON.parse(exportProgress())).toMatchObject({ ...valid, exportedAt: expect.any(String) });
  });
});
