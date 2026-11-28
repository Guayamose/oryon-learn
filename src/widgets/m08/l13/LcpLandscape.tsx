import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Select, Slider, Readout, Legend, RichText, ControlGroup, useWidth, useNarrow } from '@/widgets/kit';
import { fmtInt, kasai, px, suffixArray, visible, SENT } from './lib';
import { CODE_SAMPLE, QUIJOTE, syntheticDna } from './texts';

/*
  Interactivo 2 de m08-l13: el paisaje del LCP.
  Pregunta: ¿dónde están las repeticiones largas de un texto?
  Eje horizontal: los sufijos en orden del array de sufijos; vertical: lcp[r], el prefijo común con el sufijo anterior.
  Cada pico es un par de sufijos vecinos que empiezan igual durante muchos caracteres, es decir, un fragmento repetido.
  El lector pasa el ratón (o toca) para ver los dos sufijos y dónde están en el texto, y sube el umbral de longitud
  mínima: las zonas por encima son los fragmentos que una deduplicación quitaría.
*/

type PresetKey = 'code' | 'quijote' | 'dna' | 'custom';
const PRESET_LABEL: Record<PresetKey, string> = {
  code: 'Código Python (un módulo)',
  quijote: 'Prosa: el primer párrafo del Quijote',
  dna: 'ADN sintético con repeticiones',
  custom: 'Texto propio',
};
const DEFAULT_THR: Record<PresetKey, number> = { code: 40, quijote: 6, dna: 16, custom: 12 };
const MAXCUSTOM = 6000;

interface Repeat {
  r: number;
  len: number;
  count: number;
  text: string;
}

