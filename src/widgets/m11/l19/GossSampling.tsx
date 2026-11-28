import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, Button } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, rng, sigmoid, newtonGain, Frame, SvgText, scaleOf, linearTicks, panelTitle, pathOf } from './lib';

/*
  Interactivo 3 de m11-l19: GOSS, quedarse con lo informativo.
  Pregunta: ¿por qué conservar los gradientes grandes y reponderar una muestra de los pequeños estima mejor la
  ganancia de un corte que una muestra uniforme del mismo tamaño, y cuándo deja de ser así?
  Modelo explícito (descrito en el pie): 300 muestras con x ~ U(0, 1) y etiqueta y ~ Bern(σ(z*(x))),
  z*(x) = 10(x − 0.5) + 2.5 · 1[x > 0.7]. El modelo actual tiene margen F = γ · 10(x − 0.5): con γ = 0 predice 0.5
  para todos y con γ = 1 ya ha aprendido la pendiente pero no el escalón. Gradiente g = σ(F) − y y hessiana
  h = σ(F)(1 − σ(F)). La ganancia de Newton del corte x ≤ d, con λ = 1, se calcula con todos los datos (exacta) y con
  500 muestras de GOSS (las a·n de mayor |g| con peso 1 y b·n del resto, al azar sin reemplazo, con peso
  (1 − a)/b en g y en h) y de muestreo uniforme del mismo tamaño (a + b)·n con peso 1/(a + b).
*/

const N = 300;
const REPS = 500;
const LAM = 1;
const C_TOP = 'var(--viz-5)';
const C_SMP = 'var(--viz-2)';
const C_UNI = 'var(--viz-1)';

const BASE = (() => {
  const r = rng(23);
  return Array.from({ length: N }, () => {
    const x = r.uniform();
    const zs = 10 * (x - 0.5) + (x > 0.7 ? 2.5 : 0);
    return { x, y: r.uniform() < sigmoid(zs) ? 1 : 0 };
  });
})();

