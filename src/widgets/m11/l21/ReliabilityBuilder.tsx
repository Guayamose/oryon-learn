import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Curve, FunctionGraph, Slider, Segmented, Toggle, Button, Readout, Legend, useNarrow, rng, num, type Vec2 } from '@/widgets/kit';
import {
  sigmoid,
  logit,
  sampleModel,
  uniformEdges,
  quantileEdges,
  binStats,
  eceOf,
  population,
  populationBinned,
  populationQuantileEdges,
  pctSorted,
  PlotText,
  RectXY,
  panelTitle,
  C_MODEL,
  C_GAP,
  C_TRUTH,
} from './lib';

/*
  Interactivo 1 de m11-l21: construye un diagrama de fiabilidad.
  Pregunta: ¿qué dice un diagrama de fiabilidad y cuánto hay que fiarse del ECE que se calcula con él?
  Modelo explícito (el de la lección): Z ~ N(−0.5, 1.5²), Y | Z ~ Bern(σ(Z)) y el modelo reporta p̂ = σ(γ Z + δ).
  El lector elige la distorsión (γ, δ), el número y el tipo de bins y el tamaño de muestra. Ve el diagrama con sus
  huecos, las bandas de consistencia (200 remuestras de Y* ~ Bern(p̂) bajo la hipótesis de calibración), el histograma
  de confianzas y, abajo, el ECE de la muestra frente al número de bins junto con el del modelo calibrado sobre la
  misma muestra (cuya calibración verdadera es 0) y el valor poblacional. Así descubre que el ECE estimado crece con
  los bins aunque el modelo sea perfecto, y que la versión agrupada en población nunca supera al error verdadero.
*/

