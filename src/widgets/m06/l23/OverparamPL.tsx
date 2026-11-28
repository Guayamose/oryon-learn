import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Segmented, Button, Readout, Callout, Legend, RichText, rng, useNarrow, type Vec2 } from '@/widgets/kit';
import { AxesGrid, PlotText, decadeTicks, niceTicks, linspace, num, sci, eigSymValues, useMounted } from './lib';

/*
  Interactivo 4 de m06-l23 (diseño: overparam-pl-demo): sobreparametrizar ayuda a optimizar.
  Pregunta: ¿por qué una red más ancha se entrena más fácil sobre los mismos datos?
  Red f(x) = m^{-1/2} Σ_j a_j tanh(w_j x + b_j) con 3m parámetros, n = 8 datos, pérdida L = (1/2n)‖f − y‖².
  Se entrenan a la vez las siete anchuras (misma semilla) con GD (η = 1.5) o con SGD de un ejemplo (η = 1). Para la anchura
  elegida se dibuja la constante PL estimada a lo largo de la trayectoria, ½‖∇L‖²/L, y su cota inferior λ_min(K), con
  K = JJᵀ/n el núcleo tangente: ‖∇L‖² ≥ 2 λ_min(K) L. Con m pequeño, K es singular (o casi), la constante se hunde y la
  pérdida se estanca; con m grande, λ_min(K) se mantiene lejos de 0 y la pérdida cae en línea recta en escala log.
*/

const N = 8;
const XS = linspace(-1, 1, N);
const YS = (() => {
  const R = rng(3);
  return XS.map((x) => Math.sin(3 * x) + 0.4 * R.normal());
})();
const WIDTHS = ['1', '2', '4', '8', '16', '64', '256'] as const;
type WStr = (typeof WIDTHS)[number];
type Algo = 'gd' | 'sgd';
const EVERY = 20;
const COLORS: Record<WStr, string> = { '1': 'var(--viz-8)', '2': 'var(--viz-2)', '4': 'var(--viz-6)', '8': 'var(--viz-4)', '16': 'var(--viz-3)', '64': 'var(--viz-7)', '256': 'var(--viz-1)' };
const FLOOR = 1e-16;
/** 6.3 × 10⁻³ en TeX */
const texSci = (x: number) => {
  if (!(x > 0)) return '0';
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return String.raw`${m.toFixed(1)}\times 10^{${e}}`;
};

interface Run {
  loss: number[];
  /** cada EVERY iteraciones: [k, ½‖∇L‖²/L, λ_min(K)] */
  pl: [number, number, number][];
  params0: number[][];
  params: number[][];
}

function predict(p: number[][], x: number): number {
  const [w, b, a] = p;
  const m = w.length;
  let s = 0;
  for (let j = 0; j < m; j++) s += a[j] * Math.tanh(w[j] * x + b[j]);
  return s / Math.sqrt(m);
}

