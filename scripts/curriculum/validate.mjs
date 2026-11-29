#!/usr/bin/env node
// Valida los ficheros de módulo de src/content/modules contra docs/CURRICULUM_GUIDE.md.
//
// Uso:
//   node scripts/curriculum/validate.mjs                     valida todo (fase final)
//   node scripts/curriculum/validate.mjs --stage design      admite requiresExternal pendientes (requires solo del propio módulo)
//   node scripts/curriculum/validate.mjs --stage resolve     admite requires de otros módulos y requiresExternal pendientes
//   node scripts/curriculum/validate.mjs --module m02        solo ese módulo (requires externos no se comprueban)
//   node scripts/curriculum/validate.mjs --index             además escribe scripts/curriculum/out/concept-index.{json,txt}
//   node scripts/curriculum/validate.mjs --json              informe en JSON por stdout

import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MODULES_DIR = join(ROOT, 'src', 'content', 'modules');
const OUT_DIR = join(ROOT, 'scripts', 'curriculum', 'out');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(name);
const onlyModule = opt('--module');
const stage = opt('--stage') ?? 'final';
const writeIndex = flag('--index');
const asJson = flag('--json');

const LEVELS = ['repaso', 'core', 'avanzado', 'investigacion'];
const INTERACTIVE_KINDS = ['2d', '3d', 'animation', 'simulation', 'playground'];
const RUNTIMES = ['pyodide', 'local'];
const SOURCE_KINDS = ['book', 'paper', 'course', 'notes', 'video', 'docs'];
const EXERCISE_TYPES = ['quiz', 'numeric', 'code', 'proof'];
const BLOCKS = ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'bp'];
const MODULE_ID = /^(m\d{2}|p\d{2})$/;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// El guion largo como separador de frases no se usa; el semilargo de rangos numéricos y nombres compuestos sí.
const FORBIDDEN_DASHES = /\u2014/;

const errors = [];
const warnings = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isArr = (v) => Array.isArray(v);

function walkStrings(value, path, visit) {
  if (typeof value === 'string') visit(value, path);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, `${path}[${i}]`, visit));
  else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) walkStrings(v, path ? `${path}.${k}` : k, visit);
}

function loadModules() {
  const files = readdirSync(MODULES_DIR).filter((f) => f.endsWith('.json'));
  const mods = [];
  for (const file of files) {
    let data;
    try {
      data = JSON.parse(readFileSync(join(MODULES_DIR, file), 'utf8'));
    } catch (e) {
      err(file, `JSON inválido: ${e.message}`);
      continue;
    }
    mods.push({ file, data });
  }
  return mods;
}

