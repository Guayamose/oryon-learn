import { parse } from 'yaml';

export function readLessonFrontmatter(source) {
  const header = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!header) throw new Error('Falta el frontmatter.');
  const fields = parse(header[1], { maxAliasCount: 0 });
  if (!fields || !/^[mp]\d{2}-l\d{2}$/.test(fields.lesson ?? '')) {
    throw new Error('ID de lección inválido en el frontmatter.');
  }
  if (fields.summary !== undefined && (typeof fields.summary !== 'string' || !fields.summary.length)) {
    throw new Error('El resumen debe ser texto. Usa un bloque YAML para valores con dos puntos.');
  }
  if (fields.objectives !== undefined && (!Array.isArray(fields.objectives) || !fields.objectives.length ||
      fields.objectives.some((objective) => typeof objective !== 'string' || !objective.length))) {
    throw new Error('Cada objetivo debe ser texto dentro de una lista YAML.');
  }
  return { raw: header[0], lesson: fields.lesson, status: fields.status, body: source.slice(header[0].length) };
}
