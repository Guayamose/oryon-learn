import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Widget, Select, Segmented, Toggle, Readout, Legend, Callout, useThemeTokens, useWidth, useNarrow } from '@/widgets/kit';
import saved from './galeria-gpt2.json';
import { b64bytes, triIndex, ramp, fmt, visible } from './lib';

/*
  Interactivo 2 de p11-l01: galería de cabezas.
  Pregunta: ¿qué patrones de atención tienen las cabezas de un GPT entrenado, y qué dicen (y qué no) sus puntuaciones?
  Datos medidos por el laboratorio de la lección (export_gallery) sobre GPT-2 small; el lector puede cargar su galeria.json.
  Cada miniatura es la matriz de atención completa de una cabeza; el borde es la etiqueta del catálogo (conjunto A),
  calculada con una regla fijada de antemano. Al elegir una cabeza se ve su patrón con los tokens y sus puntuaciones
  en este texto frente al control uniforme, y si la etiqueta se confirma en el conjunto B.
*/

type Metric = 'prev' | 'first' | 'dup';
const METRICS: Metric[] = ['prev', 'first', 'dup'];
type Grid = Record<Metric, number[][]>;
interface GText { label: string; tokens: string[]; control: Record<Metric, number>; scores: Grid; patterns: string }
interface Gallery {
  source: string; layers: number; heads: number; rule: { threshold: number; ratio: number };
  catalog: { A: Grid; sdA: Grid; B: Grid; controlA: Record<Metric, number>; controlB: Record<Metric, number>; nA: number; nB: number };
  texts: GText[];
}
const DEMO = saved as Gallery;
const NAME: Record<Metric, string> = { prev: 'token previo', first: 'primer token', dup: 'duplicado' };
const SHORT: Record<Metric, string> = { prev: 'previo', first: 'primero', dup: 'duplicado' };
// El patrón usa la rampa secuencial azul: los bordes de etiqueta evitan el azul para distinguirse de ella.
const COLOR: Record<Metric, string> = { prev: 'var(--viz-3)', first: 'var(--viz-4)', dup: 'var(--viz-2)' };
type Filter = 'all' | Metric | 'none';

function labelsOf(g: Gallery, set: 'A' | 'B') {
  const m = g.catalog[set];
  const c = set === 'A' ? g.catalog.controlA : g.catalog.controlB;
  return (l: number, h: number) => METRICS.filter((k) => {
    const v = m[k][l][h];
    return Number.isFinite(v) && v >= g.rule.threshold && v >= g.rule.ratio * c[k];
  });
}

function parse(raw: unknown): Gallery {
  const g = raw as Gallery;
  if (!g || !Array.isArray(g.texts) || !g.catalog || !g.layers || !g.heads) throw new Error('El JSON no tiene el formato de export_gallery.');
  return g;
}

