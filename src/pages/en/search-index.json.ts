import type { APIRoute } from 'astro';
import { getCurriculum, moduleCode, moduleUrl } from '@/lib/curriculum';
import { localizedPath } from '@/lib/i18n';
import type { SearchItem } from '@/lib/search-types';

export const GET: APIRoute = async () => {
  const cur = await getCurriculum('en');
  const items: SearchItem[] = [];
  for (const m of cur.modules) {
    items.push({
      kind: 'module', title: m.title,
      subtitle: `Module ${moduleCode(m)} · ${m.lessons.length} lessons`,
      url: localizedPath(moduleUrl(m), 'en'), extra: m.titleEn, block: m.block,
    });
    for (const l of m.lessons) {
      const entry = cur.lessonById.get(l.id)!;
      items.push({
        kind: 'lesson', title: l.title,
        subtitle: `${moduleCode(m)}.${l.order} · ${m.title}`,
        url: entry.url,
        extra: `${l.titleEn} ${cur.translatedLessonSummaries.has(l.id) ? l.summary : ''}`,
        block: m.block,
      });
    }
  }
  for (const c of cur.concepts.values()) {
    items.push({
      kind: 'concept', title: c.name,
      subtitle: `${c.lessonSpec.title} · ${moduleCode(c.module)}.${c.lessonSpec.order}`,
      url: `${c.url}#concepto-${c.id.split('.').slice(1).join('.')}`,
      extra: c.nameEn, block: c.module.block,
    });
  }
  return new Response(JSON.stringify(items), { headers: { 'Content-Type': 'application/json' } });
};
