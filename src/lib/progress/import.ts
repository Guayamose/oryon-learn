import type { DiagnosticResult, ExerciseProgress, LessonProgress } from './store';

export interface ImportedProgress {
  lessons: Record<string, LessonProgress>;
  exercises: Record<string, ExerciseProgress>;
  diagnostics: Record<string, DiagnosticResult>;
  last?: { lessonId: string; url: string; title: string; at: string };
}

function invalid(path: string, expected: string): never {
  throw new Error(`El progreso no es válido: ${path} debe ser ${expected}.`);
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid(path, 'un objeto');
  return value as Record<string, unknown>;
}

function text(value: unknown, path: string, nonempty = false): asserts value is string {
  if (typeof value !== 'string' || (nonempty && !value.trim())) invalid(path, nonempty ? 'texto no vacío' : 'texto');
}

function timestamp(value: unknown, path: string): void {
  text(value, path);
  const parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!parts || !Number.isFinite(Date.parse(value))) invalid(path, 'una fecha ISO válida');
  const [, year, month, day, hour, minute, second] = parts.map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > days[month - 1] || hour > 23 || minute > 59 || second > 59) invalid(path, 'una fecha ISO válida');
}

function records(value: unknown, path: string, validate: (entry: Record<string, unknown>, path: string) => void): void {
  for (const [key, entry] of Object.entries(object(value, path))) {
    if (!key.trim()) invalid(`la clave de ${path}`, 'texto no vacío');
    validate(object(entry, `${path}.${key}`), `${path}.${key}`);
  }
}

/** Valida todo antes de cambiar o persistir el estado. Conserva el formato plano v1 y los backups sin metadatos. */
export function parseProgressImport(json: string): ImportedProgress {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error('El fichero no contiene JSON válido.');
  }
  const data = object(parsed, 'el fichero');
  if ('app' in data && data.app !== 'atlas') invalid('app', '"atlas"');
  if ('version' in data && data.version !== 1) invalid('version', '1 (versión compatible)');
  if ('exportedAt' in data) timestamp(data.exportedAt, 'exportedAt');

  records(data.lessons, 'lessons', (lesson, path) => {
    if ('visitedAt' in lesson) timestamp(lesson.visitedAt, `${path}.visitedAt`);
    if ('completedAt' in lesson) timestamp(lesson.completedAt, `${path}.completedAt`);
    if ('read' in lesson && (typeof lesson.read !== 'number' || !Number.isFinite(lesson.read) || lesson.read < 0 || lesson.read > 1)) invalid(`${path}.read`, 'un número entre 0 y 1');
  });
  if ('exercises' in data) records(data.exercises, 'exercises', (exercise, path) => {
    if (typeof exercise.correct !== 'boolean') invalid(`${path}.correct`, 'un booleano');
    if (typeof exercise.attempts !== 'number' || !Number.isSafeInteger(exercise.attempts) || exercise.attempts < 0) invalid(`${path}.attempts`, 'un entero no negativo');
    timestamp(exercise.at, `${path}.at`);
  });
  if ('diagnostics' in data) records(data.diagnostics, 'diagnostics', (diagnostic, path) => {
    timestamp(diagnostic.at, `${path}.at`);
    if (!Array.isArray(diagnostic.skippable)) invalid(`${path}.skippable`, 'una lista de identificadores');
    diagnostic.skippable.forEach((id, index) => text(id, `${path}.skippable[${index}]`, true));
    if (typeof diagnostic.score !== 'number' || !Number.isFinite(diagnostic.score)) invalid(`${path}.score`, 'un número finito');
  });
  if ('last' in data) {
    const last = object(data.last, 'last');
    text(last.lessonId, 'last.lessonId', true);
    text(last.url, 'last.url', true);
    text(last.title, 'last.title');
    timestamp(last.at, 'last.at');
  }
  return {
    lessons: data.lessons as ImportedProgress['lessons'],
    exercises: (data.exercises ?? {}) as ImportedProgress['exercises'],
    diagnostics: (data.diagnostics ?? {}) as ImportedProgress['diagnostics'],
    last: data.last as ImportedProgress['last'],
  };
}