/** Miniatura: la matriz T × T de una cabeza a un píxel por celda, ampliada sin suavizado. */
function Thumb({ data, T, stops, sqrt }: { data: Uint8Array; T: number; stops: string[]; sqrt: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(T, T);
    const lut = Array.from({ length: 256 }, (_, v) => {
      const t = sqrt ? Math.sqrt(v / 255) : v / 255;
      const m = ramp(stops, t).match(/\d+/g)!.map(Number);
      return m;
    });
    for (let i = 0; i < T; i++) {
      for (let j = 0; j < T; j++) {
        const o = 4 * (i * T + j);
        const c = j <= i ? lut[data[triIndex(i, j)]] : lut[0];
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = j <= i ? 255 : 90;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [data, T, stops, sqrt]);
  return <canvas ref={ref} width={T} height={T} style={{ width: '100%', height: '100%', imageRendering: 'pixelated', display: 'block' }} />;
}

export default function AttentionGallery({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const names = en ? {prev:'previous token',first:'first token',dup:'duplicate'} : NAME;
  const short = en ? {prev:'previous',first:'first',dup:'duplicate'} : SHORT;
  const textLabel = (label: string) => en ? ({'Nombres repetidos':'Repeated names','Frase repetida':'Repeated phrase','Tokens aleatorios repetidos':'Repeated random tokens','Código':'Code'} as Record<string,string>)[label] ?? label : label;
  const [gallery, setGallery] = useState<Gallery>(DEMO);
  const [source, setSource] = useState('demo');
  const [error, setError] = useState('');
  const [ti, setTi] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [sel, setSel] = useState<[number, number]>([4, 11]);
  const [query, setQuery] = useState<number | null>(null);
  const [sqrt, setSqrt] = useState(true);
  const tok = useThemeTokens();
  const narrow = useNarrow();
  const [boxRef, width] = useWidth<HTMLDivElement>(640, 260);

  const g = gallery;
  const text = g.texts[Math.min(ti, g.texts.length - 1)];
  const T = text.tokens.length;
  const tri = (T * (T + 1)) / 2;
  const bytes = useMemo(() => b64bytes(text.patterns), [text]);
  const headData = (l: number, h: number) => bytes.subarray((l * g.heads + h) * tri, (l * g.heads + h + 1) * tri);
  const labA = useMemo(() => labelsOf(g, 'A'), [g]);
  const labB = useMemo(() => labelsOf(g, 'B'), [g]);
  const stops = useMemo(() => [tok.surface, tok.seq[0], tok.seq[2], tok.seq[4], tok.seq[6]], [tok]);
  const [L, H] = [Math.min(sel[0], g.layers - 1), Math.min(sel[1], g.heads - 1)];

  const counts = useMemo(() => {
    const c = { prev: 0, first: 0, dup: 0, none: 0 } as Record<Metric | 'none', number>;
    for (let l = 0; l < g.layers; l++) for (let h = 0; h < g.heads; h++) {
      const ls = labA(l, h);
      if (!ls.length) c.none++;
      ls.forEach((k) => c[k]++);
    }
    return c;
  }, [g, labA]);

  const passes = (l: number, h: number) => {
    const ls = labA(l, h);
    return filter === 'all' || (filter === 'none' ? ls.length === 0 : ls.includes(filter));
  };
  const primary = (l: number, h: number): Metric | null => {
    const ls = labA(l, h);
    if (!ls.length) return null;
    return ls.reduce((a, b) => (g.catalog.A[b][l][h] > g.catalog.A[a][l][h] ? b : a));
  };

  // patrón grande de la cabeza elegida
  const sel01 = headData(L, H);
  const weight = (i: number, j: number) => (j <= i ? sel01[triIndex(i, j)] / 255 : 0);
  const detailW = narrow ? width : Math.min(width * 0.52, 420);
  const labelW = Math.min(78, Math.max(48, detailW * 0.2));
  const cell = Math.max(6, Math.min(18, (detailW - labelW - 8) / T));
  const gridPx = cell * T;
  const bottomH = 62;
  const thumbsW = narrow ? width : width - detailW - 16;

  const topKey = query == null ? null : (() => {
    let best = 0;
    for (let j = 0; j <= query; j++) if (weight(query, j) > weight(query, best)) best = j;
    return best;
  })();

  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const g2 = parse(JSON.parse(await f.text()));
      setGallery(g2); setSource(f.name); setError(''); setTi(0); setSel([0, 0]); setQuery(null);
    } catch (err) { setError(err instanceof Error ? (en&&err.message==='El JSON no tiene el formato de export_gallery.'?'The JSON is not in export_gallery format.':err.message) : (en?'Could not read the file.':'No se pudo leer el archivo.')); }
    e.target.value = '';
  };

  const sA = (k: Metric) => g.catalog.A[k][L][H];
  const conf = labA(L, H).map((k) => `${names[k]} ${labB(L, H).includes(k) ? (en?'confirmed in B':'se confirma en B') : (en?'not confirmed in B':'no se confirma en B')}`);

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Select a thumbnail to see the head and its tokens; select a pattern row to see which key that query attends to. Filter by catalog label.':'Pulsa una miniatura para ver la cabeza con sus tokens; pulsa una fila del patrón para ver a qué clave atiende esa consulta. Filtra por etiqueta del catálogo.'}
      onReset={() => { setGallery(DEMO); setSource('demo'); setError(''); setTi(0); setFilter('all'); setSel([4, 11]); setQuery(null); setSqrt(true); }}
      controls={<>
        <Select label={en?'Text':'Texto'} value={String(ti)} onChange={(v) => { setTi(Number(v)); setQuery(null); }} options={g.texts.map((t, i) => ({ value: String(i), label: textLabel(t.label) }))} />
        <Segmented label={en?'Catalog label':'Etiqueta en el catálogo'} value={filter} onChange={setFilter} options={[
          { value: 'all', label: en?'All':'Todas' }, { value: 'prev', label: `${en?'Previous':'Previo'} (${counts.prev})` },
          { value: 'first', label: `${en?'First':'Primero'} (${counts.first})` }, { value: 'dup', label: `${en?'Duplicate':'Duplicado'} (${counts.dup})` },
          { value: 'none', label: `${en?'Unlabeled':'Sin etiqueta'} (${counts.none})` }]} />
        <Toggle label={en?'Color proportional to $\\sqrt{A_{ij}}$ (enhances small weights)':'Color proporcional a $\\sqrt{A_{ij}}$ (realza pesos pequeños)'} checked={sqrt} onChange={setSqrt} />
        <details style={{ color: 'var(--ink)' }}>
          <summary style={{ cursor: 'pointer' }}>{en?'Load your gallery (galeria.json from the lab)':'Cargar tu galería (galeria.json del laboratorio)'}</summary>
          <input type="file" accept="application/json,.json" onChange={load} style={{ display: 'block', width: '100%', marginTop: '0.35rem', color: 'var(--ink)' }} />
          {error && <p style={{ color: 'var(--danger-ink)', margin: '0.3rem 0 0' }}>{error}</p>}
        </details>
      </>}
      readouts={<>
        <Readout label={en?'Head':'Cabeza'} value={`${L}.${H}`} emphasis />
        <table style={{ width: '100%', borderCollapse: 'collapse', font: '400 0.8rem var(--font-sans)', color: 'var(--ink)', margin: '0.25rem 0 0.5rem' }}>
          <thead>
            <tr style={{ color: 'var(--ink-2)', textAlign: 'right' }}>
              <th style={{ textAlign: 'left', fontWeight: 500, padding: '0.15rem 0.3rem 0.15rem 0' }}>{en?'Score':'Puntuación'}</th>
              <th style={{ fontWeight: 500, padding: '0.15rem 0.3rem' }}>{en?'This text (control)':'Este texto (control)'}</th>
              <th style={{ fontWeight: 500, padding: '0.15rem 0.3rem' }}>{en?'A: mean ± sd':'A: media ± desv.'}</th>
              <th style={{ fontWeight: 500, padding: '0.15rem 0 0.15rem 0.3rem' }}>{en?'B: mean':'B: media'}</th>
            </tr>
          </thead>
          <tbody style={{ fontFamily: 'var(--font-mono)', textAlign: 'right', whiteSpace: 'nowrap' }}>
            {METRICS.map((k) => (
              <tr key={k} style={{ borderTop: '1px solid var(--line)' }}>
                <td style={{ textAlign: 'left', fontFamily: 'var(--font-sans)', padding: '0.2rem 0.3rem 0.2rem 0', whiteSpace: 'nowrap' }}>
                  <span aria-hidden="true" style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: COLOR[k], marginRight: 5 }} />{short[k]}
                </td>
                <td style={{ padding: '0.2rem 0.3rem' }}>{Number.isFinite(text.scores[k][L][H]) ? `${fmt(text.scores[k][L][H], 2)} (${fmt(text.control[k], 2)})` : (en?'n/a':'n/d')}</td>
                <td style={{ padding: '0.2rem 0.3rem' }}>{fmt(sA(k), 2)} ± {fmt(g.catalog.sdA[k][L][H], 2)}</td>
                <td style={{ padding: '0.2rem 0 0.2rem 0.3rem' }}>{fmt(g.catalog.B[k][L][H], 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ font: '400 0.74rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.4rem' }}>A: {g.catalog.nA} {en?'selection texts':'textos de selección'} · B: {g.catalog.nB} {en?'confirmation texts':'textos de confirmación'} · {en?'rule: mean':'regla: media'} ≥ {g.rule.threshold} {en?'and':'y'} ≥ {g.rule.ratio} × control</div>
        <Callout tone={conf.length ? 'info' : 'warn'}>
          {conf.length ? `${en?'Label':'Etiqueta'}: ${conf.join('; ')}.` : (en?'No label under the catalog rule.':'Sin etiqueta con la regla del catálogo.')}
          {query != null && topKey != null && <> {en?'Query':'Consulta'} «{visible(text.tokens[query])}» ({en?'position':'posición'} {query}): {en?'its greatest weight':'su mayor peso'}, {fmt(weight(query, topKey), 2)}, {en?'goes to':'va a'} «{visible(text.tokens[topKey])}» ({en?'position':'posición'} {topKey}).</>}
        </Callout>
      </>}
    >
      <div ref={boxRef} style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 0.5rem', fontSize: '0.85rem', color: 'var(--ink-2)' }}>
          {source === 'demo' ? <>{en?'Measured by this lesson’s lab.':'Medido con el laboratorio de esta lección.'} {en&&source==='demo'?'ALTERNATIVE: published GPT-2 small (openai-community/gpt2@607a30d), not your model':g.source}.</> : <>{en?'File':'Archivo'} {source}. {g.source}.</>}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `minmax(0, 1fr) ${detailW}px`, gap: 16, alignItems: 'start' }}>
          {/* miniaturas */}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'grid', gridTemplateColumns: `1.6rem repeat(${g.heads}, minmax(0, 1fr))`, gap: thumbsW < 380 ? 2 : 3, alignItems: 'center' }}>
              <span />
              {Array.from({ length: g.heads }, (_, h) => <span key={h} style={{ font: '500 0.66rem var(--font-mono)', color: 'var(--ink-3)', textAlign: 'center' }}>{h}</span>)}
              {Array.from({ length: g.layers }, (_, l) => [
                <span key={`l${l}`} style={{ font: '500 0.66rem var(--font-mono)', color: 'var(--ink-3)', textAlign: 'right', paddingRight: 3 }}>{l}</span>,
                ...Array.from({ length: g.heads }, (_, h) => {
                  const p = primary(l, h);
                  const on = l === L && h === H;
                  return (
                    <button key={`${l}.${h}`} type="button" aria-label={`${en?'Head':'Cabeza'} ${l}.${h}${p ? `, ${names[p]}` : ''}`} aria-pressed={on}
                      onClick={() => { setSel([l, h]); setQuery(null); }}
                      style={{ position: 'relative', padding: 0, aspectRatio: '1', minWidth: 0, cursor: 'pointer', background: 'var(--viz-surface)', borderRadius: 3,
                        border: `2px solid ${on ? 'var(--ink)' : p ? COLOR[p] : 'transparent'}`, opacity: passes(l, h) ? 1 : 0.18, overflow: 'hidden' }}>
                      <Thumb data={headData(l, h)} T={T} stops={stops} sqrt={sqrt} />
                      {p && <span aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, background: 'var(--surface)', color: 'var(--ink)', font: '700 9px var(--font-sans)', lineHeight: 1 }}>{p === 'prev' ? 'P' : p === 'first' ? 'F' : 'D'}</span>}
                    </button>
                  );
                }),
              ])}
            </div>
            <div style={{ marginTop: '0.5rem' }}>
              <Legend items={[...METRICS.map((k) => ({ label: `${en?'border':'borde'}: ${names[k]}`, color: COLOR[k], kind: 'area' as const })), { label: en?'rows: layer · columns: head':'filas: capa · columnas: cabeza', color: 'var(--ink-3)', kind: 'dash' as const }]} />
              <p style={{ color: 'var(--ink)', fontSize: 'var(--text-xs)' }}>{en ? 'P: previous · F: first · D: duplicate; no letter: no label. The letter marks the primary label.' : 'P: previo · F: primero · D: duplicado; sin letra: sin etiqueta. La letra indica la etiqueta principal.'}</p>
            </div>
          </div>
          {/* patrón grande */}
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.85rem var(--font-sans)', color: 'var(--ink)', marginBottom: 4 }}>{en?'Head':'Cabeza'} {L}.{H} · {textLabel(text.label)}</div>
            <svg width={labelW + gridPx + 4} height={gridPx + bottomH} role="img" aria-label={`${en?'Attention pattern of head':'Patrón de atención de la cabeza'} ${L}.${H}`} style={{ display: 'block', maxWidth: '100%' }}>
              {text.tokens.map((t, i) => (
                <text key={`q${i}`} x={labelW - 4} y={Math.round((i + 0.5) * cell * 100) / 100} dominantBaseline="middle" textAnchor="end"
                  style={{ font: `${query === i ? 700 : 400} ${Math.min(11, cell * 0.8 + 2)}px var(--font-mono)`, fill: query === i ? 'var(--ink)' : 'var(--viz-text)', cursor: 'pointer' }}
                  onClick={() => setQuery(query === i ? null : i)}>{visible(t).slice(0, 9)}</text>
              ))}
              {text.tokens.map((t, i) => Array.from({ length: i + 1 }, (_, j) => {
                const w = weight(i, j);
                return <rect key={`${i}-${j}`} x={Math.round((labelW + j * cell) * 100) / 100} y={Math.round(i * cell * 100) / 100} width={Math.round((cell - 0.5) * 100) / 100} height={Math.round((cell - 0.5) * 100) / 100}
                  fill={ramp(stops, sqrt ? Math.sqrt(w) : w)} onClick={() => setQuery(query === i ? null : i)} style={{ cursor: 'pointer' }}>
                  <title>{`${en?'query':'consulta'} «${visible(t)}» (${i}) → ${en?'key':'clave'} «${visible(text.tokens[j])}» (${j}): ${fmt(w, 3)}`}</title>
                </rect>;
              }))}
              {query != null && <rect x={labelW - 1} y={Math.round(query * cell * 100) / 100 - 1} width={Math.round(((query + 1) * cell + 1.5) * 100) / 100} height={Math.round((cell + 1.5) * 100) / 100} fill="none" stroke="var(--ink)" strokeWidth={1.5} />}
              {text.tokens.map((t, j) => (
                <text key={`k${j}`} transform={`translate(${Math.round((labelW + (j + 0.5) * cell) * 100) / 100},${Math.round((gridPx + 4) * 100) / 100}) rotate(-60)`} textAnchor="end" dominantBaseline="middle"
                  style={{ font: `${topKey === j ? 700 : 400} ${Math.min(10, cell * 0.75 + 2)}px var(--font-mono)`, fill: topKey === j ? 'var(--ink)' : 'var(--viz-text)' }}>{visible(t).slice(0, 8)}</text>
              ))}
            </svg>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, font: '400 0.75rem var(--font-sans)', color: 'var(--ink-2)' }}>
              <span>0</span>
              <span style={{ flex: '0 1 140px', height: 8, borderRadius: 2, background: `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((t) => ramp(stops, t)).join(',')})` }} />
              <span>1</span>
              <span>{en?'· rows: queries · columns: keys':'· filas: consultas · columnas: claves'}</span>
            </div>
          </div>
        </div>
      </div>
    </Widget>
  );
}
