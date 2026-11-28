import type { Locale } from '@/lib/i18n';
import {useWidgetLocale} from '@/widgets/kit/locale';
import { useMemo, useState, type ChangeEvent } from 'react';
import { Widget, Select, Readout, Legend, Callout, useThemeTokens, useWidth, useNarrow } from '@/widgets/kit';
import saved from './atribucion-gpt2.json';
import { diverging, fmt, signed, visible } from './lib';

/*
  Interactivo 4 de p11-l01: ¿quién empuja este token?
  Pregunta: con la escala de la LayerNorm final congelada, ¿qué cabezas y MLP escriben directamente el logit de un token?
  Datos medidos por el laboratorio (export_attribution) sobre GPT-2 small; el lector puede cargar su atribucion.json.
  Se elige texto, posición y token (o una diferencia entre dos tokens). La rejilla capa × cabeza (+ MLP) muestra cada
  barra; la lista ordena las mayores; la curva acumula las barras capa a capa; las lecturas comprueban que la suma de
  barras más la constante reproduce el logit observado (salvo el redondeo a milésimas del fichero).
*/

interface Cand { id: number; text: string; logit: number; prob: number; const: number; terms: number[] }
interface Pos { next: number | null; cands: Cand[] }
interface Attribution { source: string; components: string[]; texts: { text: string; tokens: string[]; positions: Pos[] }[] }
const DEMO = saved as Attribution;
/** Estado inicial: en la última posición del primer texto, « Mary» frente a « John» si está guardado. */
const INIT_VS = (() => {
  const ps = DEMO.texts[0].positions;
  const i = ps[ps.length - 1].cands.findIndex((c) => c.text === ' John');
  return i > 0 ? String(i) : 'none';
})();

function parse(raw: unknown): Attribution {
  const a = raw as Attribution;
  if (!a || !Array.isArray(a.components) || !Array.isArray(a.texts)) throw new Error('El JSON no tiene el formato de export_attribution.');
  return a;
}

/** Estructura de los nombres de componente: «l.h», «MLP l», «emb», «pos», «b_O». */
function layout(names: string[]) {
  let layers = 0;
  let heads = 0;
  names.forEach((n) => {
    const m = n.match(/^(\d+)\.(\d+)$/);
    if (m) { layers = Math.max(layers, Number(m[1]) + 1); heads = Math.max(heads, Number(m[2]) + 1); }
  });
  const index = new Map(names.map((n, i) => [n, i]));
  return { layers, heads, index };
}

const pretty = (n: string) => (n === 'emb' ? 'embedding' : n === 'pos' ? 'posición' : n === 'b_O' ? 'sesgos b_O' : /^\d/.test(n) ? `cabeza ${n}` : n);

