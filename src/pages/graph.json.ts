import type { APIRoute } from 'astro';
import { BLOCKS } from '@/data/blocks';
import { getCurriculum, moduleCode, moduleUrl, totalMinutes } from '@/lib/curriculum';
import { buildItinerary } from '@/lib/itinerary';
import { SHORT_TITLES } from '@/data/itinerary';
import type { GraphData } from '@/lib/graph-types';

/** Datos del grafo de conocimiento: módulos, lecciones, conceptos y dependencias entre lecciones. */
export const GET: APIRoute = async () => {
  const cur = await getCurriculum();
  const it = buildItinerary(cur);
  const lessons: GraphData['lessons'] = [];
  const moduleDeps = new Map<string, Map<string, number>>();
  for (const m of cur.modules) {
    moduleDeps.set(m.id, new Map());
    for (const l of m.lessons) {
      const deps = new Set<string>();
      for (const r of l.requires) {
        const c = cur.concepts.get(r);
        if (c && c.lesson !== l.id) deps.add(c.lesson);
      }
      for (const d of deps) {
        const dm = cur.lessonById.get(d)!.module.id;
        if (dm !== m.id) moduleDeps.get(m.id)!.set(dm, (moduleDeps.get(m.id)!.get(dm) ?? 0) + 1);
      }
      lessons.push({
        id: l.id,
        module: m.id,
        order: l.order,
        title: l.title,
        url: cur.lessonById.get(l.id)!.url,
        minutes: l.estimatedMinutes,
        level: l.level,
        deps: [...deps],
        concepts: l.concepts,
        written: cur.writtenLessons.has(l.id),
        ready: cur.completeLessons.has(l.id),
      });
    }
  }
  const data: GraphData = {
    blocks: BLOCKS.map((b) => ({ id: b.id, numeral: b.numeral, title: b.title })),
    stages: it.stages.map((s) => ({ id: s.id, title: s.title, items: s.items.map((m) => m.id) })),
    edges: it.edges,
    modules: cur.modules.map((m) => ({
      id: m.id,
      code: moduleCode(m),
      title: m.title,
      short: SHORT_TITLES[m.id] ?? m.title,
      block: m.block,
      question: m.centralQuestion,
      summary: m.summary,
      why: m.whyItMatters,
      capstone: m.capstone ? { title: m.capstone.title, description: m.capstone.description } : null,
      minutes: totalMinutes(m),
      url: moduleUrl(m),
      lessons: m.lessons.map((l) => l.id),
      deps: Object.fromEntries(moduleDeps.get(m.id)!),
      declared: m.moduleRequires,
    })),
    lessons,
    concepts: [...cur.concepts.values()].map((c) => ({ id: c.id, name: c.name, nameEn: c.nameEn, lesson: c.lesson })),
  };
  return new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
};
