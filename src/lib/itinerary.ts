import { FINAL_STAGE, STAGES } from '@/data/itinerary';
import type { Curriculum, ModuleData } from '@/lib/curriculum';
import type { Locale } from '@/lib/i18n';

export interface ItineraryStage {
  id: string;
  index: number;
  title: string;
  tagline: string;
  /** módulos y proyectos en orden de estudio */
  items: ModuleData[];
}

export interface Itinerary {
  stages: ItineraryStage[];
  /** posición global de cada módulo o proyecto en el orden de estudio */
  position: Map<string, number>;
  /** etapa de cada módulo o proyecto */
  stageOf: Map<string, string>;
  /** prerrequisitos declarados y directos (sin los implicados por otros) que respetan el orden de estudio */
  edges: { from: string; to: string }[];
}

/**
 * Construye el itinerario: las etapas de src/data/itinerary.ts con cada proyecto insertado justo después
 * del último módulo o proyecto que declara como requisito.
 */
export function buildItinerary(cur: Curriculum, locale: Locale = 'es'): Itinerary {
  const projects = cur.modules.filter((m) => m.block === 'bp').sort((a, b) => a.number - b.number);
  const placed = new Set<string>();
  const pending = new Set(projects.map((p) => p.id));
  const ready = (p: ModuleData) => p.moduleRequires.every((r) => placed.has(r) || !cur.byId.has(r));

  const drain = (into: ModuleData[]) => {
    let changed = true;
    while (changed) {
      changed = false;
      for (const p of projects)
        if (pending.has(p.id) && ready(p)) {
          into.push(p);
          placed.add(p.id);
          pending.delete(p.id);
          changed = true;
        }
    }
  };

  const stages: ItineraryStage[] = STAGES.map((s, index) => {
    const items: ModuleData[] = [];
    for (const id of s.modules) {
      const m = cur.byId.get(id);
      if (!m) continue;
      items.push(m);
      placed.add(id);
      // en la última etapa de módulos, los proyectos que esperan al final pasan a la etapa de proyectos
      if (index < STAGES.length - 1 || id !== s.modules.at(-1)) drain(items);
    }
    return { id: s.id, index, title: locale === 'en' ? s.titleEn : s.title, tagline: locale === 'en' ? s.taglineEn : s.tagline, items };
  });
  const finalItems: ModuleData[] = [];
  drain(finalItems);
  for (const id of pending) finalItems.push(cur.byId.get(id)!);
  if (finalItems.length) stages.push({
    id: FINAL_STAGE.id,
    index: stages.length,
    title: locale === 'en' ? FINAL_STAGE.titleEn : FINAL_STAGE.title,
    tagline: locale === 'en' ? FINAL_STAGE.taglineEn : FINAL_STAGE.tagline,
    items: finalItems,
  });

  // módulos que no estén en ninguna etapa (por ejemplo, uno nuevo): al final de la última etapa de módulos
  const listed = new Set(stages.flatMap((s) => s.items.map((m) => m.id)));
  const orphans = cur.modules.filter((m) => m.block !== 'bp' && !listed.has(m.id));
  if (orphans.length) stages[STAGES.length - 1].items.push(...orphans);

  const position = new Map<string, number>();
  const stageOf = new Map<string, string>();
  for (const s of stages)
    for (const m of s.items) {
      position.set(m.id, position.size);
      stageOf.set(m.id, s.id);
    }

  // reducción transitiva de los requisitos declarados; se descartan los que van hacia atrás en el orden
  // (referencias puntuales a un módulo posterior, como la lección de ViT de visión que usa atención)
  const deps = new Map(
    cur.modules.map((m) => [m.id, m.moduleRequires.filter((r) => position.has(r) && position.get(r)! < position.get(m.id)!)]),
  );
  const ancestors = new Map<string, Set<string>>();
  const anc = (id: string): Set<string> => {
    if (ancestors.has(id)) return ancestors.get(id)!;
    const set = new Set<string>();
    ancestors.set(id, set);
    for (const d of deps.get(id) ?? []) {
      set.add(d);
      for (const a of anc(d)) set.add(a);
    }
    return set;
  };
  const edges: Itinerary['edges'] = [];
  for (const [id, list] of deps)
    for (const d of list) if (!list.some((o) => o !== d && anc(o).has(d))) edges.push({ from: d, to: id });

  return { stages, position, stageOf, edges };
}
