import { getCollection, type CollectionEntry } from 'astro:content';
import { BLOCKS, type BlockId } from '@/data/blocks';

export type ModuleData = CollectionEntry<'modules'>['data'];
export type LessonSpec = ModuleData['lessons'][number];
export type ConceptData = ModuleData['concepts'][number];

export interface ConceptRef extends ConceptData {
  module: ModuleData;
  lessonSpec: LessonSpec;
  url: string;
}

const BLOCK_ORDER = new Map(BLOCKS.map((b, i) => [b.id, i]));

export function moduleCode(m: Pick<ModuleData, 'id'>): string {
  return m.id.startsWith('p') ? `P${m.id.slice(1)}` : m.id.slice(1);
}

export function moduleUrl(m: Pick<ModuleData, 'id' | 'slug'>): string {
  return `/${m.id}-${m.slug}/`;
}

export function lessonUrl(m: Pick<ModuleData, 'id' | 'slug'>, l: Pick<LessonSpec, 'order' | 'slug'>): string {
  return `${moduleUrl(m)}${String(l.order).padStart(2, '0')}-${l.slug}/`;
}

let cache: Promise<Curriculum> | undefined;

export interface Curriculum {
  modules: ModuleData[];
  byId: Map<string, ModuleData>;
  byBlock: Map<BlockId, ModuleData[]>;
  concepts: Map<string, ConceptRef>;
  lessonById: Map<string, { module: ModuleData; lesson: LessonSpec; url: string }>;
  /** lecciones que requieren cada concepto (para "dónde se usa") */
  dependents: Map<string, string[]>;
  writtenLessons: Set<string>;
  /** lecciones terminadas y revisadas (estado «completa»): las que están disponibles para estudiar */
  completeLessons: Set<string>;
}

async function build(): Promise<Curriculum> {
  const entries = await getCollection('modules');
  const modules = entries
    .map((e) => e.data)
    .sort((a, b) => (BLOCK_ORDER.get(a.block)! - BLOCK_ORDER.get(b.block)!) || a.number - b.number);
  const byId = new Map(modules.map((m) => [m.id, m]));
  const byBlock = new Map<BlockId, ModuleData[]>();
  for (const b of BLOCKS) byBlock.set(b.id, []);
  for (const m of modules) byBlock.get(m.block)!.push(m);

  const lessonById = new Map<string, { module: ModuleData; lesson: LessonSpec; url: string }>();
  for (const m of modules) for (const l of m.lessons) lessonById.set(l.id, { module: m, lesson: l, url: lessonUrl(m, l) });

  const concepts = new Map<string, ConceptRef>();
  for (const m of modules)
    for (const c of m.concepts) {
      const entry = lessonById.get(c.lesson);
      if (!entry) continue;
      concepts.set(c.id, { ...c, module: m, lessonSpec: entry.lesson, url: entry.url });
    }

  const dependents = new Map<string, string[]>();
  for (const m of modules)
    for (const l of m.lessons)
      for (const r of l.requires) {
        if (!dependents.has(r)) dependents.set(r, []);
        dependents.get(r)!.push(l.id);
      }

  const written = await getCollection('lessons');
  const writtenLessons = new Set(written.map((w) => w.data.lesson));
  const completeLessons = new Set(written.filter((w) => w.data.status === 'completa').map((w) => w.data.lesson));

  return { modules, byId, byBlock, concepts, lessonById, dependents, writtenLessons, completeLessons };
}

export function getCurriculum(): Promise<Curriculum> {
  cache ??= build();
  return cache;
}

/** Lecciones disponibles de un módulo y su estado global: disponible, en preparación o próximamente. */
export function availability(cur: Curriculum, m: ModuleData) {
  const ready = m.lessons.filter((l) => cur.completeLessons.has(l.id)).length;
  const state = ready === m.lessons.length ? 'disponible' : ready > 0 ? 'parcial' : 'pendiente';
  return { ready, total: m.lessons.length, state } as const;
}

export function totalMinutes(m: ModuleData): number {
  return m.lessons.reduce((n, l) => n + l.estimatedMinutes, 0);
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const r = minutes % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Módulos de los que depende una lección, agrupando sus conceptos requeridos. */
export function prerequisitesByModule(cur: Curriculum, lesson: LessonSpec) {
  const groups = new Map<string, ConceptRef[]>();
  for (const id of lesson.requires) {
    const c = cur.concepts.get(id);
    if (!c) continue;
    if (!groups.has(c.module.id)) groups.set(c.module.id, []);
    groups.get(c.module.id)!.push(c);
  }
  return [...groups.entries()].map(([moduleId, list]) => ({ module: cur.byId.get(moduleId)!, concepts: list }));
}
