#!/usr/bin/env node
// Ejecuta el comprobador sobre todas las lecciones escritas (o las de un módulo) y resume el resultado.
//
// Uso: node scripts/qa/check-all.mjs [m02] [--shots] [--local]
//   por defecto sin capturas (más rápido); --shots añade las capturas (requiere el servidor de desarrollo)

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const only = args.find((a) => /^(m|p)\d{2}$/.test(a));
const lessonsDir = join(ROOT, 'src', 'content', 'lessons');
const ids = [];
if (existsSync(lessonsDir))
  for (const mod of readdirSync(lessonsDir)) {
    if (only && mod !== only) continue;
    for (const f of readdirSync(join(lessonsDir, mod)).filter((x) => x.endsWith('.mdx'))) {
      const m = /lesson:\s*((?:m|p)\d{2}-l\d{2})/.exec(readFileSync(join(lessonsDir, mod, f), 'utf8'));
      if (m) ids.push(m[1]);
    }
  }
ids.sort();
const extra = [args.includes('--shots') ? null : '--no-shots', args.includes('--local') ? '--local' : null].filter(Boolean);
let failed = 0;
for (const id of ids) {
  const r = spawnSync(process.execPath, ['scripts/qa/check-lesson.mjs', id, ...extra], { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const last = (r.stdout.trim().split('\n').pop() ?? '').trim();
  if (r.status !== 0) {
    failed++;
    console.log(`FALLA  ${last}`);
    for (const l of r.stdout.split('\n').filter((x) => x.startsWith('ERROR')).slice(0, 8)) console.log(`       ${l}`);
  } else console.log(`OK     ${last}`);
}
console.log(`\n${ids.length} lecciones comprobadas, ${failed} con errores.`);
process.exit(failed ? 1 : 0);
