#!/usr/bin/env node
// Herramientas para la fase de resolución de prerrequisitos entre módulos.
//
//   node scripts/curriculum/resolve-tools.mjs export
//       escribe scripts/curriculum/out/concepts/<mod>.txt   (conceptos de cada módulo, una línea por concepto)
//       y      scripts/curriculum/out/pending/<mod>.json    (requiresExternal pendientes de cada módulo)
//
//   node scripts/curriculum/resolve-tools.mjs apply
//       lee scripts/curriculum/out/resolutions/<mod>.json   ([{ lesson, idx, conceptIds, gap }])
//       añade los conceptIds a requires de la lección y elimina las entradas resueltas de requiresExternal.
//       Las entradas con gap y sin conceptIds se quedan pendientes.
//
//   node scripts/curriculum/resolve-tools.mjs gaps
//       resume los huecos (requisitos sin concepto que los cubra) agrupados por módulo de destino
//       en scripts/curriculum/out/gaps.json

import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MOD_DIR = join(ROOT, 'src', 'content', 'modules');
const OUT = join(ROOT, 'scripts', 'curriculum', 'out');
const cmd = process.argv[2];

const files = readdirSync(MOD_DIR).filter((f) => f.endsWith('.json'));
const load = () => files.map((f) => ({ f, m: JSON.parse(readFileSync(join(MOD_DIR, f), 'utf8')) }));
const save = (f, m) => writeFileSync(join(MOD_DIR, f), JSON.stringify(m, null, 2) + '\n');

if (cmd === 'export') {
  mkdirSync(join(OUT, 'concepts'), { recursive: true });
  mkdirSync(join(OUT, 'pending'), { recursive: true });
  let total = 0;
  for (const { m } of load()) {
    const lessonTitle = new Map(m.lessons.map((l) => [l.id, l.title]));
    const lines = m.concepts.map((c) => `${c.id} | ${c.name} | ${c.nameEn} | ${c.lesson} ${lessonTitle.get(c.lesson) ?? ''} | ${c.description}`);
    writeFileSync(join(OUT, 'concepts', `${m.id}.txt`), `# ${m.id} ${m.title}\n${lines.join('\n')}\n`);
    const pending = m.lessons.flatMap((l) => (l.requiresExternal ?? []).map((r, idx) => ({ lesson: l.id, lessonTitle: l.title, idx, module: r.module, text: r.text })));
    writeFileSync(join(OUT, 'pending', `${m.id}.json`), JSON.stringify(pending, null, 1));
    total += pending.length;
  }
  console.log(`exportado: ${files.length} módulos, ${total} requisitos pendientes`);
} else if (cmd === 'apply') {
  const dir = join(OUT, 'resolutions');
  if (!existsSync(dir)) throw new Error('no hay resoluciones');
  const all = new Set(load().flatMap(({ m }) => m.concepts.map((c) => c.id)));
  let applied = 0;
  let invalid = 0;
  // todas las resoluciones (ficheros por lote o por módulo), agrupadas por lección
  const byLesson = new Map();
  for (const rf of readdirSync(dir).filter((x) => x.endsWith('.json')))
    for (const r of JSON.parse(readFileSync(join(dir, rf), 'utf8'))) {
      if (!byLesson.has(r.lesson)) byLesson.set(r.lesson, []);
      byLesson.get(r.lesson).push(r);
    }
  for (const { f, m } of load()) {
    for (const l of m.lessons) {
      const rs = byLesson.get(l.id);
      if (!rs || !l.requiresExternal) continue;
      const resolvedIdx = new Set();
      for (const r of rs) {
        const ids = (r.conceptIds ?? []).filter((id) => {
          const ok = all.has(id) && !l.concepts.includes(id);
          if (!ok) invalid++;
          return ok;
        });
        if (ids.length) {
          for (const id of ids) if (!l.requires.includes(id)) l.requires.push(id);
          resolvedIdx.add(r.idx);
          applied++;
        }
      }
      l.requiresExternal = l.requiresExternal.filter((_, i) => !resolvedIdx.has(i));
      if (!l.requiresExternal.length) delete l.requiresExternal;
    }
    save(f, m);
  }
  console.log(`aplicadas ${applied} resoluciones; ${invalid} ids inválidos descartados`);
} else if (cmd === 'gaps') {
  const gaps = {};
  for (const { m } of load())
    for (const l of m.lessons)
      for (const r of l.requiresExternal ?? []) {
        (gaps[r.module] ??= []).push({ from: l.id, fromTitle: l.title, text: r.text });
      }
  writeFileSync(join(OUT, 'gaps.json'), JSON.stringify(gaps, null, 1));
  console.log(Object.entries(gaps).map(([k, v]) => `${k}: ${v.length}`).join('\n'));
} else {
  console.log('uso: export | apply | gaps');
}