function checkSources(where, sources) {
  if (!isArr(sources)) return err(where, 'sources debe ser un array');
  sources.forEach((s, i) => {
    const w = `${where}.sources[${i}]`;
    if (!isStr(s.title)) err(w, 'falta title');
    if (!isStr(s.authors)) warn(w, 'falta authors');
    if (!SOURCE_KINDS.includes(s.kind)) err(w, `kind inválido "${s.kind}"`);
    if (s.url !== undefined && !/^https?:\/\//.test(s.url)) err(w, `url inválida "${s.url}"`);
  });
}

function validateModule({ file, data: m }) {
  const where = m.id ?? file;
  if (!MODULE_ID.test(m.id ?? '')) err(file, `id de módulo inválido "${m.id}"`);
  if (!KEBAB.test(m.slug ?? '')) err(where, `slug inválido "${m.slug}"`);
  if (basename(file) !== `${m.id}-${m.slug}.json`) err(where, `el fichero debería llamarse ${m.id}-${m.slug}.json`);
  if (typeof m.number !== 'number') err(where, 'number debe ser numérico');
  if (!BLOCKS.includes(m.block)) err(where, `block inválido "${m.block}"`);
  for (const f of ['title', 'titleEn', 'centralQuestion', 'summary', 'whyItMatters'])
    if (!isStr(m[f])) err(where, `falta ${f}`);
  if (!isArr(m.moduleRequires)) err(where, 'moduleRequires debe ser un array');
  else m.moduleRequires.forEach((r) => MODULE_ID.test(r) || err(where, `moduleRequires contiene "${r}"`));
  if (typeof m.estimatedHours !== 'number') err(where, 'estimatedHours debe ser numérico');
  if (!isArr(m.diagnostic) || m.diagnostic.length < 3) warn(where, 'diagnostic debería tener al menos 3 entradas');
  checkSources(where, m.sources ?? []);

  walkStrings(m, '', (s, path) => {
    if (FORBIDDEN_DASHES.test(s)) err(where, `guion largo en ${path}: "${s.slice(0, 60)}"`);
  });

  const lessons = isArr(m.lessons) ? m.lessons : (err(where, 'lessons debe ser un array'), []);
  const concepts = isArr(m.concepts) ? m.concepts : (err(where, 'concepts debe ser un array'), []);
  if (lessons.length < 4) warn(where, `solo ${lessons.length} lecciones`);

  const lessonById = new Map();
  const lessonSlugs = new Set();
  lessons.forEach((l, i) => {
    const w = `${where}/${l.id ?? `lessons[${i}]`}`;
    const expectedId = `${m.id}-l${String(i + 1).padStart(2, '0')}`;
    if (l.id !== expectedId) err(w, `id esperado ${expectedId}`);
    if (l.order !== i + 1) err(w, `order esperado ${i + 1}`);
    if (!KEBAB.test(l.slug ?? '')) err(w, `slug inválido "${l.slug}"`);
    if (lessonSlugs.has(l.slug)) err(w, `slug duplicado "${l.slug}"`);
    lessonSlugs.add(l.slug);
    for (const f of ['title', 'titleEn', 'summary']) if (!isStr(l[f])) err(w, `falta ${f}`);
    if (!LEVELS.includes(l.level)) err(w, `level inválido "${l.level}"`);
    if (typeof l.estimatedMinutes !== 'number') err(w, 'estimatedMinutes debe ser numérico');
    else if (l.estimatedMinutes < 30 || l.estimatedMinutes > 150) err(w, `estimatedMinutes fuera de rango: ${l.estimatedMinutes}`);
    else if (l.estimatedMinutes < 45 || l.estimatedMinutes > 120) warn(w, `estimatedMinutes ${l.estimatedMinutes} fuera de 45 a 120`);
    if (!isArr(l.objectives) || l.objectives.length < 3) warn(w, 'menos de 3 objetivos');
    if (!isArr(l.concepts) || l.concepts.length === 0) err(w, 'concepts vacío');
    if (!isArr(l.requires)) err(w, 'requires debe ser un array');
    if (l.requiresExternal !== undefined && !isArr(l.requiresExternal)) err(w, 'requiresExternal debe ser un array');
    (l.requiresExternal ?? []).forEach((r, j) => {
      if (!MODULE_ID.test(r.module ?? '') || !isStr(r.text)) err(w, `requiresExternal[${j}] mal formado`);
    });
    if (!isArr(l.outline) || l.outline.length < 4) warn(w, 'outline con menos de 4 secciones');
    if (!isArr(l.interactives)) err(w, 'interactives debe ser un array');
    else {
      if (m.block !== 'bp' && l.interactives.length < 2) warn(w, `solo ${l.interactives.length} interactivos`);
      const ids = new Set();
      l.interactives.forEach((it, j) => {
        if (!KEBAB.test(it.id ?? '')) err(w, `interactives[${j}].id inválido "${it.id}"`);
        if (ids.has(it.id)) err(w, `interactivo duplicado "${it.id}"`);
        ids.add(it.id);
        if (!INTERACTIVE_KINDS.includes(it.kind)) err(w, `interactives[${j}].kind inválido "${it.kind}"`);
        if (!isStr(it.title) || !isStr(it.description)) err(w, `interactives[${j}] sin title/description`);
      });
    }
    if (!isArr(l.codeLabs)) err(w, 'codeLabs debe ser un array');
    else l.codeLabs.forEach((c, j) => {
      if (!RUNTIMES.includes(c.runtime)) err(w, `codeLabs[${j}].runtime inválido "${c.runtime}"`);
      if (!isStr(c.title) || !isStr(c.description)) err(w, `codeLabs[${j}] sin title/description`);
    });
    if (!isArr(l.exercises)) err(w, 'exercises debe ser un array');
    else {
      if (l.exercises.length < 4) warn(w, `solo ${l.exercises.length} ejercicios`);
      l.exercises.forEach((e, j) => {
        if (!EXERCISE_TYPES.includes(e.type)) err(w, `exercises[${j}].type inválido "${e.type}"`);
        if (!isStr(e.description)) err(w, `exercises[${j}] sin description`);
      });
    }
    if (!isArr(l.pitfalls)) err(w, 'pitfalls debe ser un array');
    if (!isArr(l.connections)) err(w, 'connections debe ser un array');
    checkSources(w, l.sources ?? []);
    if (!isArr(l.sources) || l.sources.length === 0) warn(w, 'sin fuentes');
    lessonById.set(l.id, l);
  });

  const conceptIds = new Set();
  concepts.forEach((c, i) => {
    const w = `${where}/concepts[${i}]`;
    if (!new RegExp(`^${m.id}\\.[a-z0-9]+(-[a-z0-9]+)*$`).test(c.id ?? '')) err(w, `id de concepto inválido "${c.id}"`);
    if (conceptIds.has(c.id)) err(w, `concepto duplicado "${c.id}"`);
    conceptIds.add(c.id);
    for (const f of ['name', 'nameEn', 'description']) if (!isStr(c[f])) err(w, `${c.id}: falta ${f}`);
    const l = lessonById.get(c.lesson);
    if (!l) err(w, `${c.id}: lesson "${c.lesson}" no existe`);
    else if (!(l.concepts ?? []).includes(c.id)) err(w, `${c.id}: no aparece en concepts de ${c.lesson}`);
  });
  for (const l of lessons)
    for (const c of l.concepts ?? []) if (!conceptIds.has(c)) err(`${where}/${l.id}`, `concepto "${c}" no declarado en concepts del módulo`);

  return { lessonById, conceptIds };
}

function checkRequires(mods, conceptHome) {
  for (const { data: m } of mods) {
    for (const l of m.lessons ?? []) {
      const w = `${m.id}/${l.id}`;
      const own = new Set(l.concepts ?? []);
      for (const r of l.requires ?? []) {
        if (own.has(r)) err(w, `requiere un concepto que enseña ella misma: ${r}`);
        const home = conceptHome.get(r);
        const sameModule = r.startsWith(`${m.id}.`);
        if (!home) {
          if (sameModule || !onlyModule || stage === 'resolve') err(w, `requires apunta a un concepto inexistente: ${r}`);
          continue;
        }
        if (stage === 'design' && !sameModule) err(w, `en fase design, requires solo admite conceptos del propio módulo (${r}); usa requiresExternal`);
        if (sameModule && home.order >= l.order) err(w, `requiere ${r}, que se enseña en ${home.lesson} (no anterior)`);
      }
      // en design y resolve se admiten requiresExternal pendientes; en final no
      if (stage === 'final' && (l.requiresExternal ?? []).length > 0)
        err(w, `quedan ${l.requiresExternal.length} requiresExternal sin resolver`);
    }
  }
}

function checkCycles(mods, conceptHome) {
  // Grafo de lecciones: B -> A si A requiere un concepto enseñado en B.
  const edges = new Map();
  for (const { data: m } of mods)
    for (const l of m.lessons ?? []) {
      edges.set(l.id, edges.get(l.id) ?? new Set());
      for (const r of l.requires ?? []) {
        const home = conceptHome.get(r);
        if (!home || home.lesson === l.id) continue;
        edges.set(home.lesson, edges.get(home.lesson) ?? new Set());
        edges.get(home.lesson).add(l.id);
      }
    }
  const state = new Map();
  const stack = [];
  const visit = (n) => {
    state.set(n, 1);
    stack.push(n);
    for (const nxt of edges.get(n) ?? []) {
      if (state.get(nxt) === 1) {
        err('grafo', `ciclo de prerrequisitos: ${[...stack.slice(stack.indexOf(nxt)), nxt].join(' -> ')}`);
      } else if (!state.get(nxt)) visit(nxt);
    }
    stack.pop();
    state.set(n, 2);
  };
  for (const n of edges.keys()) if (!state.get(n)) visit(n);
}

const all = loadModules();
const target = onlyModule ? all.filter((x) => x.data.id === onlyModule) : all;
if (onlyModule && target.length === 0) err(onlyModule, 'no existe el fichero del módulo');

const conceptHome = new Map();
const lessonIds = new Set();
for (const mod of all) {
  const { data: m } = mod;
  for (const l of m.lessons ?? []) {
    if (lessonIds.has(l.id)) err(m.id, `id de lección duplicado globalmente: ${l.id}`);
    lessonIds.add(l.id);
  }
  for (const c of m.concepts ?? []) {
    if (conceptHome.has(c.id)) err(m.id, `id de concepto duplicado globalmente: ${c.id}`);
    const lesson = (m.lessons ?? []).find((l) => l.id === c.lesson);
    conceptHome.set(c.id, { module: m.id, lesson: c.lesson, order: lesson?.order ?? 0, name: c.name, nameEn: c.nameEn, lessonTitle: lesson?.title ?? '' });
  }
}

for (const mod of target) validateModule(mod);
checkRequires(target, conceptHome);
if (!onlyModule) checkCycles(all, conceptHome);

if (writeIndex) {
  mkdirSync(OUT_DIR, { recursive: true });
  const rows = [...conceptHome.entries()].map(([id, h]) => ({ id, ...h }));
  writeFileSync(join(OUT_DIR, 'concept-index.json'), JSON.stringify(rows, null, 2));
  const lines = rows.map((r) => `${r.id} | ${r.name} | ${r.nameEn} | ${r.lesson} ${r.lessonTitle}`);
  writeFileSync(join(OUT_DIR, 'concept-index.txt'), lines.join('\n') + '\n');
}

const totalLessons = target.reduce((n, x) => n + (x.data.lessons?.length ?? 0), 0);
const totalConcepts = target.reduce((n, x) => n + (x.data.concepts?.length ?? 0), 0);
const totalExternal = target.reduce(
  (n, x) => n + (x.data.lessons ?? []).reduce((k, l) => k + (l.requiresExternal?.length ?? 0), 0),
  0,
);

if (asJson) {
  console.log(JSON.stringify({ modules: target.length, lessons: totalLessons, concepts: totalConcepts, pendingExternal: totalExternal, errors, warnings }, null, 2));
} else {
  for (const w of warnings) console.log(`AVISO  ${w}`);
  for (const e of errors) console.log(`ERROR  ${e}`);
  console.log(
    `\n${target.length} módulos, ${totalLessons} lecciones, ${totalConcepts} conceptos, ${totalExternal} requisitos externos pendientes. ${errors.length} errores, ${warnings.length} avisos.`,
  );
}
process.exit(errors.length ? 1 : 0);