export default function LogitAttribution({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const prettyLocalized = (n: string) => en ? (n==='emb'?'embedding':n==='pos'?'position':n==='b_O'?'b_O biases':/^\d/.test(n)?`head ${n}`:n) : pretty(n);
  const [data, setData] = useState<Attribution>(DEMO);
  const [source, setSource] = useState('demo');
  const [error, setError] = useState('');
  const [ti, setTi] = useState(0);
  const [pos, setPos] = useState<number>(DEMO.texts[0].tokens.length - 1);
  const [target, setTarget] = useState(0);
  const [versus, setVersus] = useState(INIT_VS);
  const [hover, setHover] = useState<string | null>(null);
  const tok = useThemeTokens();
  const narrow = useNarrow();
  const [boxRef, width] = useWidth<HTMLDivElement>(640, 260);

  const text = data.texts[Math.min(ti, data.texts.length - 1)];
  const p = Math.min(pos, text.tokens.length - 1);
  const P = text.positions[p];
  const tIdx = Math.min(target, P.cands.length - 1);
  const vIdx = versus === 'none' ? -1 : Math.min(Number(versus), P.cands.length - 1);
  const useDiff = vIdx >= 0 && vIdx !== tIdx;
  const A = P.cands[tIdx];
  const B = useDiff ? P.cands[vIdx] : null;
  const { layers, heads, index } = useMemo(() => layout(data.components), [data]);

  const values = useMemo(() => data.components.map((_, i) => (A.terms[i] - (B ? B.terms[i] : 0)) / 1000), [A, B, data]);
  const constant = A.const - (B ? B.const : 0);
  const observed = A.logit - (B ? B.logit : 0);
  const sum = values.reduce((s, v) => s + v, 0) + constant;
  const vmax = Math.max(1e-6, ...values.map(Math.abs));
  const order = useMemo(() => values.map((v, i) => i).sort((a, b) => Math.abs(values[b]) - Math.abs(values[a])), [values]);
  const top = order.slice(0, narrow ? 8 : 10);
  const val = (name: string) => values[index.get(name) ?? -1] ?? 0;
  const color = (v: number) => diverging(tok.divNeg, tok.divMid, tok.divPos, v, vmax);

  // suma acumulada de barras capa a capa (con la escala final congelada)
  const cumulative = useMemo(() => {
    let acc = constant + val('emb') + val('pos') + val('b_O');
    const pts = [acc];
    for (let l = 0; l < layers; l++) {
      for (let h = 0; h < heads; h++) acc += val(`${l}.${h}`);
      acc += val(`MLP ${l}`);
      pts.push(acc);
    }
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, constant, layers, heads]);

  const cols = heads + 1;
  const gridW = narrow ? width : Math.min(width * 0.56, 470);
  const labelW = 22;
  const cell = Math.max(14, Math.min(40, (gridW - labelW) / cols));
  const showNums = cell >= 34;

  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const d = parse(JSON.parse(await f.text()));
      setData(d); setSource(f.name); setError(''); setTi(0); setPos(d.texts[0].tokens.length - 1); setTarget(0); setVersus('none');
    } catch (err) { setError(err instanceof Error ? (en&&err.message==='El JSON no tiene el formato de export_attribution.'?'The JSON is not in export_attribution format.':err.message) : (en?'Could not read the file.':'No se pudo leer el archivo.')); }
    e.target.value = '';
  };
  const label = (c: Cand) => `«${visible(c.text)}» ${fmt(100 * c.prob, 1)} %`;
  const what = B ? `logit(«${visible(A.text)}») − logit(«${visible(B.text)}»)` : `logit(«${visible(A.text)}»)`;
  const hv = hover ?? data.components[order[0]];

  // curva acumulada
  const cw = narrow ? width : width - gridW - 20;
  const ch = 130;
  const cmin = Math.min(0, ...cumulative, observed);
  const cmax = Math.max(0, ...cumulative, observed);
  const sx = (i: number) => Math.round((28 + (i * (cw - 40)) / Math.max(1, layers)) * 100) / 100;
  const sy = (v: number) => Math.round((8 + ((cmax - v) * (ch - 26)) / Math.max(1e-6, cmax - cmin)) * 100) / 100;

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      hint={en?'Select a text token to choose position; change the target token or compare it with another. Hover over a cell to read its bar.':'Pulsa un token del texto para elegir la posición; cambia el token objetivo o compáralo con otro. Pasa el puntero por una casilla para leer su barra.'}
      onReset={() => { setData(DEMO); setSource('demo'); setError(''); setTi(0); setPos(DEMO.texts[0].tokens.length - 1); setTarget(0); setVersus(INIT_VS); setHover(null); }}
      controls={<>
        <Select label={en?'Text':'Texto'} value={String(ti)} onChange={(v) => { const i = Number(v); setTi(i); setPos(data.texts[i].tokens.length - 1); setTarget(0); setVersus('none'); }}
          options={data.texts.map((t, i) => ({ value: String(i), label: t.text.length > 46 ? t.text.slice(0, 44) + '…' : t.text }))} />
        <Select label={en?'Target token':'Token objetivo'} value={String(tIdx)} onChange={(v) => setTarget(Number(v))} options={P.cands.map((c, i) => ({ value: String(i), label: label(c) + (c.id === P.next ? (en?' (actual)':' (el real)') : '') }))} />
        <Select label={en?'Compare with':'Comparar con'} value={useDiff ? String(vIdx) : 'none'} onChange={setVersus} options={[{ value: 'none', label: en?'none: absolute logit':'nada: logit absoluto' }, ...P.cands.map((c, i) => ({ value: String(i), label: label(c) })).filter((_, i) => i !== tIdx)]} />
        <details style={{ color: 'var(--ink)' }}>
          <summary style={{ cursor: 'pointer' }}>{en?'Load your attribution (atribucion.json from the lab)':'Cargar tu atribución (atribucion.json del laboratorio)'}</summary>
          <input type="file" accept="application/json,.json" onChange={load} style={{ display: 'block', width: '100%', marginTop: '0.35rem', color: 'var(--ink)' }} />
          {error && <p style={{ color: 'var(--danger-ink)', margin: '0.3rem 0 0' }}>{error}</p>}
        </details>
      </>}
      readouts={<>
        <Readout label={B ? (en?'Observed difference':'Diferencia observada') : (en?'Observed logit':'Logit observado')} value={fmt(observed, 3)} emphasis />
        <Readout label={en?'Sum of bars + constant':'Suma de barras + constante'} value={fmt(sum, 3)} />
        <Readout label={en?'Discrepancy (file rounding)':'Discrepancia (redondeo del fichero)'} value={fmt(Math.abs(sum - observed), 3)} />
        <Readout label={en?'Constant (β term)':'Constante (término de β)'} value={fmt(constant, 3)} />
        <Readout label={`${en?'Bar of':'Barra de'} ${prettyLocalized(hv)}`} value={signed(val(hv), 3)} color={val(hv) >= 0 ? 'var(--div-pos)' : 'var(--div-neg)'} />
        <Callout tone="info">
          {en?'These are direct effects with final scale frozen: they do not say what would happen if the component were removed.':'Son efectos directos con la escala final congelada: no dicen qué pasaría si se quitara el componente.'}
        </Callout>
      </>}
    >
      <div ref={boxRef} style={{ minWidth: 0 }}>
        <p style={{ margin: '0 0 0.4rem', fontSize: '0.85rem', color: 'var(--ink-2)' }}>
          {source === 'demo' ? <>{en?'Measured by this lesson’s lab.':'Medido con el laboratorio de esta lección.'} {en&&source==='demo'?'ALTERNATIVE: published GPT-2 small (openai-community/gpt2@607a30d), not your model':data.source}.</> : <>{en?'File':'Archivo'} {source}. {data.source}.</>}
        </p>
        {/* texto: cada token es una posición; la predicción es del token siguiente */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 8 }} role="group" aria-label={en?'Position':'Posición'}>
          {text.tokens.map((t, i) => (
            <button key={i} type="button" onClick={() => { setPos(i); setTarget(0); setVersus('none'); }} aria-pressed={i === p}
              style={{ font: '400 0.8rem var(--font-mono)', padding: '0.1rem 0.3rem', borderRadius: 4, cursor: 'pointer', color: 'var(--ink)',
                border: `1px solid ${i === p ? 'var(--accent)' : 'var(--line)'}`, background: i === p ? 'var(--accent-soft)' : 'var(--surface)' }}>
              {visible(t)}
            </button>
          ))}
        </div>
        <p style={{ margin: '0 0 0.6rem', fontSize: '0.86rem', color: 'var(--ink)' }}>
          {en?'Position':'Posición'} {p}, {en?'after':'tras'} «{visible(text.tokens[p])}»: {en?'read':'se lee'} <strong>{what}</strong>
          {P.next != null ? <> · {en?'the actual next token is':'el token real siguiente es'} «{visible(text.tokens[p + 1])}»</> : <> · {en?'last position':'última posición'}</>}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `${gridW}px minmax(0, 1fr)`, gap: 20, alignItems: 'start' }}>
          {/* rejilla capa × cabeza + MLP */}
          <div style={{ minWidth: 0 }}>
            <svg width={labelW + cell * cols} height={cell * (layers + 2) + 18} role="img" aria-label={en?'Direct attribution bars by layer and head':'Barras de atribución directa por capa y cabeza'} style={{ display: 'block', maxWidth: '100%' }}>
              {Array.from({ length: heads }, (_, h) => (
                <text key={`h${h}`} x={Math.round((labelW + (h + 0.5) * cell) * 100) / 100} y={10} textAnchor="middle" style={{ font: '500 10px var(--font-mono)', fill: 'var(--viz-text)' }}>{h}</text>
              ))}
              <text x={Math.round((labelW + (heads + 0.5) * cell) * 100) / 100} y={10} textAnchor="middle" style={{ font: '600 10px var(--font-mono)', fill: 'var(--viz-text)' }}>MLP</text>
              {Array.from({ length: layers }, (_, l) => (
                <g key={l}>
                  <text x={labelW - 4} y={Math.round((14 + (l + 0.5) * cell) * 100) / 100} textAnchor="end" dominantBaseline="middle" style={{ font: '500 10px var(--font-mono)', fill: 'var(--viz-text)' }}>{l}</text>
                  {Array.from({ length: cols }, (_, c) => {
                    const name = c < heads ? `${l}.${c}` : `MLP ${l}`;
                    const v = val(name);
                    const x0 = Math.round((labelW + c * cell) * 100) / 100;
                    const y0 = Math.round((14 + l * cell) * 100) / 100;
                    return (
                      <g key={c} onMouseEnter={() => setHover(name)} onClick={() => setHover(name)} style={{ cursor: 'pointer' }}>
                        <rect x={x0} y={y0} width={Math.round((cell - 1.5) * 100) / 100} height={Math.round((cell - 1.5) * 100) / 100} rx={2} fill={color(v)}
                          stroke={hv === name ? 'var(--ink)' : c === heads ? 'var(--line-strong)' : 'none'} strokeWidth={hv === name ? 2 : 1} />
                        {showNums && Math.abs(v) >= Math.max(0.05, 0.12 * vmax) &&<text x={Math.round((x0 + cell / 2) * 100) / 100} y={Math.round((y0 + cell / 2) * 100) / 100} textAnchor="middle" dominantBaseline="middle"
                          style={{ font: '500 9.5px var(--font-mono)', fill: Math.abs(v) > 0.55 * vmax ? 'var(--ink-inverse)' : 'var(--ink)', pointerEvents: 'none' }}>{fmt(v, 1)}</text>}
                      </g>
                    );
                  })}
                </g>
              ))}
              {['emb', 'pos', 'b_O'].map((name, k) => {
                const x0 = Math.round((labelW + k * 3 * cell) * 100) / 100;
                const y0 = Math.round((14 + (layers + 0.35) * cell) * 100) / 100;
                const v = val(name);
                return (
                  <g key={name} onMouseEnter={() => setHover(name)} onClick={() => setHover(name)} style={{ cursor: 'pointer' }}>
                    <rect x={x0} y={y0} width={Math.round((cell - 1.5) * 100) / 100} height={Math.round((cell - 1.5) * 100) / 100} rx={2} fill={color(v)} stroke={hv === name ? 'var(--ink)' : 'var(--line-strong)'} strokeWidth={hv === name ? 2 : 1} />
                    <text x={Math.round((x0 + cell + 3) * 100) / 100} y={Math.round((y0 + cell / 2) * 100) / 100} dominantBaseline="middle" style={{ font: '500 10px var(--font-mono)', fill: 'var(--viz-text)' }}>{name}</text>
                  </g>
                );
              })}
            </svg>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, font: '400 0.75rem var(--font-sans)', color: 'var(--ink-2)', flexWrap: 'wrap' }}>
              <span>{signed(-vmax, 2)}</span>
              <span style={{ flex: '0 1 120px', height: 8, borderRadius: 2, background: `linear-gradient(90deg, ${tok.divNeg}, ${tok.divMid}, ${tok.divPos})` }} />
              <span>{signed(vmax, 2)}</span>
              <span>{en?'· rows: layer · columns: head':'· filas: capa · columnas: cabeza'}</span>
            </div>
          </div>
          {/* mayores barras y acumulado */}
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.82rem var(--font-sans)', color: 'var(--ink)', marginBottom: 4 }}>{en?'Largest bars by absolute value':'Mayores barras en valor absoluto'}</div>
            <div style={{ display: 'grid', gap: 3 }}>
              {top.map((i) => {
                const v = values[i];
                const w = (50 * Math.abs(v)) / vmax;
                return (
                  <div key={i} onMouseEnter={() => setHover(data.components[i])} style={{ display: 'grid', gridTemplateColumns: '4.6rem minmax(0, 1fr) 3.6rem', gap: 6, alignItems: 'center', fontSize: '0.8rem' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)', whiteSpace: 'nowrap' }}>{data.components[i]}</span>
                    <div style={{ position: 'relative', height: 12, minWidth: 0 }}>
                      <div style={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: 1, background: 'var(--viz-axis)' }} />
                      <div style={{ position: 'absolute', top: 1, height: 10, borderRadius: 2, background: v >= 0 ? 'var(--div-pos)' : 'var(--div-neg)', left: v >= 0 ? '50%' : `${(50 - w).toFixed(2)}%`, width: `${w.toFixed(2)}%` }} />
                    </div>
                    <span style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right', color: 'var(--ink)' }}>{signed(v, 2)}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ font: '600 0.82rem var(--font-sans)', color: 'var(--ink)', margin: '0.8rem 0 2px' }}>{en?'Cumulative bars by layer':'Barras acumuladas capa a capa'}</div>
            <svg width={Math.max(160, cw)} height={ch} role="img" aria-label={en?'Cumulative sum of bars by layer':'Suma acumulada de las barras por capa'} style={{ display: 'block', maxWidth: '100%' }}>
              <line x1={28} x2={cw - 12} y1={sy(0)} y2={sy(0)} stroke="var(--viz-axis)" />
              <line x1={28} x2={cw - 12} y1={sy(observed)} y2={sy(observed)} stroke="var(--ink-2)" strokeDasharray="4 3" />
              <text x={30} y={sy(observed) + (sy(observed) < ch / 2 ? 12 : -4)} textAnchor="start" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>{en?'observed':'observado'} {fmt(observed, 2)}</text>
              <polyline fill="none" stroke="var(--viz-5)" strokeWidth={2} points={cumulative.map((v, i) => `${sx(i)},${sy(v)}`).join(' ')} />
              {cumulative.map((v, i) => <circle key={i} cx={sx(i)} cy={sy(v)} r={2.6} fill="var(--viz-5)" />)}
              {[0, Math.floor(layers / 2), layers].map((i) => (
                <text key={i} x={sx(i)} y={ch - 4} textAnchor="middle" style={{ font: '400 10px var(--font-mono)', fill: 'var(--viz-text)' }}>{i === 0 ? 'emb' : `${en?'layer':'capa'} ${i - 1}`}</text>
              ))}
            </svg>
            <Legend items={[{ label: en?'constant + embeddings + biases, then layer by layer':'constante + embeddings + sesgos, y después capa a capa', color: 'var(--viz-5)', kind: 'line' }, { label: en?'observed value':'valor observado', color: 'var(--ink-2)', kind: 'dash' }]} />
          </div>
        </div>
      </div>
    </Widget>
  );
}
