#!/usr/bin/env node
// Cola de producción de lecciones.
//
//   node scripts/production/next-batch.mjs            imprime los args del siguiente lote ({ lessons: [...] })
//   node scripts/production/next-batch.mjs --size 4   tamaño del lote (por defecto 6)
//   node scripts/production/next-batch.mjs --status   resumen del estado de producción por módulo
//
// El orden de producción es el de estudio: m02 (piloto), m00, m01, m03 ... m31 y después los proyectos.
// Una lección está pendiente si no tiene MDX o su status no es "completa". Las lecciones con MDX en
// "borrador" o "revision" van primero (son lotes interrumpidos que hay que terminar).

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const size = Number(args.includes('--size') ? args[args.indexOf('--size') + 1] : 6);

const ORDER = ['m02', 'm00', 'm01', ...Array.from({ length: 29 }, (_, i) => `m${String(i + 3).padStart(2, '0')}`), ...Array.from({ length: 14 }, (_, i) => `p${String(i + 1).padStart(2, '0')}`)];

const modDir = join(ROOT, 'src', 'content', 'modules');
const files = readdirSync(modDir).filter((f) => f.endsWith('.json'));
const mods = new Map(files.map((f) => [f.slice(0, 3), { file: f, m: JSON.parse(readFileSync(join(modDir, f), 'utf8')) }]));

function lessonStatus(m, l) {
  const dir = join(ROOT, 'src', 'content', 'lessons', m.id);
  const p = join(dir, `l${String(l.order).padStart(2, '0')}-${l.slug}.mdx`);
  if (!existsSync(p)) return 'pendiente';
  const fm = /^---[\s\S]*?status:\s*(\w+)/.exec(readFileSync(p, 'utf8'));
  return fm?.[1] ?? 'borrador';
}

const rows = [];
for (const id of ORDER) {
  const entry = mods.get(id);
  if (!entry) continue;
  const { file, m } = entry;
  for (const l of m.lessons)
    rows.push({
      id: l.id,
      module: m.id,
      file,
      moduleSlugPath: `${m.id}-${m.slug}`,
      title: l.title,
      order: l.order,
      slug: l.slug,
      // política mixta (2026-10-26): Sonnet escribe las lecciones de repaso y núcleo; Opus las avanzadas y de investigación.
      // El revisor es siempre el modelo principal (Opus). Con --opus-only se desactiva.
      ...(!args.includes('--opus-only') && (l.level === 'repaso' || l.level === 'core') ? { authorModel: 'sonnet' } : {}),
      status: lessonStatus(m, l),
    });
}

if (args.includes('--status')) {
  const by = new Map();
  for (const r of rows) {
    const s = by.get(r.module) ?? { completa: 0, revision: 0, borrador: 0, pendiente: 0, total: 0 };
    s[r.status] = (s[r.status] ?? 0) + 1;
    s.total++;
    by.set(r.module, s);
  }
  const tot = { completa: 0, revision: 0, borrador: 0, pendiente: 0, total: 0 };
  for (const [mod, s] of by) {
    for (const k of Object.keys(tot)) tot[k] += s[k] ?? 0;
    if (s.completa || s.revision || s.borrador) console.log(`${mod}: ${s.completa} completas, ${s.revision} en revisión, ${s.borrador} borradores, ${s.pendiente} pendientes de ${s.total}`);
  }
  console.log(`TOTAL: ${tot.completa} completas, ${tot.revision} en revisión, ${tot.borrador} borradores, ${tot.pendiente} pendientes de ${tot.total}`);
  process.exit(0);
}

const unfinished = rows.filter((r) => r.status === 'revision' || r.status === 'borrador');
const pending = rows.filter((r) => r.status === 'pendiente');
const batch = [...unfinished, ...pending].slice(0, size).map(({ status, ...r }) => r);
console.log(JSON.stringify({ lessons: batch }));
