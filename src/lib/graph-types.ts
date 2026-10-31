export interface GraphData {
  blocks: { id: string; numeral: string; title: string }[];
  /** etapas del itinerario, con sus módulos y proyectos en orden de estudio */
  stages: { id: string; title: string; items: string[] }[];
  /** prerrequisitos directos entre módulos (declarados, sin los implicados por otros) */
  edges: { from: string; to: string }[];
  modules: {
    id: string;
    code: string;
    title: string;
    /** nombre corto para el mapa */
    short: string;
    block: string;
    question: string;
    /** de qué va el módulo */
    summary: string;
    /** por qué importa */
    why: string;
    /** proyecto final del módulo, o entregable del proyecto */
    capstone: { title: string; description: string } | null;
    minutes: number;
    url: string;
    lessons: string[];
    /** dependencias reales (por conceptos): módulo -> nº de requisitos */
    deps: Record<string, number>;
    /** dependencias declaradas en el diseño del módulo */
    declared: string[];
  }[];
  lessons: {
    id: string;
    module: string;
    order: number;
    title: string;
    url: string;
    minutes: number;
    level: string;
    /** lecciones de las que depende directamente */
    deps: string[];
    concepts: string[];
    written: boolean;
    /** lección terminada y revisada: disponible para estudiar */
    ready: boolean;
  }[];
  concepts: { id: string; name: string; nameEn: string; lesson: string }[];
}

/** Cierre transitivo de prerrequisitos de un conjunto de lecciones (incluidas ellas). */
export function prerequisiteClosure(data: GraphData, targets: string[]): Set<string> {
  const byId = new Map(data.lessons.map((l) => [l.id, l]));
  const seen = new Set<string>();
  const stack = [...targets];
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const d of byId.get(id)?.deps ?? []) stack.push(d);
  }
  return seen;
}

/** Orden topológico estable (por módulo y orden dentro del módulo como desempate). */
export function studyOrder(data: GraphData, ids: Set<string>): string[] {
  const byId = new Map(data.lessons.map((l) => [l.id, l]));
  const modIndex = new Map(data.modules.map((m, i) => [m.id, i]));
  const indeg = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const id of ids) {
    indeg.set(id, 0);
    out.set(id, []);
  }
  for (const id of ids)
    for (const d of byId.get(id)!.deps)
      if (ids.has(d)) {
        indeg.set(id, indeg.get(id)! + 1);
        out.get(d)!.push(id);
      }
  const key = (id: string) => {
    const l = byId.get(id)!;
    return modIndex.get(l.module)! * 1000 + l.order;
  };
  const ready = [...ids].filter((id) => indeg.get(id) === 0).sort((a, b) => key(a) - key(b));
  const order: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    order.push(id);
    for (const n of out.get(id)!) {
      indeg.set(n, indeg.get(n)! - 1);
      if (indeg.get(n) === 0) {
        ready.push(n);
        ready.sort((a, b) => key(a) - key(b));
      }
    }
  }
  // si hubiera un ciclo, se añaden los restantes en orden natural
  for (const id of [...ids].sort((a, b) => key(a) - key(b))) if (!order.includes(id)) order.push(id);
  return order;
}
