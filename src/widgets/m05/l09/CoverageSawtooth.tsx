import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Legend, RichText, Callout } from '@/widgets/kit';
import {
  Frame,
  ReadRow,
  useNarrow,
  useWidth,
  panelTitle,
  scaleOf,
  linearTicks,
  linePath,
  f2,
  pctf,
  ivl,
  intervalTable,
  coverageCurves,
  METHODS,
  METHOD_LABEL,
  METHOD_COLOR,
  type Method,
} from './lib';

/*
  Interactivo 2 de m05-l09: la cobertura en dientes de sierra.
  Pregunta: ¿cuánto cubre de verdad cada intervalo para una proporción, según el valor desconocido de p?
  Arriba, la cobertura EXACTA (suma de la masa binomial de las x cuyo intervalo contiene a p, sin simulación) de
  Wald, Wilson, Agresti-Coull y Clopper-Pearson al 95 %, en función de p, para un n elegido. Abajo, los cuatro
  intervalos para un número de éxitos x que el lector elige, con el valor p marcado: el intervalo se atenúa si no lo
  contiene. Lecturas: cobertura en el p marcado, mínima y media en el rango y fracción de p por debajo del 93 %.
  El lector descubre que Wald se hunde cerca de 0 incluso con n grande, que Wilson y Agresti-Coull oscilan alrededor
  del 95 % y que Clopper-Pearson nunca baja del nivel (es conservador).
*/

const NS = [10, 20, 30, 50, 100, 200, 500, 1000];
const GRID = 1600;
const ALPHA = 0.05;

type RangeKey = 'half' | 'tenth';
const RANGES: Record<RangeKey, [number, number]> = { half: [0.0005, 0.5], tenth: [0.0002, 0.1] };

const tableCache = new Map<number, ReturnType<typeof intervalTable>>();
const getTable = (n: number) => {
  let t = tableCache.get(n);
  if (!t) {
    t = intervalTable(n, ALPHA);
    tableCache.set(n, t);
  }
  return t;
};

