import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Boxes, Lightbulb, Search, CornerDownLeft, X } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { SearchItem } from '@/lib/search-types';
import styles from './SearchPalette.module.css';

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const KIND_ICON = { module: Boxes, lesson: BookOpen, concept: Lightbulb };
const KIND_LABEL = { es: { module: 'Módulo', lesson: 'Lección', concept: 'Concepto' }, en: { module: 'Module', lesson: 'Lesson', concept: 'Concept' } };
const KIND_WEIGHT = { module: 30, lesson: 20, concept: 10 };

interface Indexed extends SearchItem {
  t: string;
  x: string;
}

function score(item: Indexed, terms: string[]): number {
  let s = KIND_WEIGHT[item.kind];
  for (const term of terms) {
    const i = item.t.indexOf(term);
    if (i >= 0) s += i === 0 ? 60 : item.t[i - 1] === ' ' ? 40 : 25;
    else if (item.x.includes(term)) s += 8;
    else return -1;
  }
  return s - item.t.length * 0.05;
}

/** Paleta de búsqueda global (Ctrl+K): módulos, lecciones y conceptos del temario. */
export default function SearchPalette({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Indexed[] | null>(null);
  const [error, setError] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const load = useCallback(async () => {
    if (items) return;
    setError(false);
    try {
      const res = await fetch(en ? '/en/search-index.json' : '/search-index.json');
      if (!res.ok) throw new Error(`Search index: ${res.status}`);
      const data: SearchItem[] = await res.json();
      setItems(data.map((d) => ({ ...d, t: norm(d.title), x: norm(`${d.subtitle} ${d.extra}`) })));
    } catch {
      setError(true);
    }
  }, [en, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === '/' && !open && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement) && !(e.target as HTMLElement)?.isContentEditable) {
        e.preventDefault();
        setOpen(true);
      }
    };
    const onClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest('[data-open-search]')) setOpen(true);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    const trigger = document.querySelector<HTMLButtonElement>('[data-open-search]');
    if (trigger) trigger.disabled = false;
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [open]);

  useEffect(() => {
    if (!open) { setQuery(''); setActive(0); return; }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => { window.clearTimeout(timer); previous?.focus(); };
  }, [open]);

  useEffect(() => { if (open && !items) void load(); }, [open, items, load]);

  const results = useMemo(() => {
    if (!items) return [];
    const terms = norm(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return items.filter((i) => i.kind === 'module').slice(0, 40);
    return items
      .map((i) => [i, score(i, terms)] as const)
      .filter(([, s]) => s >= 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([i]) => i);
  }, [items, query]);

  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  // Astro reconoce el fragmento como React y evita probar este componente con MDX durante SSR.
  if (!open) return <></>;

  const go = (item: SearchItem | undefined) => {
    if (item) window.location.href = item.url;
  };

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div ref={panelRef} className={styles.panel} role="dialog" aria-modal="true" aria-label={en ? 'Search Oryon Learn' : 'Buscar en Oryon Learn'}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
          if (e.key === 'Tab') {
            const focusable = [...(panelRef.current?.querySelectorAll<HTMLElement>('input, button:not([disabled])') ?? [])];
            if (!focusable.length) return;
            const first = focusable[0], last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        }}>
        <div className={styles.inputRow}>
          <Search size={18} strokeWidth={2} aria-hidden="true" />
          <input
            ref={inputRef}
            className={styles.input}
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-label={en ? 'Search modules, lessons and concepts' : 'Buscar módulos, lecciones y conceptos'}
            placeholder={en ? 'Search modules, lessons or concepts (SVD, backprop, Itô…)' : 'Busca un módulo, una lección o un concepto (SVD, backprop, Itô…)'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && results.length) {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, results.length - 1));
              } else if (e.key === 'ArrowUp' && results.length) {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === 'Enter') {
                go(results[active]);
              }
            }}
            aria-controls="search-results"
            aria-activedescendant={results[active] ? `sr-${active}` : undefined}
          />
          <button className={styles.close} type="button" aria-label={en ? 'Close search' : 'Cerrar búsqueda'} onClick={() => setOpen(false)}><X size={18} aria-hidden="true" /></button>
        </div>
        {!items && <div className={styles.empty} role="status">{error ? <>{en ? 'Could not load the search index.' : 'No se pudo cargar el índice de búsqueda.'} <button type="button" onClick={() => { inputRef.current?.focus(); void load(); }}>{en ? 'Try again' : 'Reintentar'}</button></> : en ? 'Loading index…' : 'Cargando índice…'}</div>}
        {items && results.length === 0 && <p className={styles.empty} role="status">{en ? `No results for “${query}”.` : `Sin resultados para «${query}».`}</p>}
        <ul id="search-results" ref={listRef} className={styles.list} role="listbox" aria-label={en ? 'Search results' : 'Resultados de búsqueda'}>
          {results.map((r, i) => {
            const Icon = KIND_ICON[r.kind];
            return (
              <li
                key={`${r.kind}-${r.url}`}
                id={`sr-${i}`}
                data-index={i}
                role="option"
                aria-selected={i === active}
                className={styles.item}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r)}
              >
                <span className={styles.icon} style={{ color: `var(--block-${r.block})` }}>
                  <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className={styles.texts}>
                  <span className={styles.title}>{r.title}</span>
                  <span className={styles.subtitle}>{r.subtitle}</span>
                </span>
                <span className={styles.kind}>{KIND_LABEL[locale][r.kind]}</span>
                {i === active && <CornerDownLeft size={14} className={styles.enter} aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