function train(m: number, seed: number, algo: Algo, T: number): Run {
  const R = rng(seed * 7919 + m);
  const w = Array.from({ length: m }, () => 8 * R.normal());
  const b = Array.from({ length: m }, () => 8 * (2 * R.uniform() - 1));
  const a = Array.from({ length: m }, () => R.normal());
  const params0 = [w.slice(), b.slice(), a.slice()];
  const s = 1 / Math.sqrt(m);
  const eta = algo === 'gd' ? 1.5 : 1.0;
  const loss: number[] = [];
  const pl: [number, number, number][] = [];
  const H = Array.from({ length: N }, () => new Float64Array(m));
  const r = new Float64Array(N);
  const gw = new Float64Array(m);
  const gb = new Float64Array(m);
  const ga = new Float64Array(m);
  let dead = false;
  for (let k = 0; k <= T; k++) {
    let L = 0;
    for (let i = 0; i < N; i++) {
      let f = 0;
      const Hi = H[i];
      for (let j = 0; j < m; j++) {
        Hi[j] = Math.tanh(w[j] * XS[i] + b[j]);
        f += a[j] * Hi[j];
      }
      r[i] = s * f - YS[i];
      L += r[i] * r[i];
    }
    L /= 2 * N;
    if (!Number.isFinite(L) || dead) {
      dead = true;
      loss.push(NaN);
      continue;
    }
    loss.push(L);
    const wantPL = k % EVERY === 0;
    if (algo === 'gd' || wantPL) {
      gw.fill(0);
      gb.fill(0);
      ga.fill(0);
      for (let i = 0; i < N; i++) {
        const Hi = H[i];
        for (let j = 0; j < m; j++) {
          const d = s * (1 - Hi[j] * Hi[j]) * a[j] * r[i];
          gw[j] += (d * XS[i]) / N;
          gb[j] += d / N;
          ga[j] += (s * Hi[j] * r[i]) / N;
        }
      }
    }
    if (wantPL) {
      let g2 = 0;
      for (let j = 0; j < m; j++) g2 += gw[j] * gw[j] + gb[j] * gb[j] + ga[j] * ga[j];
      // núcleo tangente K = J Jᵀ / n
      const K: number[][] = Array.from({ length: N }, () => new Array(N).fill(0));
      for (let i = 0; i < N; i++) {
        for (let l = i; l < N; l++) {
          let acc = 0;
          for (let j = 0; j < m; j++) {
            const di = s * (1 - H[i][j] * H[i][j]) * a[j];
            const dl = s * (1 - H[l][j] * H[l][j]) * a[j];
            acc += di * dl * (XS[i] * XS[l] + 1) + s * s * H[i][j] * H[l][j];
          }
          K[i][l] = acc / N;
          K[l][i] = acc / N;
        }
      }
      const lmin = Math.max(eigSymValues(K)[0], 0);
      pl.push([k, L > FLOOR ? g2 / (2 * L) : NaN, lmin]);
    }
    if (k === T) break;
    if (algo === 'gd') {
      for (let j = 0; j < m; j++) {
        w[j] -= eta * gw[j];
        b[j] -= eta * gb[j];
        a[j] -= eta * ga[j];
      }
    } else {
      const i = Math.floor(R.uniform() * N);
      const Hi = H[i];
      for (let j = 0; j < m; j++) {
        const d = s * (1 - Hi[j] * Hi[j]) * a[j] * r[i];
        const da = s * Hi[j] * r[i];
        w[j] -= eta * d * XS[i];
        b[j] -= eta * d;
        a[j] -= eta * da;
      }
    }
  }
  return { loss, pl, params0, params: [w, b, a] };
}