export default function CoverageSawtooth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [nIdx, setNIdx] = useState(3);
  const [range, setRange] = useState<RangeKey>('half');
  const [zoom, setZoom] = useState(true);
  const [on, setOn] = useState<Record<Method, boolean>>({ wald: true, wilson: true, ac: false, cp: true });
  const [pm, setPm] = useState(0.03);
  const [xObs, setXObs] = useState(3);
  const [ref, w] = useWidth<HTMLDivElement>(620, 280);

  const n = NS[nIdx];
  const [pLo, pHi] = RANGES[range];
  const pMark = Math.min(pHi, Math.max(pLo, pm));
  const x = Math.min(n, xObs);

  const table = useMemo(() => getTable(n), [n]);
  const { ps, cov } = useMemo(() => {
    const ps = new Float64Array(GRID);
    for (let i = 0; i < GRID; i++) ps[i] = pLo + ((pHi - pLo) * i) / (GRID - 1);
    return { ps, cov: coverageCurves(n, ps, table) };
  }, [n, table, pLo, pHi]);
  const atMark = useMemo(() => coverageCurves(n, [pMark], table), [n, table, pMark]);

  const stats = useMemo(() => {
    const out = {} as Record<Method, { min: number; mean: number; low: number }>;
    for (const m of METHODS) {
      let mn = 1;
      let sum = 0;
      let low = 0;
      for (let i = 0; i < GRID; i++) {
        const c = cov[m][i];
        if (c < mn) mn = c;
        sum += c;
        if (c < 0.93) low++;
      }
      out[m] = { min: mn, mean: sum / GRID, low: low / GRID };
    }
    return out;
  }, [cov]);

  const h1 = narrow ? 240 : 290;
  const m1 = { l: 44, r: 12, t: 16, b: 36 };
  const y0 = zoom ? 0.8 : 0;
  const sx = scaleOf(pLo, pHi, m1.l, w - m1.r);
  const sy = scaleOf(y0, 1, h1 - m1.b, m1.t);
  const xTicks = linearTicks(0, pHi, narrow ? 4 : 5).map((t) => ({ ...t, label: t.label }));
  const yTicks = (zoom ? [0.8, 0.85, 0.9, 0.95, 1] : [0, 0.2, 0.4, 0.6, 0.8, 0.95, 1]).map((v) => ({ v, label: `${Math.round(v * 100)}` }));

  // bandas de intervalos para el x observado
  const h2 = 130;
  const m2 = { l: 44, r: 12, t: 10, b: 34 };
  const ivs = METHODS.map((m) => ({ m, lo: table[m].lo[x], hi: table[m].hi[x] }));
  const maxHi = Math.max(...ivs.map((v) => v.hi), x / n);
  const xMax2 = Math.min(1, Math.max(0.1, Math.ceil((maxHi * 1.12) * 20) / 20));
  const sx2 = scaleOf(0, xMax2, m2.l, w - m2.r);
  const rowY = (i: number) => m2.t + 10 + i * ((h2 - m2.t - m2.b - 14) / 3);
  const xTicks2 = linearTicks(0, xMax2, narrow ? 4 : 6);

  const reset = () => {
    setNIdx(3);
    setRange('half');
    setZoom(true);
    setOn({ wald: true, wilson: true, ac: false, cp: true });
    setPm(0.03);
    setXObs(3);
  };

  const wald = stats.wald;
  const status =
    wald.min < 0.5
      ? { tone: 'warn' as const, text: en ? `Wald coverage falls to ${pctf(wald.min)} for some $p$ in the range and below 93% for ${pctf(wald.low, 0)} of $p$ values. Clopper-Pearson stays at or above ${pctf(stats.cp.min)}.` : `Wald llega a cubrir solo el ${pctf(wald.min)} para algún $p$ del rango y baja del 93 % en el ${pctf(wald.low, 0)} de los valores de $p$ del rango. Clopper-Pearson no baja del ${pctf(stats.cp.min)}.` }
      : { tone: 'info' as const, text: en ? `With $n = ${n}$, coverage falls below 93% for ${pctf(wald.low, 0)} of $p$ values with Wald, ${pctf(stats.wilson.low, 0)} with Wilson, and ${pctf(stats.cp.low, 0)} with Clopper-Pearson.` : `Con $n = ${n}$, Wald baja del 93 % en el ${pctf(wald.low, 0)} de los valores de $p$ del rango, Wilson en el ${pctf(stats.wilson.low, 0)} y Clopper-Pearson en el ${pctf(stats.cp.low, 0)}.` };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Start with $n = 50$ and reduce the $p$ range to $[0, 0.1]$. Raise $n$ to 1000: Wald still drops near 0, and Wilson's sawtooth narrows but does not disappear. Switch the scale to 0–100% to see Wald's full drop, and move $p$ to see which intervals contain it." : "Empieza con $n = 50$ y baja el rango de $p$ a $[0, 0.1]$. Sube $n$ a 1000: Wald sigue hundiéndose cerca de 0, y la sierra de Wilson se estrecha pero no desaparece. Pasa la escala a «0 a 100 %» para ver la caída entera de Wald y mueve $p$ para ver quién lo contiene."}
      controls={
        <>
          <Slider label={en ? "Sample size $n$" : "Tamaño muestral $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Segmented label={en ? "Range of $p$" : "Rango de $p$"} value={range} options={[{ value: 'half', label: en ? '0 to 0.5' : '0 a 0.5' }, { value: 'tenth', label: en ? '0 to 0.1' : '0 a 0.1' }]} onChange={(v) => setRange(v)} />
          <Segmented label={en ? "Vertical scale" : "Escala vertical"} value={zoom ? 'z' : 'f'} options={[{ value: 'z', label: en ? '80 to 100%' : '80 a 100 %' }, { value: 'f', label: en ? '0 to 100%' : '0 a 100 %' }]} onChange={(v) => setZoom(v === 'z')} />
          <Slider label={en ? "Marked value of $p$" : "Valor marcado de $p$"} value={pMark} min={pLo} max={pHi} step={range === 'half' ? 0.0005 : 0.0002} onChange={setPm} format={(v) => f2(v, range === 'half' ? 3 : 4)} />
          <Slider label={en ? "Observed successes $x$ (below)" : "Éxitos observados $x$ (abajo)"} value={x} min={0} max={n} step={1} onChange={(v) => setXObs(Math.round(v))} format={(v) => en ? `${Math.round(v)} of ${n}` : `${Math.round(v)} de ${n}`} />
          {METHODS.map((m) => (
            <Toggle key={m} label={METHOD_LABEL[m]} checked={on[m]} color={METHOD_COLOR[m]} onChange={(v) => setOn({ ...on, [m]: v })} />
          ))}
        </>
      }
      readouts={
        <>
          {METHODS.map((m) => (
            <ReadRow key={m} label={METHOD_LABEL[m]} color={METHOD_COLOR[m]} value={en ? `at p: ${pctf(atMark[m][0])} · min ${pctf(stats[m].min)} · mean ${pctf(stats[m].mean)}` : `en p: ${pctf(atMark[m][0])} · mín ${pctf(stats[m].min)} · media ${pctf(stats[m].mean)}`} />
          ))}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Exact 95% coverage versus $p$, with $n = ${n}$ (values show coverage at marked $p$, minimum and mean over the range)` : `Cobertura exacta al 95 % en función de $p$, con $n = ${n}$ (cada valor se lee: en el $p$ marcado, mínima en el rango, media en el rango)`} />
      </div>
      <div ref={ref} style={{ minWidth: 0 }}>
        <Frame width={w} height={h1} m={m1} sx={sx} sy={sy} xTicks={xTicks} yTicks={yTicks} xLabel={en ? "true proportion p" : "proporción verdadera p"} yLabel={en ? "coverage (%)" : "cobertura (%)"} ariaLabel={en ? "Exact coverage of Wald, Wilson, Agresti-Coull and Clopper-Pearson intervals versus p" : "Cobertura exacta de los intervalos de Wald, Wilson, Agresti-Coull y Clopper-Pearson en función de p"}>
          <line x1={m1.l} x2={w - m1.r} y1={sy(0.95)} y2={sy(0.95)} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth={1.4} />
          {METHODS.filter((m) => on[m]).map((m) => (
            <path key={m} d={linePath(ps, cov[m], sx, sy)} fill="none" stroke={METHOD_COLOR[m]} strokeWidth={1.5} strokeLinejoin="round" opacity={0.95} />
          ))}
          <line x1={sx(pMark)} x2={sx(pMark)} y1={m1.t} y2={h1 - m1.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
          {METHODS.filter((m) => on[m]).map((m) => (
            <circle key={m} cx={sx(pMark)} cy={sy(Math.max(y0, atMark[m][0]))} r={3.6} fill={METHOD_COLOR[m]} stroke="var(--viz-surface)" strokeWidth={1.2} />
          ))}
        </Frame>
      </div>
      <div style={{ ...panelTitle, marginTop: '0.35rem' }}>
        <RichText text={en ? `The four intervals for $x = ${x}$ of $n = ${n}$ ($\\hat p = ${f2(x / n, 3)}$); dimmed if they do not contain the marked $p$` : `Los cuatro intervalos para $x = ${x}$ de $n = ${n}$ ($\\hat p = ${f2(x / n, 3)}$); se atenúan si no contienen el $p$ marcado`} />
      </div>
      <Frame width={w} height={h2} m={m2} sx={sx2} sy={(v) => v} xTicks={xTicks2} yTicks={[]} xLabel="p" ariaLabel={en ? "The four confidence intervals for the selected number of successes" : "Los cuatro intervalos de confianza para el número de éxitos elegido"}>
        {ivs.map((v, i) => {
          const covers = v.lo <= pMark && pMark <= v.hi;
          const y = rowY(i);
          return (
            <g key={v.m} opacity={on[v.m] ? (covers ? 1 : 0.35) : 0.12}>
              <line x1={sx2(v.lo)} x2={sx2(v.hi)} y1={y} y2={y} stroke={METHOD_COLOR[v.m]} strokeWidth={6} strokeLinecap="round" />
              {v.hi - v.lo < 1e-9 && <circle cx={sx2(v.lo)} cy={y} r={4.5} fill={METHOD_COLOR[v.m]} />}
            </g>
          );
        })}
        <line x1={sx2(x / n)} x2={sx2(x / n)} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink-3)" strokeWidth={1.2} />
        <line x1={sx2(Math.min(pMark, xMax2))} x2={sx2(Math.min(pMark, xMax2))} y1={m2.t} y2={h2 - m2.b} stroke="var(--ink)" strokeWidth={1.2} strokeDasharray="2 3" />
      </Frame>
      <div style={{ ...panelTitle, fontWeight: 400, marginTop: '0.2rem' }}>
        <RichText text={ivs.map((v) => `${METHOD_LABEL[v.m]} ${ivl(v.lo, v.hi, 3)}`).join(' · ')} />
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'nominal level 95%' : 'nivel nominal 95 %', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'marked value of p' : 'valor marcado de p', color: 'var(--ink)', kind: 'line' },
            { label: en ? 'estimate $\\hat p = x/n$' : 'estimación $\\hat p = x/n$', color: 'var(--ink-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