type Kind = 'cal' | 'over' | 'under' | 'shift';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'cal', label: 'Calibrado' },
  { value: 'over', label: 'Sobreconfiado' },
  { value: 'under', label: 'Infraconfiado' },
  { value: 'shift', label: 'Desplazado' },
];
const NS = [100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const BMAX = 50;
const NBOOT = 200;
const HIST = 20;

const paramsOf = (k: Kind, g: number, d: number) => (k === 'cal' ? { gamma: 1, delta: 0 } : k === 'shift' ? { gamma: 1, delta: d } : { gamma: g, delta: 0 });

export default function ReliabilityBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [kind, setKind] = useState<Kind>('over');
  const [gOver, setGOver] = useState(2.5);
  const [gUnder, setGUnder] = useState(0.4);
  const [delta, setDelta] = useState(1);
  const [B, setB] = useState(10);
  const [strategy, setStrategy] = useState<'uniform' | 'quantile'>('uniform');
  const [nIdx, setNIdx] = useState(4);
  const [seed, setSeed] = useState(1);
  const [bands, setBands] = useState(true);

  const n = NS[nIdx];
  const { gamma, delta: dl } = paramsOf(kind, kind === 'over' ? gOver : gUnder, delta);

  const sample = useMemo(() => sampleModel(n, 1000 + seed), [n, seed]);
  const p = useMemo(() => {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = sigmoid(gamma * sample.z[i] + dl);
    return out;
  }, [sample, gamma, dl, n]);
  const pCal = useMemo(() => {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) out[i] = sigmoid(sample.z[i]);
    return out;
  }, [sample, n]);
  const sortedP = useMemo(() => Float64Array.from(p).sort(), [p]);
  const sortedCal = useMemo(() => Float64Array.from(pCal).sort(), [pCal]);

  const edgesFor = (b: number, sorted: Float64Array) => (strategy === 'uniform' ? uniformEdges(b) : quantileEdges(sorted, b));
  const edges = useMemo(() => edgesFor(B, sortedP), [B, sortedP, strategy]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => binStats(p, sample.y, edges), [p, sample, edges]);
  const est = eceOf(stats);
  const pop = useMemo(() => population(gamma, dl), [gamma, dl]);
  const popEdges = strategy === 'uniform' ? uniformEdges(B) : populationQuantileEdges(gamma, dl, B);
  const popBinned = useMemo(() => populationBinned(gamma, dl, popEdges), [gamma, dl, B, strategy]); // eslint-disable-line react-hooks/exhaustive-deps

  // bandas de consistencia: Y* ~ Bern(p̂) con los mismos p̂, 5 % y 95 % de la frecuencia por bin
  const band = useMemo(() => {
    if (!bands) return null;
    const R = rng(77 + seed);
    const Bn = edges.length - 1;
    const binIdx = new Int32Array(n);
    const cnt = new Float64Array(Bn);
    for (let i = 0; i < n; i++) {
      const s = stats.length;
      // reutiliza el binning: recorre los bordes una vez
      let lo = 0;
      let hi = s - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (p[i] <= edges[mid + 1]) hi = mid;
        else lo = mid + 1;
      }
      binIdx[i] = lo;
      cnt[lo]++;
    }
    const sims: number[][] = Array.from({ length: Bn }, () => []);
    const acc = new Float64Array(Bn);
    for (let r = 0; r < NBOOT; r++) {
      acc.fill(0);
      for (let i = 0; i < n; i++) if (R.uniform() < p[i]) acc[binIdx[i]]++;
      for (let b = 0; b < Bn; b++) if (cnt[b]) sims[b].push(acc[b] / cnt[b]);
    }
    return sims.map((s) => {
      if (!s.length) return null;
      s.sort((a, b) => a - b);
      return [pctSorted(s, 0.05), pctSorted(s, 0.95)] as Vec2;
    });
  }, [bands, p, edges, n, seed, stats.length]);

  // IC bootstrap (percentil, 90 %) del ECE remuestreando pares con los mismos bordes
  const ci = useMemo(() => {
    const R = rng(4242 + seed);
    const vals: number[] = [];
    const idx = new Int32Array(n);
    for (let r = 0; r < NBOOT; r++) {
      for (let i = 0; i < n; i++) idx[i] = Math.floor(R.uniform() * n);
      vals.push(eceOf(binStats(p, sample.y, edges, idx)).ece);
    }
    vals.sort((a, b) => a - b);
    return [pctSorted(vals, 0.05), pctSorted(vals, 0.95)];
  }, [p, sample, edges, n, seed]);

  // ECE frente al número de bins
  const curves = useMemo(() => {
    const model: Vec2[] = [];
    const cal: Vec2[] = [];
    const popc: Vec2[] = [];
    for (let b = 1; b <= BMAX; b++) {
      model.push([b, eceOf(binStats(p, sample.y, edgesFor(b, sortedP))).ece]);
      cal.push([b, eceOf(binStats(pCal, sample.y, edgesFor(b, sortedCal))).ece]);
      popc.push([b, populationBinned(gamma, dl, strategy === 'uniform' ? uniformEdges(b) : populationQuantileEdges(gamma, dl, b))]);
    }
    return { model, cal, popc };
  }, [p, pCal, sample, sortedP, sortedCal, strategy, gamma, dl]); // eslint-disable-line react-hooks/exhaustive-deps

  const hist = useMemo(() => {
    const h = new Array(HIST).fill(0);
    for (let i = 0; i < n; i++) h[Math.min(HIST - 1, Math.floor(p[i] * HIST))]++;
    return h;
  }, [p, n]);
  const hmax = Math.max(...hist);

  const empty = stats.filter((s) => !s.n).length;
  const yMaxE = Math.max(0.05, pop.ce1 * 1.25, ...curves.model.map((c) => c[1]), ...curves.cal.map((c) => c[1])) * 1.08;
  const nonEmpty = stats.filter((s) => s.n > 0);
  const pts: Vec2[] = nonEmpty.map((s) => [s.conf, s.freq]);
  const maxN = Math.max(...nonEmpty.map((s) => s.n));

  const reset = () => {
    setKind('over');
    setGOver(2.5);
    setGUnder(0.4);
    setDelta(1);
    setB(10);
    setStrategy('uniform');
    setNIdx(4);
    setSeed(1);
    setBands(true);
  };

  const tick = { fontWeight: 400, fontSize: 10.5, fill: 'var(--viz-text)' } as const;

  return (
    <Widget
      onReset={reset}
      hint={english ? "Choose the distortion and vary the number of bins and sample size. Compare sample ECE with the model’s true error, then select the calibrated model to see the ECE that appears even when there is no error to measure." : "Elige la distorsión y mueve el número de bins y el tamaño de muestra. Compara el ECE de la muestra con el error verdadero del modelo, y pon el modelo calibrado para ver cuánto ECE sale sin que haya nada que medir."}
      controls={
        <>
          <Segmented label={english ? "Model" : "Modelo"} options={english ? KINDS.map((item, i) => ({ ...item, label: ['Calibrated', 'Overconfident', 'Underconfident', 'Shifted'][i] })) : KINDS} value={kind} onChange={setKind} />
          {kind === 'over' && <Slider label={english ? "$\\gamma$ (log-odds slope)" : "$\\gamma$ (pendiente en log-odds)"} value={gOver} min={1} max={4} step={0.1} onChange={setGOver} format={(v) => num(v, 1)} />}
          {kind === 'under' && <Slider label={english ? "$\\gamma$ (log-odds slope)" : "$\\gamma$ (pendiente en log-odds)"} value={gUnder} min={0.15} max={1} step={0.05} onChange={setGUnder} format={(v) => num(v, 2)} />}
          {kind === 'shift' && <Slider label={english ? "$\\delta$ (log-odds shift)" : "$\\delta$ (desplazamiento en log-odds)"} value={delta} min={-2} max={2} step={0.1} onChange={setDelta} format={(v) => num(v, 1)} />}
          <Slider label={english ? "Number of bins $B$" : "Número de bins $B$"} value={B} min={2} max={BMAX} step={1} onChange={setB} format={(v) => String(v)} />
          <Segmented
            label="Bins"
            options={[
              { value: 'uniform', label: english ? 'Uniform' : 'Uniformes' },
              { value: 'quantile', label: english ? 'By quantile' : 'Por cuantiles' },
            ]}
            value={strategy}
            onChange={setStrategy}
          />
          <Slider label={english ? "Sample size $n$" : "Tamaño de muestra $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={setNIdx} format={(v) => NS[v].toLocaleString(english ? 'en-US' : 'es-ES')} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{english ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
          <Toggle label={english ? "Consistency bands" : "Bandas de consistencia"} checked={bands} onChange={setBands} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? "Sample ECE" : "ECE de la muestra"} value={num(est.ece, 3)} color={C_MODEL} emphasis />
          <Readout label={english ? "90% bootstrap CI" : "IC bootstrap del 90 %"} value={`[${num(ci[0], 3)}, ${num(ci[1], 3)}]`} />
          <Readout label={english ? "Population ECE with these bins" : "ECE en población con estos bins"} value={num(popBinned, 3)} />
          <Readout label={english ? "True calibration error" : "Error de calibración verdadero"} value={num(pop.ce1, 3)} color={C_TRUTH} emphasis />
          <Readout label={english ? "Sample MCE" : "MCE de la muestra"} value={num(est.mce, 3)} />
          <Readout label={english ? "Sample $\\mathrm{CE}_2$" : "$\\mathrm{CE}_2$ de la muestra"} value={num(est.ce2, 3)} />
          <Readout label={english ? "Corrected $\\mathrm{CE}_2$" : "$\\mathrm{CE}_2$ corregido"} value={num(est.ce2db, 3)} />
          <Readout label={english ? "True $\\mathrm{CE}_2$" : "$\\mathrm{CE}_2$ verdadero"} value={num(Math.sqrt(pop.ce2), 3)} color={C_TRUTH} />
          {empty > 0 && <Readout label={english ? "Empty bins" : "Bins vacíos"} value={String(empty)} />}
        </>
      }
    >
      <div style={panelTitle}>{english ? 'Reliability diagram' : 'Diagrama de fiabilidad'}</div>
      <div style={{ maxWidth: 460, margin: '0 auto' }}>
        <Plot x={[-0.09, 1.06]} y={[-0.09, 1.02]} equal grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 4, bottom: 4 }} ariaLabel={english ? "Reliability diagram: observed frequency versus mean confidence per bin" : "Diagrama de fiabilidad: frecuencia observada frente a confianza media por bin"}>
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => (
            <g key={v}>
              <Segment from={[v, 0]} to={[v, 1]} color="var(--viz-grid)" width={1} />
              <Segment from={[0, v]} to={[1, v]} color="var(--viz-grid)" width={1} />
              <PlotText at={[v, -0.045]} style={tick}>
                {num(v, 1)}
              </PlotText>
              <PlotText at={[-0.045, v]} style={tick}>
                {num(v, 1)}
              </PlotText>
            </g>
          ))}
          {strategy === 'quantile' &&
            edges.slice(1, -1).map((e, i) => <Segment key={`e${i}`} from={[e, 0]} to={[e, 0.035]} color="var(--ink-3)" width={1} />)}
          <Segment from={[0, 0]} to={[1, 1]} color="var(--ink-3)" width={1.25} />
          {band &&
            nonEmpty.map((s, k) => {
              const bi = stats.indexOf(s);
              const b = band[bi];
              return b ? <RectXY key={`b${k}`} x0={s.conf - 0.011} x1={s.conf + 0.011} y0={b[0]} y1={b[1]} fill="var(--ink-3)" opacity={0.28} /> : null;
            })}
          {kind !== 'cal' && <FunctionGraph f={(q) => sigmoid((logit(Math.min(1 - 1e-9, Math.max(1e-9, q))) - dl) / gamma)} domain={[0.001, 0.999]} color={C_TRUTH} width={1.5} dashed />}
          {nonEmpty.map((s, k) => (
            <Segment key={`g${k}`} from={[s.conf, s.conf]} to={[s.conf, s.freq]} color={C_GAP} width={2.5} opacity={0.85} />
          ))}
          <Curve points={pts} color={C_MODEL} width={1.5} opacity={0.6} />
          {nonEmpty.map((s, k) => (
            <PointMark key={`p${k}`} at={[s.conf, s.freq]} color={C_MODEL} r={r2size(s.n, maxN)} />
          ))}
        </Plot>
        <Plot x={[-0.09, 1.06]} y={[0, hmax * 1.05]} equal={false} height={54} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 4, top: 2, bottom: 2 }} ariaLabel={english ? "Confidence histogram" : "Histograma de confianzas"}>
          {hist.map((c, k) => (c ? <RectXY key={k} x0={k / HIST + 0.002} x1={(k + 1) / HIST - 0.002} y0={0} y1={c} fill={C_MODEL} opacity={0.45} /> : null))}
          <Segment from={[0, 0]} to={[1, 0]} color="var(--viz-axis)" width={1} />
        </Plot>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: english ? 'bin: (mean confidence, frequency)' : 'bin: (confianza media, frecuencia)', color: C_MODEL, kind: 'dot' },
            { label: english ? 'diagonal: perfect calibration' : 'diagonal: calibración perfecta', color: 'var(--ink-3)', kind: 'line' },
            { label: english ? 'gap to diagonal' : 'hueco hasta la diagonal', color: C_GAP, kind: 'line' },
            ...(kind !== 'cal' ? [{ label: english ? 'true model curve' : 'curva verdadera del modelo', color: C_TRUTH, kind: 'dash' as const }] : []),
            ...(bands ? [{ label: english ? 'consistency band (90%)' : 'banda de consistencia (90 %)', color: 'var(--ink-3)', kind: 'area' as const }] : []),
          ]}
        />
      </div>
      <div style={panelTitle}>{english ? 'Sample ECE versus number of bins' : 'ECE de esta muestra según el número de bins'}</div>
      <Plot x={[-3.5, BMAX + 1]} y={[-yMaxE * 0.14, yMaxE]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 4, right: 6, top: 6, bottom: 4 }} ariaLabel={english ? "ECE versus number of bins" : "ECE frente al número de bins"}>
        {[1, 10, 20, 30, 40, 50].map((b) => (
          <g key={b}>
            <Segment from={[b, 0]} to={[b, yMaxE]} color="var(--viz-grid)" width={1} />
            <PlotText at={[b, -yMaxE * 0.07]} style={tick}>
              {String(b)}
            </PlotText>
          </g>
        ))}
        {niceTicks(yMaxE).map((v) => (
          <g key={`y${v}`}>
            <Segment from={[1, v]} to={[BMAX, v]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-1.6, v]} style={tick}>
              {num(v, 2)}
            </PlotText>
          </g>
        ))}
        <Segment from={[1, 0]} to={[BMAX, 0]} color="var(--viz-axis)" width={1} />
        <Segment from={[1, pop.ce1]} to={[BMAX, pop.ce1]} color={C_TRUTH} width={1.5} dashed />
        <Curve points={curves.popc} color={C_TRUTH} width={2} />
        <Curve points={curves.cal} color="var(--viz-6)" width={1.75} />
        {kind !== 'cal' && <Curve points={curves.model} color={C_MODEL} width={2} />}
        <Segment from={[B, 0]} to={[B, yMaxE]} color="var(--ink-3)" width={1} dashed />
        <PointMark at={[B, est.ece]} color={C_MODEL} r={4.5} />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            ...(kind !== 'cal' ? [{ label: english ? 'sample ECE, chosen model' : 'ECE de la muestra, modelo elegido', color: C_MODEL, kind: 'line' as const }] : []),
            { label: english ? 'sample ECE, calibrated model (truth: 0)' : 'ECE de la muestra, modelo calibrado (verdad: 0)', color: 'var(--viz-6)', kind: 'line' },
            { label: english ? 'population ECE with $B$ bins' : 'ECE en población con $B$ bins', color: C_TRUTH, kind: 'line' },
            { label: english ? 'true error' : 'error verdadero', color: C_TRUTH, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}

function r2size(c: number, maxN: number) {
  return Math.round((2.5 + 4.5 * Math.sqrt(c / Math.max(1, maxN))) * 100) / 100;
}

function niceTicks(max: number) {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const m = raw / pow;
  const step = (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  const out: number[] = [];
  for (let v = step; v <= max * 0.98; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}
