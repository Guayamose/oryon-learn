import { getCollection, type CollectionEntry } from 'astro:content';
import { BLOCKS, type BlockId } from '@/data/blocks';
import { localizedPath, type Locale } from '@/lib/i18n';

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

export function moduleUrl(m: Pick<ModuleData, 'id' | 'slug'>, locale: Locale = 'es'): string {
  return localizedPath(`/${m.id}-${m.slug}/`, locale);
}

export function lessonUrl(m: Pick<ModuleData, 'id' | 'slug'>, l: Pick<LessonSpec, 'order' | 'slug'>, locale: Locale = 'es'): string {
  return `${moduleUrl(m, locale)}${String(l.order).padStart(2, '0')}-${l.slug}/`;
}

const cache = new Map<Locale, Promise<Curriculum>>();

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
  translatedLessons: Set<string>;
  translatedLessonSummaries: Set<string>;
  translatedLessonObjectives: Set<string>;
  translatedModules: Set<string>;
  translatedConceptDescriptions: Set<string>;
}

async function build(locale: Locale): Promise<Curriculum> {
  const [entries, written, englishLessons, englishModules] = await Promise.all([
    getCollection('modules'),
    getCollection('lessons'),
    locale === 'en' ? getCollection('lessonsEn') : [],
    locale === 'en' ? getCollection('modulesEn') : [],
  ]);
  const writtenLessons = new Set(written.map((entry) => entry.data.lesson));
  const completeLessons = new Set(written.filter((entry) => entry.data.status === 'completa').map((entry) => entry.data.lesson));
  const lessonCopy = new Map(englishLessons
    .filter(({ data }) => data.status === 'completa' && completeLessons.has(data.lesson))
    .map(({ data }) => [data.lesson, data]));
  const moduleCopy = new Map(englishModules.map(({ data }) => [data.id, data]));
  const translatedLessons = new Set(lessonCopy.keys());
  const translatedLessonSummaries = new Set([...lessonCopy.values()].filter((data) => data.summary).map((data) => data.lesson));
  const translatedLessonObjectives = new Set([...lessonCopy.values()].filter((data) => data.objectives).map((data) => data.lesson));
  const translatedModules = new Set(moduleCopy.keys());
  const translatedConceptDescriptions = new Set([...moduleCopy.values()].flatMap((data) => Object.keys(data.concepts ?? {})));
  const modules = entries
    .map(({ data: m }): ModuleData => {
      if (locale === 'es') return m;
      const copy = moduleCopy.get(m.id);
      return {
        ...m,
        title: m.titleEn,
        centralQuestion: copy?.centralQuestion ?? m.centralQuestion,
        summary: copy?.summary ?? m.summary,
        whyItMatters: copy?.whyItMatters ?? m.whyItMatters,
        diagnostic: m.diagnostic.map((item, index) => ({ ...item, skill: copy?.diagnostic?.[index] ?? item.skill })),
        capstone: m.capstone && { ...m.capstone, ...copy?.capstone },
        lessons: m.lessons.map((lesson) => ({
          ...lesson,
          title: lesson.titleEn,
          summary: lessonCopy.get(lesson.id)?.summary ?? lesson.summary,
          objectives: lessonCopy.get(lesson.id)?.objectives ?? lesson.objectives,
        })),
        concepts: m.concepts.map((concept) => ({
          ...concept,
          name: concept.nameEn,
          description: copy?.concepts?.[concept.id] ?? concept.description,
        })),
      };
    })
    .sort((a, b) => (BLOCK_ORDER.get(a.block)! - BLOCK_ORDER.get(b.block)!) || a.number - b.number);
  const byId = new Map(modules.map((m) => [m.id, m]));
  const byBlock = new Map<BlockId, ModuleData[]>();
  for (const b of BLOCKS) byBlock.set(b.id, []);
  for (const m of modules) byBlock.get(m.block)!.push(m);

  const lessonById = new Map<string, { module: ModuleData; lesson: LessonSpec; url: string }>();
  for (const m of modules) for (const l of m.lessons) lessonById.set(l.id, { module: m, lesson: l, url: lessonUrl(m, l, locale) });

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

  return {
    modules, byId, byBlock, concepts, lessonById, dependents, writtenLessons, completeLessons,
    translatedLessons, translatedLessonSummaries, translatedLessonObjectives, translatedModules, translatedConceptDescriptions,
  };
}

export function getCurriculum(locale: Locale = 'es'): Promise<Curriculum> {
  if (import.meta.env.DEV) return build(locale);
  let curriculum = cache.get(locale);
  if (!curriculum) {
    curriculum = build(locale);
    cache.set(locale, curriculum);
  }
  return curriculum;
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
