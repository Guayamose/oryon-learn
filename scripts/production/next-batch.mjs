#!/usr/bin/env node
// Cola de producción de lecciones.
//
//   node scripts/production/next-batch.mjs            imprime los args del siguiente lote ({ lessons: [...] })
//   node scripts/production/next-batch.mjs --size 4   tamaño del lote (por defecto 6)
//   node scripts/production/next-batch.mjs --status   resumen del estado de producción por módulo
//   node scripts/production/next-batch.mjs --agent codex [--size 1] [--dry-run]   siguiente lección para Codex (o codex2, codex3...)
//   node scripts/production/next-batch.mjs --skip 6   salta las 6 primeras (segundo lote de Claude en paralelo)
//   node scripts/production/next-batch.mjs --ids p14-l03,p14-l04 [--author-notes "..."]   args de revisión de esas lecciones
//
// El orden de producción es el de estudio: m02 (piloto), m00, m01, m03 ... m31 y después los proyectos.
// Una lección está pendiente si no tiene MDX o su status no es "completa". Las lecciones con MDX en
// "borrador" o "revision" van primero (son lotes interrumpidos que hay que terminar).
//
// Reparto con Codex (scripts/production/claims.json, campo codex): Claude avanza desde el principio del orden y nunca toca los
// módulos reservados para Codex; Codex trabaja solo en los suyos y, cuando los termina, reserva el último módulo del
// orden que nadie ha empezado (empieza por los proyectos y avanza hacia atrás). Con --dry-run no escribe la reserva.

import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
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

const CLAIMS = join(ROOT, 'scripts', 'production', 'claims.json');
const claims = existsSync(CLAIMS) ? JSON.parse(readFileSync(CLAIMS, 'utf8')) : { codex: [] };
// lecciones de Codex en revisión cruzada de Claude: Codex no las recibe aunque su status vuelva a "revision"
claims.review ??= [];
const agentName = args.includes('--agent') ? args[args.indexOf('--agent') + 1] : 'claude';
// cada sesión de Codex (codex, codex2, codex3...) tiene su propia lista de módulos en claims.json
const agentKeys = () => Object.keys(claims).filter((k) => k !== 'review' && Array.isArray(claims[k]));
const claimedBy = (mod) => agentKeys().find((k) => claims[k].includes(mod));
if (agentName !== 'claude') claims[agentName] ??= [];

const rows = [];
for (const id of ORDER) {
  const entry = mods.get(id);
  if (!entry) continue;
  const { file, m } = entry;
  for (const l of m.lessons) {
    const nn = String(l.order).padStart(2, '0');
    rows.push({
      id: l.id,
      module: m.id,
      file,
      moduleSlugPath: `${m.id}-${m.slug}`,
      title: l.title,
      order: l.order,
      slug: l.slug,
      mdx: `src/content/lessons/${m.id}/l${nn}-${l.slug}.mdx`,
      widgets: `src/widgets/${m.id}/l${nn}/`,
      url: `/${m.id}-${m.slug}/${nn}-${l.slug}/`,
      // decisión del usuario (2026-10-28, para subir el ritmo): Sonnet escribe las lecciones de repaso y núcleo, Opus las
      // avanzadas y revisa todas (la prueba A/B mostró la misma calidad final). Con --opus, todos los autores con Opus.
      ...(!args.includes('--opus') && (l.level === 'repaso' || l.level === 'core') ? { authorModel: 'sonnet' } : {}),
      status: lessonStatus(m, l),
    });
  }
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
  for (const k of agentKeys()) if (claims[k].length) console.log(`Reservados para ${k}: ${claims[k].join(', ')}`);
  if (claims.review.length) console.log(`En revisión cruzada: ${claims.review.join(', ')}`);
  process.exit(0);
}

// --ids a,b,c: los args de esas lecciones concretas (por ejemplo, para la revisión cruzada de las de Codex),
// con skipAuthor y, si se da --author-notes "...", esas notas para el revisor
if (args.includes('--ids')) {
  const ids = args[args.indexOf('--ids') + 1].split(',');
  const notes = args.includes('--author-notes') ? args[args.indexOf('--author-notes') + 1] : undefined;
  const picked = ids.map((id) => rows.find((r) => r.id === id) ?? (console.error(`no existe la lección ${id}`), process.exit(1)));
  const out = picked.map(({ status, mdx, widgets, url, ...r }) => ({ ...r, skipAuthor: true, ...(notes ? { authorNotes: notes } : {}) }));
  console.log(JSON.stringify({ lessons: out }));
  process.exit(0);
}

const unfinishedOf = (rs) => rs.filter((r) => r.status === 'revision' || r.status === 'borrador');
const pendingOf = (rs) => rs.filter((r) => r.status === 'pendiente');
let pool;
if (agentName !== 'claude') {
  pool = rows.filter((r) => claims[agentName].includes(r.module) && !claims.review.includes(r.id));
  if (!unfinishedOf(pool).length && !pendingOf(pool).length) {
    // reserva el último módulo del orden que nadie ha empezado ni reservado
    const started = new Set(rows.filter((r) => r.status !== 'pendiente').map((r) => r.module));
    const free = [...ORDER].reverse().find((id) => mods.has(id) && !started.has(id) && !claimedBy(id));
    if (free) {
      if (!args.includes('--dry-run')) {
        claims[agentName].push(free);
        writeFileSync(CLAIMS, `${JSON.stringify(claims, null, 2)}\n`);
      }
      pool = rows.filter((r) => r.module === free);
    }
  }
} else pool = rows.filter((r) => !claimedBy(r.module));
// --skip N: salta las N primeras (para lanzar un segundo lote de Claude en paralelo con el que ya está en marcha)
const skip = args.includes('--skip') ? Number(args[args.indexOf('--skip') + 1]) : 0;
const batch = [...unfinishedOf(pool), ...pendingOf(pool)].slice(skip, skip + size).map(({ status, ...r }) => r);
console.log(JSON.stringify({ lessons: batch }));
