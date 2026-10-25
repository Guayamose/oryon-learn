#!/usr/bin/env node
// Rompe los ciclos del grafo de prerrequisitos entre lecciones.
//
// Una arista B -> A existe si la lección A requiere un concepto que se enseña en B. Los ciclos aparecen
// cuando una lección pide algo que se enseña "más adelante" en el recorrido natural del temario.
// En cada ciclo se elimina la arista que más apunta hacia delante (mayor distancia en el orden natural:
// bloque, módulo, lección), y los conceptos afectados pasan de requires a connections de la lección
// (siguen enlazados, pero ya no bloquean). Repite hasta que el grafo es acíclico.
//
// Uso: node scripts/curriculum/break-cycles.mjs [--dry]

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MOD_DIR = join(ROOT, 'src', 'content', 'modules');
const dry = process.argv.includes('--dry');
const BLOCK_ORDER = ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'bp'];

const files = readdirSync(MOD_DIR).filter((f) => f.endsWith('.json'));
const mods = files.map((f) => ({ f, m: JSON.parse(readFileSync(join(MOD_DIR, f), 'utf8')) }));
const lessonOf = new Map(); // id -> { m, l }
const home = new Map(); // concepto -> lección
const conceptName = new Map();
for (const { m } of mods) {
  for (const l of m.lessons) lessonOf.set(l.id, { m, l });
  for (const c of m.concepts) {
    home.set(c.id, c.lesson);
    conceptName.set(c.id, c.name);
  }
}
const rank = (lessonId) => {
  const { m, l } = lessonOf.get(lessonId);
  return BLOCK_ORDER.indexOf(m.block) * 1e6 + m.number * 1e3 + l.order;
};

function buildEdges() {
  const out = new Map(); // B -> Set(A)
  for (const [id, { l }] of lessonOf) {
    for (const r of l.requires) {
      const b = home.get(r);
      if (!b || b === id) continue;
      if (!out.has(b)) out.set(b, new Set());
      out.get(b).add(id);
    }
  }
  return out;
}

function findCycle(out) {
  const state = new Map();
  const stack = [];
  let found = null;
  const visit = (n) => {
    state.set(n, 1);
    stack.push(n);
    for (const nx of out.get(n) ?? []) {
      if (found) return;
      if (state.get(nx) === 1) {
        found = [...stack.slice(stack.indexOf(nx)), nx];
        return;
      }
      if (!state.get(nx)) visit(nx);
    }
    stack.pop();
    state.set(n, 2);
  };
  for (const n of lessonOf.keys()) {
    if (found) break;
    if (!state.get(n)) visit(n);
  }
  return found;
}

const removed = [];
for (let iter = 0; iter < 5000; iter++) {
  const cycle = findCycle(buildEdges());
  if (!cycle) break;
  // arista B -> A del ciclo que más apunta hacia delante: A pide algo de B con rank(B) - rank(A) máximo
  let best = null;
  for (let i = 0; i < cycle.length - 1; i++) {
    const b = cycle[i];
    const a = cycle[i + 1];
    const fwd = rank(b) - rank(a);
    if (!best || fwd > best.fwd) best = { a, b, fwd };
  }
  const { l, m } = lessonOf.get(best.a);
  const dropped = l.requires.filter((r) => home.get(r) === best.b);
  l.requires = l.requires.filter((r) => home.get(r) !== best.b);
  const target = lessonOf.get(best.b);
  for (const c of dropped) {
    const text = `Se apoya en ${conceptName.get(c)}, que se estudia en profundidad en «${target.l.title}».`;
    if (!l.connections.some((x) => x.text === text)) l.connections.push({ target: target.m.id, text });
  }
  removed.push(`${best.a} (${m.id}) ya no requiere ${dropped.join(', ')} de ${best.b} (adelanto de ${best.fwd})`);
}

if (findCycle(buildEdges())) {
  console.error('No se pudieron romper todos los ciclos');
  process.exit(1);
}
console.log(removed.join('\n'));
console.log(`\n${removed.length} aristas convertidas en conexiones; el grafo es acíclico.`);
if (!dry) for (const { f, m } of mods) writeFileSync(join(MOD_DIR, f), JSON.stringify(m, null, 2) + '\n');
