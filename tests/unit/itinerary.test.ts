import { describe, expect, it } from 'vitest';
import { buildItinerary } from '@/lib/itinerary';
import { STAGES } from '@/data/itinerary';
import type { Curriculum, ModuleData } from '@/lib/curriculum';

// el temario real, tal cual lo lee la web
const files = import.meta.glob<ModuleData>('/src/content/modules/*.json', { eager: true, import: 'default' });
const modules = Object.values(files);
const cur = { modules, byId: new Map(modules.map((m) => [m.id, m])) } as unknown as Curriculum;
const it_ = buildItinerary(cur);
const order = it_.stages.flatMap((s) => s.items.map((m) => m.id));
const pos = new Map(order.map((id, i) => [id, i]));

describe('itinerario', () => {
  it('incluye cada módulo y proyecto exactamente una vez', () => {
    expect(order.length).toBe(modules.length);
    expect(new Set(order).size).toBe(modules.length);
  });

  it('tiene las etapas definidas más la etapa final de proyectos', () => {
    expect(it_.stages.length).toBe(STAGES.length + 1);
    expect(it_.stages.at(-1)!.items.every((m) => m.block === 'bp')).toBe(true);
  });

  it('pone cada proyecto justo después de lo último que necesita', () => {
    for (const p of modules.filter((m) => m.block === 'bp')) {
      const reqs = p.moduleRequires.filter((r) => pos.has(r));
      for (const r of reqs) expect(pos.get(r)!, `${p.id} necesita ${r}`).toBeLessThan(pos.get(p.id)!);
    }
  });

  it('respeta los prerrequisitos declarados salvo la referencia puntual de visión a transformers', () => {
    const backwards = modules.flatMap((m) =>
      m.moduleRequires.filter((r) => pos.has(r) && pos.get(r)! > pos.get(m.id)!).map((r) => `${m.id}<-${r}`),
    );
    expect(backwards).toEqual(['m16<-m18']);
  });

  it('las dependencias del mapa van siempre hacia delante y no hay redundantes', () => {
    for (const e of it_.edges) expect(pos.get(e.from)!).toBeLessThan(pos.get(e.to)!);
    const keys = it_.edges.map((e) => `${e.from}>${e.to}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
