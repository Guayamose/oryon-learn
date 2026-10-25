import type { APIRoute } from 'astro';
import { getCurriculum, moduleCode, moduleUrl } from '@/lib/curriculum';
import type { SearchItem } from '@/lib/search-types';

export const GET: APIRoute = async () => {
  const cur = await getCurriculum();
  const items: SearchItem[] = [];
  for (const m of cur.modules) {
    items.push({
      kind: 'module',
      title: m.title,
      subtitle: `Módulo ${moduleCode(m)} · ${m.lessons.length} lecciones`,
      url: moduleUrl(m),
      extra: `${m.titleEn} ${m.centralQuestion}`,
      block: m.block,
    });
    for (const l of m.lessons) {
      const entry = cur.lessonById.get(l.id)!;
      items.push({
        kind: 'lesson',
        title: l.title,
        subtitle: `${moduleCode(m)}.${l.order} · ${m.title}`,
        url: entry.url,
        extra: `${l.titleEn} ${l.summary}`,
        block: m.block,
      });
    }
  }
  for (const c of cur.concepts.values()) {
    items.push({
      kind: 'concept',
      title: c.name,
      subtitle: `${c.lessonSpec.title} · ${moduleCode(c.module)}.${c.lessonSpec.order}`,
      url: `${c.url}#concepto-${c.id.split('.')[1]}`,
      extra: `${c.nameEn} ${c.description}`,
      block: c.module.block,
    });
  }
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } });
};