export default function LcpLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const dna = useMemo(() => syntheticDna(), []);
  const [preset, setPreset] = useState<PresetKey>('code');
  const [custom, setCustom] = useState('abracadabra, abracadabra; pata de cabra');
  const [thr, setThr] = useState(DEFAULT_THR.code);
  const [sel, setSel] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [wrapRef, w] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  // un texto propio vacío no tiene ningún par de sufijos vecinos que dibujar: se sustituye por «a»
  const customBody = custom.replace(/\$/g, '');
  const body = preset === 'code' ? CODE_SAMPLE : preset === 'quijote' ? QUIJOTE : preset === 'dna' ? dna : customBody.length > 0 ? customBody : 'a';
  const data = useMemo(() => {
    const t = body + SENT;
    const sa = suffixArray(t);
    const { lcp } = kasai(t, sa);
    const n = t.length;
    let maxR = 1;
    let sum = 0;
    for (let r = 1; r < n; r++) {
      sum += lcp[r];
      if (lcp[r] > lcp[maxR]) maxR = r;
    }
    const m = n - 1;
    return { t, sa, lcp, n, maxR, maxLcp: n > 1 ? lcp[maxR] : 0, sum, distinct: (m * (m + 1)) / 2 - sum };
  }, [body]);
  const { t, sa, lcp, n, maxR, maxLcp } = data;

  const thrEff = Math.max(1, Math.min(thr, Math.max(1, maxLcp)));
  const active = hover ?? sel ?? maxR;
  const rA = Math.max(1, Math.min(n - 1, active));

  // tramos con lcp ≥ umbral: cada uno es una subcadena repetida (≥ umbral) con (longitud del tramo + 1) apariciones
  const { runs, covered, coverFrac } = useMemo(() => {
    const runs: [number, number][] = [];
    const cov = new Uint8Array(n);
    let start = -1;
    for (let r = 1; r <= n; r++) {
      const ok = r < n && lcp[r] >= thrEff;
      if (ok && start < 0) start = r;
      if (!ok && start >= 0) {
        runs.push([start, r - 1]);
        start = -1;
      }
      if (ok) {
        const h = lcp[r];
        for (let k = 0; k < h; k++) {
          cov[sa[r - 1] + k] = 1;
          cov[sa[r] + k] = 1;
        }
      }
    }
    let c = 0;
    for (let i = 0; i < n - 1; i++) c += cov[i];
    return { runs, covered: cov, coverFrac: n > 1 ? c / (n - 1) : 0 };
  }, [lcp, sa, n, thrEff]);

  // las repeticiones más largas, sin contar las que están contenidas en otra ya listada
  const top: Repeat[] = useMemo(() => {
    const idx = Array.from({ length: n - 1 }, (_, k) => k + 1).sort((a, b) => lcp[b] - lcp[a] || a - b);
    const out: Repeat[] = [];
    for (const r of idx) {
      const len = lcp[r];
      if (len < 2 || out.length >= 5) break;
      const s = t.slice(sa[r], sa[r] + len);
      if (out.some((o) => o.text.includes(s))) continue;
      let a = r;
      let b = r;
      while (a - 1 >= 1 && lcp[a - 1] >= len) a--;
      while (b + 1 < n && lcp[b + 1] >= len) b++;
      out.push({ r, len, count: b - a + 2, text: s });
    }
    return out;
  }, [t, sa, lcp, n]);

  const choose = (k: PresetKey) => {
    setPreset(k);
    setThr(DEFAULT_THR[k]);
    setSel(null);
    setHover(null);
  };

  // ---------- gráfica ----------
  const H = narrow ? 170 : 210;
  const m = { l: narrow ? 30 : 36, r: 8, t: 10, b: 24 };
  const pw = Math.max(50, w - m.l - m.r);
  const ph = H - m.t - m.b;
  const yMax = Math.max(4, maxLcp) * 1.08;
  const X = (r: number) => px(m.l + (r / n) * pw);
  const Y = (v: number) => px(m.t + ph - (v / yMax) * ph);
  const areaPath = (f: (r: number) => number) => {
    let d = `M${X(0)},${Y(0)}`;
    for (let r = 0; r < n; r++) {
      const v = f(r);
      d += `L${X(r)},${Y(v)}L${X(r + 1)},${Y(v)}`;
    }
    return d + `L${X(n)},${Y(0)}Z`;
  };
  const pathAll = useMemo(() => areaPath((r) => lcp[r]), [lcp, n, pw, ph, yMax]); // eslint-disable-line react-hooks/exhaustive-deps
  const pathHi = useMemo(() => areaPath((r) => (lcp[r] >= thrEff ? lcp[r] : 0)), [lcp, n, pw, ph, yMax, thrEff]); // eslint-disable-line react-hooks/exhaustive-deps
  const yTicks = (() => {
    const step = maxLcp > 200 ? 100 : maxLcp > 80 ? 40 : maxLcp > 30 ? 10 : maxLcp > 12 ? 5 : 2;
    const out: number[] = [];
    for (let v = 0; v <= yMax; v += step) out.push(v);
    return out;
  })();

  const pickAt = (clientX: number, el: SVGSVGElement) => {
    const box = el.getBoundingClientRect();
    const xr = ((clientX - box.left) * (w / box.width) - m.l) / pw;
    return Math.max(1, Math.min(n - 1, Math.floor(xr * n)));
  };

  // ---------- los dos sufijos vecinos ----------
  const h = lcp[rA];
  const pA = sa[rA - 1];
  const pB = sa[rA];
  const showCommon = Math.min(h, narrow ? 46 : 96);
  const tailLen = narrow ? 8 : 14;
  const suffixLine = (p: number): ReactNode => {
    const common = t.slice(p, p + showCommon);
    const skipped = h - showCommon;
    const rest = t.slice(p + h, p + h + tailLen);
    return (
      <>
        <span style={{ background: 'color-mix(in srgb, var(--viz-1) 30%, transparent)', borderRadius: 3 }}>{Array.from(common).map((c) => visible(c, true)).join('')}</span>
        {skipped > 0 && <span style={{ color: 'var(--ink-3)' }}>{` …(+${skipped}) `}</span>}
        <span style={{ color: 'var(--ink-3)' }}>{Array.from(rest).map((c) => visible(c, true)).join('')}</span>
      </>
    );
  };

  // ---------- el texto con las zonas cubiertas ----------
  const textSpans = useMemo(() => {
    const cls = new Uint8Array(n - 1);
    for (let i = 0; i < n - 1; i++) cls[i] = covered[i];
    for (let k = 0; k < h; k++) {
      if (pA + k < n - 1) cls[pA + k] = 2;
      if (pB + k < n - 1) cls[pB + k] = 2;
    }
    const spans: { c: number; s: string }[] = [];
    let s = 0;
    for (let i = 1; i <= n - 1; i++) {
      if (i === n - 1 || cls[i] !== cls[s]) {
        spans.push({ c: cls[s], s: t.slice(s, i) });
        s = i;
      }
    }
    return spans;
  }, [covered, h, pA, pB, n, t]);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => choose('code')}
      hint={en ? "Hover over the chart (or tap a peak) to see the two neighboring suffixes and their common prefix. Increase the threshold: what remains above it consists of repeated fragments at least that long." : "Pasa el ratón por la gráfica (o toca un pico) para ver los dos sufijos vecinos y su prefijo común. Sube el umbral: lo que queda por encima son los fragmentos repetidos de al menos esa longitud."}
      controls={
        <>
          <Select label={en ? "Text" : "Texto"} value={preset} options={(Object.keys(PRESET_LABEL) as PresetKey[]).map((k) => ({ value: k, label: en ? ({ code: 'Python code (one module, Spanish docstrings)', quijote: 'Prose: the opening of Don Quixote (Spanish)', dna: 'Synthetic DNA with repeats', custom: 'Your text' } as Record<PresetKey, string>)[k] : PRESET_LABEL[k] }))} onChange={choose} />
          <Slider label={en ? "Minimum repeat length" : "Longitud mínima de repetición"} value={thrEff} min={1} max={Math.max(2, maxLcp)} step={1} onChange={setThr} format={(v) => `${v} ${en ? 'characters' : 'caracteres'}`} color="var(--viz-2)" />
          {preset === 'custom' && (
            <ControlGroup title={en ? "Paste text (up to 6000 characters)" : "Pega un texto (hasta 6000 caracteres)"}>
              <textarea
                value={custom}
                spellCheck={false}
                rows={4}
                aria-label={en ? "Your text" : "Texto propio"}
                onChange={(e) => {
                  setCustom(e.target.value.slice(0, MAXCUSTOM));
                  setSel(null);
                }}
                style={{ width: '100%', boxSizing: 'border-box', padding: '0.4rem 0.55rem', border: '1px solid var(--line-strong)', borderRadius: 6, background: 'var(--surface)', color: 'var(--ink)', font: '400 0.8rem var(--font-mono)', resize: 'vertical' }}
              />
            </ControlGroup>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Characters $m$ (without sentinel)" : "Caracteres $m$ (sin centinela)"} value={fmtInt(n - 1)} />
          <Readout label={en ? "Longest repeat (max LCP)" : "Repetición más larga (LCP máx)"} value={`${maxLcp} ${en ? 'characters' : 'caracteres'}`} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Distinct substrings $\\tfrac{m(m+1)}{2} - \\sum \\mathrm{lcp}$" : "Subcadenas distintas $\\tfrac{m(m+1)}{2} - \\sum \\mathrm{lcp}$"} value={fmtInt(data.distinct)} />
          <Readout label={`${en ? 'Runs with' : 'Tramos con'} lcp ≥ ${thrEff}`} value={String(runs.length)} />
          <Readout label={en ? "Text inside repeats ≥ threshold" : "Texto dentro de repeticiones ≥ umbral"} value={`${(100 * coverFrac).toFixed(1)} %`} color="var(--viz-2)" />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={en ? "LCP array of sorted suffixes: peaks are repeats" : "Array LCP de los sufijos ordenados: los picos son repeticiones"}
          style={{ display: 'block', maxWidth: '100%', touchAction: 'pan-y', cursor: 'crosshair' }}
          onMouseMove={(e) => setHover(pickAt(e.clientX, e.currentTarget))}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => setSel(pickAt(e.clientX, e.currentTarget))}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={m.l} x2={m.l + pw} y1={Y(v)} y2={Y(v)} stroke="var(--viz-grid)" />
              <text x={m.l - 5} y={Y(v)} textAnchor="end" dominantBaseline="central" style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                {v}
              </text>
            </g>
          ))}
          <path d={pathAll} fill="color-mix(in srgb, var(--viz-1) 30%, transparent)" stroke="var(--viz-1)" strokeWidth={0.8} />
          <path d={pathHi} fill="var(--viz-2)" stroke="var(--viz-2)" strokeWidth={0.9} strokeLinejoin="miter" />
          <line x1={m.l} x2={m.l + pw} y1={Y(thrEff)} y2={Y(thrEff)} stroke="var(--viz-2)" strokeWidth={1.2} strokeDasharray="5 4" />
          <line x1={X(rA + 0.5)} x2={X(rA + 0.5)} y1={m.t} y2={m.t + ph} stroke="var(--ink)" strokeWidth={1} opacity={0.6} />
          <circle cx={X(rA + 0.5)} cy={Y(lcp[rA])} r={4} fill="var(--ink)" />
          <line x1={m.l} x2={m.l + pw} y1={m.t + ph} y2={m.t + ph} stroke="var(--viz-axis)" />
          <text x={m.l} y={H - 6} style={{ font: '400 10px var(--font-sans)', fill: 'var(--viz-text)' }}>
            {en ? 'suffixes in suffix-array order' : 'sufijos en el orden del array de sufijos'} (r = 0 … {n - 1})
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'lcp[r]: common prefix with preceding suffix' : 'lcp[r]: prefijo común con el sufijo anterior', color: 'var(--viz-1)', kind: 'area' },
            { label: en ? 'above threshold' : 'por encima del umbral', color: 'var(--viz-2)', kind: 'area' },
          ]}
        />
        <div style={{ marginTop: '0.55rem', padding: '0.5rem 0.65rem', borderRadius: 8, background: 'var(--surface-sunken)', minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
            <RichText text={en ? `Row $r = ${rA}$: $\\mathrm{lcp}[${rA}] = ${h}$. Neighboring suffixes at text positions ${pA} and ${pB}.` : `Fila $r = ${rA}$: $\\mathrm{lcp}[${rA}] = ${h}$. Sufijos vecinos en las posiciones ${pA} y ${pB} del texto.`} />
          </div>
          {[pA, pB].map((p, k) => (
            <div key={k} style={{ font: `400 ${narrow ? 0.72 : 0.8}rem/1.5 var(--font-mono)`, whiteSpace: 'pre', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--ink)' }}>
              <span style={{ color: 'var(--ink-3)' }}>{`${String(p).padStart(5, ' ')} `}</span>
              {suffixLine(p)}
            </div>
          ))}
        </div>
        {top.length > 0 && (
          <div style={{ marginTop: '0.55rem', minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.25rem' }}>{en ? 'Longest repeats (tap one to inspect)' : 'Repeticiones más largas (toca una para verla)'}</div>
            <div style={{ display: 'grid', gap: '0.2rem' }}>
              {top.map((o) => (
                <button
                  key={o.r}
                  type="button"
                  onClick={() => setSel(o.r)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 4.6em) minmax(0, 3.6em) minmax(0, 1fr)',
                    gap: '0.5rem',
                    textAlign: 'left',
                    padding: '0.2rem 0.45rem',
                    borderRadius: 6,
                    border: `1px solid ${o.r === rA ? 'var(--viz-2)' : 'var(--line-strong)'}`,
                    background: o.r === rA ? 'color-mix(in srgb, var(--viz-2) 10%, transparent)' : 'transparent',
                    color: 'var(--ink)',
                    cursor: 'pointer',
                    font: '400 0.78rem var(--font-sans)',
                  }}
                >
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>{o.len} {en ? 'chars.' : 'car.'}</span>
                  <span style={{ color: 'var(--ink-3)' }}>×{o.count}</span>
                  <span style={{ font: '400 0.76rem var(--font-mono)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                    {Array.from(o.text.slice(0, 80)).map((c) => visible(c, true)).join('')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div style={{ marginTop: '0.55rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'Text: pale orange marks positions inside a repeat ≥ threshold; blue marks the two occurrences in the selected row' : 'El texto: en naranja suave, lo que cae dentro de alguna repetición ≥ umbral; en azul, las dos apariciones de la fila elegida'}</div>
        <pre
          style={{
            margin: '0.3rem 0 0',
            maxHeight: narrow ? 180 : 220,
            overflow: 'auto',
            padding: '0.5rem 0.6rem',
            borderRadius: 8,
            border: '1px solid var(--line-strong)',
            background: 'var(--surface)',
            font: `400 ${narrow ? 0.66 : 0.72}rem/1.45 var(--font-mono)`,
            color: 'var(--ink-2)',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-all',
          }}
        >
          {textSpans.map((s, k) => (
            <span
              key={k}
              style={
                s.c === 2
                  ? { background: 'color-mix(in srgb, var(--viz-1) 34%, transparent)', color: 'var(--ink)' }
                  : s.c === 1
                    ? { background: 'color-mix(in srgb, var(--viz-2) 20%, transparent)', color: 'var(--ink)' }
                    : undefined
              }
            >
              {s.s}
            </span>
          ))}
        </pre>
      </div>
    </Widget>
  );
}
