// Datos reales del temario para las imágenes del README: se leen del repositorio, nunca se escriben a mano.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const ROOT = join(import.meta.dirname, '..', '..');

const read = (path) => readFileSync(join(ROOT, path), 'utf8');

function walk(dir, ext) {
  const out = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walk(path, ext));
    else if (entry.name.endsWith(ext)) out.push(path);
  }
  return out;
}

export function loadModules() {
  return readdirSync(join(ROOT, 'src/content/modules'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(read(`src/content/modules/${f}`)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Etapas del itinerario de src/data/itinerary.ts (orden de estudio). */
export function loadStages() {
  const src = read('src/data/itinerary.ts');
  const field = (block, name) => block.match(new RegExp(`${name}:\\s*'((?:[^'\\\\]|\\\\.)*)'`))?.[1].replace(/\\'/g, "'");
  const blocks = src.split(/\n\s*\{\s*\n|=\s*\{\s*\n/).slice(1);
  return blocks
    .map((b) => ({
      id: field(b, 'id'),
      title: field(b, 'title'),
      titleEn: field(b, 'titleEn'),
      tagline: field(b, 'tagline'),
      taglineEn: field(b, 'taglineEn'),
      modules: [...(b.match(/modules:\s*\[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([mp]\d{2})'/g)].map((m) => m[1]),
    }))
    .filter((s) => s.id && s.title);
}

/** Cifras del temario. Las grandes se redondean hacia abajo a la centena y se marcan con «+». */
export function collectStats() {
  const modules = loadModules();
  const lessons = modules.flatMap((m) => m.lessons);
  const mdx = walk('src/content/lessons', '.mdx').map(read);
  const count = (re) => mdx.reduce((n, s) => n + (s.match(re)?.length ?? 0), 0);
  const papers = new Set(mdx.flatMap((s) => [...s.matchAll(/arxiv\.org\/abs\/(\d{4}\.\d{4,5})/g)].map((m) => m[1])));
  return {
    lessons: lessons.length,
    subjects: modules.filter((m) => m.id.startsWith('m')).length,
    projects: modules.filter((m) => m.id.startsWith('p')).length,
    concepts: modules.reduce((n, m) => n + m.concepts.length, 0),
    hours: Math.round(lessons.reduce((n, l) => n + (l.estimatedMinutes ?? 0), 0) / 60),
    figures: count(/^import \w+ from '@\/widgets\/[mp]\d{2}\//gm),
    exercises: count(/<(?:Quiz|NumericExercise|CodeExercise|ProofExercise)[\s>]/g),
    cells: count(/^\s*```python [^\n]*\brun\b/gm),
    localCells: count(/^\s*```python [^\n]*runtime=["']?local/gm),
    papers: papers.size,
    english: walk('src/content/lessons-en', '.mdx').length,
  };
}

export const floor100 = (n) => Math.floor(n / 100) * 100;

export function fmt(n, locale) {
  return n.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES', { useGrouping: n >= 1000 ? 'always' : false }).replace(/ | /g, locale === 'en' ? ',' : '.');
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  console.log(collectStats());
  console.log(loadStages().map((s) => `${s.id}: ${s.modules.join(' ')}`).join('\n'));
}