/** k índices distintos de `pool`, al azar (Fisher-Yates parcial). */
function pick(pool: number[], k: number, u: () => number) {
  const a = [...pool];
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(u() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

export default function GossSampling({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [a, setA] = useState(0.2);
  const [b, setB] = useState(0.1);
  const [gam, setGam] = useState(1);
  const [d, setD] = useState(0.7);
  const [seed, setSeed] = useState(1);

  const S = useMemo(() => {
    const g = BASE.map((s) => sigmoid(gam * 10 * (s.x - 0.5)) - s.y);
    const h = BASE.map((s) => {
      const p = sigmoid(gam * 10 * (s.x - 0.5));
      return p * (1 - p);
    });
    const order = BASE.map((_, i) => i).sort((i, j) => Math.abs(g[j]) - Math.abs(g[i]));
    return { g, h, order };
  }, [gam]);

  const nTop = Math.round(a * N);
  const nRand = Math.min(N - nTop, Math.round(b * N));
  const w = nRand > 0 ? (1 - a) / b : 0;
  const nUni = Math.min(N, nTop + nRand);

  const gainOf = (idx: number[], wt: (i: number) => number) => {
    let GL = 0;
    let HL = 0;
    let GR = 0;
    let HR = 0;
    for (const i of idx) {
      const ww = wt(i);
      if (BASE[i].x <= d) {
        GL += ww * S.g[i];
        HL += ww * S.h[i];
      } else {
        GR += ww * S.g[i];
        HR += ww * S.h[i];
      }
    }
    return { gain: newtonGain(GL, HL, GR, HR, LAM), GL };
  };

  const exact = useMemo(() => gainOf(BASE.map((_, i) => i), () => 1), [S, d]); // eslint-disable-line react-hooks/exhaustive-deps

  const sim = useMemo(() => {
    const r = rng(1000 + seed);
    const rest = S.order.slice(nTop);
    const top = S.order.slice(0, nTop);
    const all = BASE.map((_, i) => i);
    const goss: number[] = [];
    const uni: number[] = [];
    const glG: number[] = [];
    const glU: number[] = [];
    let shown: number[] = [];
    for (let k = 0; k < REPS; k++) {
      const smp = pick(rest, nRand, r.uniform);
      if (k === 0) shown = smp;
      const inTop = new Set(top);
      const eg = gainOf([...top, ...smp], (i) => (inTop.has(i) ? 1 : w));
      goss.push(eg.gain);
      glG.push(eg.GL);
      const us = pick(all, nUni, r.uniform);
      const eu = gainOf(us, () => N / Math.max(1, nUni));
      uni.push(eu.gain);
      glU.push(eu.GL);
    }
    const stats = (v: number[]) => {
      const m = v.reduce((s, x) => s + x, 0) / v.length;
      const sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
      return { m, sd };
    };
    return { goss, uni, sg: stats(goss), su: stats(uni), gG: stats(glG), gU: stats(glU), shown: new Set(shown), top: new Set(top) };
  }, [S, nTop, nRand, nUni, w, d, seed]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- geometría ----------
  const W = Math.max(260, wpx);
  const lw = narrow ? W : Math.floor((W - 16) * 0.5);
  const rw = narrow ? W : W - lw - 16;
  const H1 = narrow ? 230 : 270;
  const m1 = { l: 40, r: 10, t: 14, b: 32 };
  const sx1 = scaleOf(0, 1, m1.l, lw - m1.r);
  const sy1 = scaleOf(-1, 1, H1 - m1.b, m1.t);
  const gCut = nTop > 0 ? Math.abs(S.g[S.order[nTop - 1]]) : 1;

  const H2 = H1;
  const m2 = { l: 40, r: 10, t: 14, b: 32 };
  const all = [...sim.goss, ...sim.uni, exact.gain];
  const sorted = [...all].sort((p, q) => p - q);
  const hiV = Math.max(exact.gain * 2.2, sorted[Math.floor(0.985 * (sorted.length - 1))]);
  const loV = Math.min(0, sorted[0]);
  const NB = 34;
  const bw = (hiV - loV) / NB;
  const hist = (v: number[]) => {
    const c = new Array(NB).fill(0);
    for (const x of v) {
      const j = Math.floor((x - loV) / bw);
      if (j >= 0 && j < NB) c[j] += 1;
    }
    return c;
  };
  const fuera = all.filter((v) => v > hiV).length;
  const hg = hist(sim.goss);
  const hu = hist(sim.uni);
  const cmax = Math.max(...hg, ...hu, 1);
  const sx2 = scaleOf(loV, hiV, m2.l, rw - m2.r);
  const sy2 = scaleOf(0, cmax * 1.08, H2 - m2.b, m2.t);
  const step = (c: number[]) => pathOf(c.flatMap((v, j) => [[sx2(loV + j * bw), sy2(v)], [sx2(loV + (j + 1) * bw), sy2(v)]] as [number, number][]));

  const ratio = sim.su.sd > 0 ? sim.sg.sd / sim.su.sd : 1;
  const sumAbs = S.g.reduce((s, v) => s + Math.abs(v), 0);
  const topShare = sumAbs > 0 ? S.order.slice(0, nTop).reduce((s, i) => s + Math.abs(S.g[i]), 0) / sumAbs : 0;
  const msg =
    gam < 0.15
      ? (en ? `With the model near its initial state, all $|g_i|$ are similar (at $\\gamma = 0$ all are 0.5): the ${nTop} retained rows account for only ${pct(topShare, 0)} of $\\sum |g_i|$, and the remainder is sampled at a lower rate than uniform sampling. GOSS / uniform deviation: ${num(ratio, 2)}.` : `Con el modelo casi en su estado inicial, todos los $|g_i|$ se parecen (con $\\gamma = 0$ valen todos 0.5): las ${nTop} filas conservadas suman solo el ${pct(topShare, 0)} de $\\sum |g_i|$, y el resto se muestrea con una tasa menor que la del muestreo uniforme. Desviación de GOSS / uniforme: ${num(ratio, 2)}.`)
      : ratio < 0.9
        ? (en ? `The ${nTop} retained rows account for ${pct(topShare, 0)} of $\\sum |g_i|$: gradients are concentrated and GOSS reduces estimated-gain standard deviation to ${pct(ratio, 0)} of uniform sampling with the same row count.` : `Las ${nTop} filas conservadas suman el ${pct(topShare, 0)} de $\\sum |g_i|$: los gradientes están concentrados y GOSS reduce la desviación típica de la ganancia estimada a un ${pct(ratio, 0)} de la del muestreo uniforme con el mismo número de filas.`)
        : (en ? `The ${nTop} retained rows account for ${pct(topShare, 0)} of $\\sum |g_i|$, but that is not enough: GOSS does not clearly reduce deviation versus uniform sampling (ratio ${num(ratio, 2)}). Try a more advanced model or larger $a$.` : `Las ${nTop} filas conservadas suman el ${pct(topShare, 0)} de $\\sum |g_i|$, y no basta: GOSS no reduce claramente la desviación del muestreo uniforme (cociente ${num(ratio, 2)}). Prueba un modelo más avanzado o un $a$ mayor.`);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setA(0.2);
        setB(0.1);
        setGam(1);
        setD(0.7);
        setSeed(1);
      }}
      hint={en ? "Change $a$, $b$ and model progress. Compare histogram widths: they show error from estimating gain with a sample." : "Mueve $a$, $b$ y el avance del modelo. Compara la anchura de los dos histogramas: es el error de estimar la ganancia con una muestra."}
      controls={
        <>
          <Slider label={en ? "$a$: fraction with largest $|g|$ retained" : "$a$: fracción de mayor $|g|$ que se conserva"} value={a} min={0} max={0.5} step={0.01} onChange={setA} format={(v) => num(v, 2)} color={C_TOP} />
          <Slider label={en ? "$b$: fraction sampled from remainder" : "$b$: fracción muestreada del resto"} value={b} min={0.02} max={0.5} step={0.01} onChange={setB} format={(v) => num(v, 2)} color={C_SMP} />
          <Slider label={en ? "Model progress $\\gamma$" : "Avance del modelo $\\gamma$"} value={gam} min={0} max={1} step={0.05} onChange={setGam} format={(v) => num(v, 2)} />
          <Slider label={en ? "Split $x \\le d$" : "Corte $x \\le d$"} value={d} min={0.1} max={0.9} step={0.01} onChange={setD} format={(v) => num(v, 2)} color="var(--ink-2)" />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch' : 'Otra tanda de muestras'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Weight of small-gradient samples $(1-a)/b$" : "Peso de las muestras de gradiente pequeño $(1-a)/b$"} value={num(w, 2)} color={C_SMP} emphasis />
          <Readout label={en ? "Rows used per tree" : "Filas usadas por árbol"} value={`${nTop} + ${nRand} = ${nTop + nRand} ${en ? 'of' : 'de'} ${N} (${pct((nTop + nRand) / N, 0)})`} />
          <Readout label={en ? "Exact gain (all rows)" : "Ganancia exacta (todas las filas)"} value={num(exact.gain, 3)} />
          <Readout label={en ? "GOSS: mean ± deviation" : "GOSS: media ± desviación"} value={`${num(sim.sg.m, 3)} ± ${num(sim.sg.sd, 3)}`} color={C_TOP} />
          <Readout label={en ? "Uniform: mean ± deviation" : "Uniforme: media ± desviación"} value={`${num(sim.su.m, 3)} ± ${num(sim.su.sd, 3)}`} color={C_UNI} />
          <Readout label={en ? "Exact $G_L$ and GOSS mean" : "$G_L$ exacto y media de GOSS"} value={`${num(exact.GL, 2)}  /  ${num(sim.gG.m, 2)}`} />
          <Callout tone={ratio < 0.9 ? 'good' : 'warn'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Gradients $g_i$ and what GOSS does with each sample (one batch)" : "Gradientes $g_i$ y lo que GOSS hace con cada muestra (una tanda)"} />
          </div>
          <Frame width={lw} height={H1} m={m1} sx={sx1} sy={sy1} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(-1, 1, 4)} xLabel="x" ariaLabel={en ? "Gradients and GOSS selection" : "Gradientes y selección de GOSS"}>
            <rect x={sx1(0)} y={sy1(gCut)} width={sx1(1) - sx1(0)} height={Math.max(0, sy1(-gCut) - sy1(gCut))} fill="var(--ink-3)" opacity={0.09} />
            <line x1={sx1(d)} x2={sx1(d)} y1={sy1(1)} y2={sy1(-1)} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="6 4" />
            {BASE.map((s, i) => {
              const isTop = sim.top.has(i);
              const isSm = sim.shown.has(i);
              const cx = sx1(s.x);
              const cy = sy1(S.g[i]);
              if (isTop) return <circle key={i} cx={cx} cy={cy} r={3.6} fill={C_TOP} opacity={0.9} />;
              if (isSm) return <circle key={i} cx={cx} cy={cy} r={Math.round(Math.min(9, 2.4 + 0.5 * w) * 100) / 100} fill={C_SMP} opacity={0.75} />;
              return <circle key={i} cx={cx} cy={cy} r={2.3} fill="none" stroke="var(--ink-3)" strokeWidth={1} opacity={0.7} />;
            })}
            <SvgText x={sx1(d) + 4} y={sy1(1) + 12} size={10.5}>
              {`x ≤ ${num(d, 2)}`}
            </SvgText>
          </Frame>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            Ganancia estimada en {REPS} tandas frente a la exacta{fuera > 0 ? ` (${fuera} de ${2 * REPS} estimaciones quedan a la derecha del gráfico)` : ''}
          </div>
          <Frame width={rw} height={H2} m={m2} sx={sx2} sy={sy2} xTicks={linearTicks(loV, hiV, narrow ? 4 : 5)} yTicks={[]} grid={false} xLabel={en ? "split gain" : "ganancia del corte"} ariaLabel={en ? "Histograms of estimated gain" : "Histogramas de la ganancia estimada"}>
            <path d={`${step(hu)}`} fill="none" stroke={C_UNI} strokeWidth={2} />
            <path d={`${step(hg)}`} fill="none" stroke={C_TOP} strokeWidth={2.4} />
            <line x1={sx2(exact.gain)} x2={sx2(exact.gain)} y1={sy2(0)} y2={sy2(cmax * 1.08)} stroke="var(--ink)" strokeWidth={2} />
            <SvgText x={sx2(exact.gain) + 4} y={sy2(cmax * 1.08) + 12} size={10.5} color="var(--ink)">
              exacta
            </SvgText>
          </Frame>
        </div>
      </div>
      <Legend
        items={[
          { label: en ? "retained: top $a n$ by $|g|$ (weight 1)" : "conservadas: las $a n$ de mayor $|g|$ (peso 1)", color: C_TOP, kind: 'dot' },
          { label: en ? "sampled from remainder (weight $(1-a)/b$, size ∝ weight)" : "muestreadas del resto (peso $(1-a)/b$, tamaño ∝ peso)", color: C_SMP, kind: 'dot' },
          { label: en ? "discarded in this batch" : "descartadas en esta tanda", color: 'var(--ink-3)', kind: 'dot' },
          { label: en ? "GOSS histogram" : "histograma de GOSS", color: C_TOP, kind: 'line' },
          { label: en ? "uniform-sampling histogram" : "histograma del muestreo uniforme", color: C_UNI, kind: 'line' },
        ]}
      />
    </Widget>
  );
}