export default function OverparamPL({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [width, setWidth] = useState<WStr>('64');
  const [algo, setAlgo] = useState<Algo>('gd');
  const [seed, setSeed] = useState(0);
  const T = algo === 'gd' ? 2000 : 4000;

  const runs = useMemo(() => {
    if (!mounted) return null;
    const out = {} as Record<WStr, Run>;
    for (const wd of WIDTHS) out[wd] = train(Number(wd), seed, algo, T);
    return out;
  }, [mounted, seed, algo, T]);

  const run = runs?.[width];
  const m = Number(width);
  const lossEnd = run ? run.loss[run.loss.length - 1] : NaN;
  const lminTraj = run ? Math.min(...run.pl.map((p) => p[2])) : NaN;
  const muTraj = run ? Math.min(...run.pl.map((p) => p[1]).filter(Number.isFinite)) : NaN;

  // pendiente observada: ajuste de log10 L en la segunda mitad (si la pérdida sigue bajando)
  const rate = useMemo(() => {
    if (!run) return NaN;
    const ks: number[] = [];
    const ls: number[] = [];
    for (let k = Math.floor(T / 2); k <= T; k += 10) {
      const v = run.loss[k];
      if (Number.isFinite(v) && v > 1e-14) {
        ks.push(k);
        ls.push(Math.log(v));
      }
    }
    if (ks.length < 10) return NaN;
    const mk = ks.reduce((s, v) => s + v, 0) / ks.length;
    const ml = ls.reduce((s, v) => s + v, 0) / ls.length;
    let sxy = 0;
    let sxx = 0;
    ks.forEach((k, i) => {
      sxy += (k - mk) * (ls[i] - ml);
      sxx += (k - mk) ** 2;
    });
    return Math.exp(sxy / sxx);
  }, [run, T]);

  const lo = -16;
  const hi = 1;
  const lossPts = (r: Run) => {
    const pts: Vec2[] = [];
    for (let k = 0; k < r.loss.length; k += 4) {
      const v = r.loss[k];
      if (!Number.isFinite(v)) break;
      pts.push([k, Math.max(Math.log10(Math.max(v, FLOOR)), lo)]);
    }
    return pts;
  };

  const plLo = -8;
  const plHi = 0.5;
  const plPts = (idx: 1 | 2) => (run ? run.pl.filter((p) => Number.isFinite(p[idx])).map((p) => [p[0], Math.max(Math.log10(Math.max(p[idx], 1e-12)), plLo)] as Vec2) : []);

  const overP = 3 * m >= N;
  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (en) {
  if (run) {
    if (lossEnd < 1e-8) {
      tone = 'good';
      msg = `With ${3 * m} parameters for ${N} data points, $\\lambda_{\\min}(\\mat{K})$ never drops below $${texSci(lminTraj)}$ along the trajectory: the PL condition holds with that constant and the loss falls in a straight line (factor $${num(rate, 4)}$ per step).`;
    } else if (!overP) {
      tone = 'warn';
      msg = `With ${3 * m} parameters and ${N} data points, $\\mat{K} = \\mat{J}\\mat{J}\\T/n$ has rank at most ${3 * m} $< ${N}$: it is singular, no PL constant exists and GD stalls at positive loss.`;
    } else {
      tone = 'warn';
      msg = `There are more parameters than data points, but $\\lambda_{\\min}(\\mat{K})$ reaches $${texSci(lminTraj)}$: counting parameters is not enough; the tangent kernel must stay well conditioned along the path.`;
    }
    if (algo === 'sgd' && lossEnd < 1e-8) msg += ' The same holds for constant-step SGD: in the interpolation regime gradient noise vanishes at the solution.';
    if (algo === 'sgd' && lossEnd >= 1e-8 && !overP) msg += ' Constant-step SGD also keeps bouncing: without interpolation, noise does not vanish.';
  }
  } else {
  if (run) {
    if (lossEnd < 1e-8) {
      tone = 'good';
      msg = `Con ${3 * m} parámetros para ${N} datos, $\\lambda_{\\min}(\\mat{K})$ no baja de $${texSci(lminTraj)}$ en toda la trayectoria: la condición PL se cumple con esa constante y la pérdida cae en línea recta (factor $${num(rate, 4)}$ por paso).`;
    } else if (!overP) {
      tone = 'warn';
      msg = `Con ${3 * m} parámetros y ${N} datos, $\\mat{K} = \\mat{J}\\mat{J}\\T/n$ tiene rango como mucho ${3 * m} $< ${N}$: es singular, no hay constante PL y GD se estanca en una pérdida positiva.`;
    } else {
      tone = 'warn';
      msg = `Hay más parámetros que datos, pero $\\lambda_{\\min}(\\mat{K})$ llega a $${texSci(lminTraj)}$: contar parámetros no basta, hace falta que el núcleo tangente esté bien condicionado a lo largo del camino.`;
    }
    if (algo === 'sgd' && lossEnd < 1e-8) msg += ' Con SGD y paso constante también: en el régimen de interpolación el ruido del gradiente se anula en la solución.';
    if (algo === 'sgd' && lossEnd >= 1e-8 && !overP) msg += ' SGD con paso constante, además, se queda rebotando: sin interpolación, el ruido no se apaga.';
  }
  }

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setWidth('64');
        setAlgo('gd');
        setSeed(0);
      }}
      hint={en ? "All seven widths train on the same 8 data points. Choose one to see its fit and PL constant during training; switch to SGD or try another initialization." : "Las siete anchuras se entrenan sobre los mismos 8 datos. Elige una para ver su ajuste y su constante PL a lo largo del entrenamiento; cambia a SGD o prueba otra inicialización."}
      controls={
        <>
          <Segmented<WStr> label={en ? "Width m (hidden neurons)" : "Anchura m (neuronas ocultas)"} value={width} onChange={setWidth} options={WIDTHS.map((v) => ({ value: v, label: v }))} />
          <Segmented<Algo> label={en ? "Algorithm" : "Algoritmo"} value={algo} onChange={setAlgo} options={[{ value: 'gd', label: 'GD (η = 1.5)' }, { value: 'sgd', label: en ? 'SGD, one example (η = 1)' : 'SGD, un ejemplo (η = 1)' }]} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another initialization' : 'Otra inicialización'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "parameters / data points" : "parámetros / datos"} value={`${3 * m} / ${N}`} color={COLORS[width]} emphasis />
          <Readout label={en ? "final loss" : "pérdida final"} value={Number.isFinite(lossEnd) ? sci(lossEnd, 1) : (en ? 'n/a' : 'n/d')} color={COLORS[width]} emphasis />
          <Readout label={en ? "observed per-step factor (second half)" : "factor por paso observado (2.ª mitad)"} value={Number.isFinite(rate) ? num(rate, 4) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? "min. λ_min(K) along trajectory" : "mín. de λ_min(K) en la trayectoria"} value={Number.isFinite(lminTraj) ? sci(lminTraj, 1) : (en ? 'n/a' : 'n/d')} />
          <Readout label={en ? "min. observed ½‖∇L‖²/L" : "mín. de ½‖∇L‖²/L observado"} value={Number.isFinite(muTraj) ? sci(muTraj, 1) : (en ? 'n/a' : 'n/d')} />
          {algo === 'gd' && Number.isFinite(lminTraj) && lminTraj > 1e-6 && <Readout label={en ? "bound 1 − ημ with μ = min λ_min(K) (if η ≤ 1/β)" : "cota 1 − ημ con μ = mín λ_min(K) (si η ≤ 1/β)"} value={num(1 - 1.5 * lminTraj, 4)} color="var(--ink-2)" />}
          {msg && (
            <Callout tone={tone}>
              <RichText text={msg} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={en ? "Training loss $L(\\vb{w}_k)$ (log scale) for each width" : "Pérdida de entrenamiento $L(\\vb{w}_k)$ (escala log) para cada anchura"} />
          </div>
          <Plot x={[0, T]} y={[lo, hi]} equal={false} height={narrow ? 210 : 250} grid={false} axes={false} ticks={false} margin={{ left: 44, right: 10, top: 8, bottom: 30 }} ariaLabel={en ? "Training loss curves for several widths" : "Curvas de pérdida de entrenamiento para varias anchuras"}>
            <AxesGrid xTicks={niceTicks(0, T, narrow ? 4 : 5)} yTicks={decadeTicks(lo, hi, 6)} xLabel={en ? "iteration k" : "iteración k"} />
            {runs &&
              WIDTHS.filter((wd) => wd !== width).map((wd) => <Curve key={wd} points={lossPts(runs[wd])} color={COLORS[wd]} width={1.4} opacity={0.45} />)}
            {run && <Curve points={lossPts(run)} color={COLORS[width]} width={3} />}
            {runs &&
              (() => {
                // etiquetas al final de las curvas que no han llegado al suelo, separadas al menos 0.9 décadas
                const labs = WIDTHS.map((wd) => {
                  const p = lossPts(runs[wd]);
                  const last = p[p.length - 1];
                  return { wd, y: last ? last[1] : lo };
                })
                  .filter((l) => l.y > lo + 0.5)
                  .sort((a, b) => b.y - a.y);
                for (let i = 1; i < labs.length; i++) if (labs[i - 1].y - labs[i].y < 1.3) labs[i].y = labs[i - 1].y - 1.3;
                return labs.map((l) => (
                  <PlotText key={l.wd} at={[T, l.y]} anchor="end" offset={[-6, -8]} style={{ fill: COLORS[l.wd], fontSize: 10, fontWeight: l.wd === width ? 700 : 500 }}>{`m = ${l.wd}`}</PlotText>
                ));
              })()}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.15rem 0.25rem' }}>
            <RichText text={`${en ? 'Data and width' : 'Datos y red de anchura'} ${width}${en ? ' network: initial and final' : ': inicial y final'}`} />
          </div>
          <Plot x={[-1.15, 1.15]} y={[-2, 2]} equal={false} height={narrow ? 180 : 250} grid={false} axes={false} ticks={false} margin={{ left: 30, right: 8, top: 8, bottom: 26 }} ariaLabel={en ? "Training data and network function" : "Datos de entrenamiento y función de la red"}>
            <AxesGrid xTicks={niceTicks(-1, 1, 4)} yTicks={niceTicks(-2, 2, 4)} />
            {run && <Curve points={linspace(-1.15, 1.15, 160).map((x) => [x, Math.max(-2.5, Math.min(2.5, predict(run.params0, x)))] as Vec2)} color={COLORS[width]} width={1.5} dashed opacity={0.6} />}
            {run && <Curve points={linspace(-1.15, 1.15, 220).map((x) => [x, Math.max(-2.5, Math.min(2.5, predict(run.params, x)))] as Vec2)} color={COLORS[width]} width={2.6} />}
            {XS.map((x, i) => (
              <PointMark key={i} at={[x, YS[i]]} color="var(--ink)" r={4} />
            ))}
          </Plot>
        </div>
      </div>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.15rem 0.25rem' }}>
        <RichText text={(en ? String.raw`PL constant during training: estimated $\tfrac12\norm{\grad L}^2/L$ and its bound $\lambda_{\min}(\mat{K})$ (log scale)` : String.raw`Constante PL a lo largo del entrenamiento: estimada, $\tfrac12\norm{\grad L}^2/L$, y su cota $\lambda_{\min}(\mat{K})$ (escala log)`)} />
      </div>
      <Plot x={[0, T]} y={[plLo, plHi]} equal={false} height={narrow ? 130 : 150} grid={false} axes={false} ticks={false} margin={{ left: 44, right: 10, top: 8, bottom: 30 }} ariaLabel={en ? "PL constant estimate along the trajectory" : "Estimación de la constante PL a lo largo de la trayectoria"}>
        <AxesGrid xTicks={niceTicks(0, T, narrow ? 4 : 6)} yTicks={decadeTicks(plLo, plHi, 5)} xLabel={en ? "iteration k" : "iteración k"} />
        <Curve points={plPts(1)} color={COLORS[width]} width={2.4} />
        <Curve points={plPts(2)} color="var(--ink-2)" width={1.8} dashed />
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            ...WIDTHS.map((wd) => ({ label: wd === width ? `m = ${wd} (${en ? 'selected' : 'elegida'})` : `m = ${wd}`, color: COLORS[wd], kind: 'line' as const })),
            { label: en ? 'λ_min(K), lower bound on the PL constant' : 'λ_min(K), cota inferior de la constante PL', color: 'var(--ink-2)', kind: 'dash' as const },
            { label: en ? 'initial network' : 'red inicial', color: COLORS[width], kind: 'dash' as const },
          ]}
        />
      </div>
    </Widget>
  );
}
