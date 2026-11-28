import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, Frame, SvgText, scaleOf, linearTicks, makeRng, mean, sd, num, expectedMaxNormal, panelTitle, signed } from './lib';

/*
  Interactivo 3 de m11-l08: el sesgo del mejor de N.
  Modelo explícito: N configuraciones con la MISMA exactitud real p. Sobre n ejemplos de validación, la configuración j
  acierta el ejemplo i con probabilidad p; con probabilidad λ copia el acierto «común» del ejemplo (s_i, también
  Bernoulli(p)), de modo que dos configuraciones aciertan a la vez con correlación ρ = λ² por ejemplo.
  Para cada uno de R conjuntos se calculan (a) el máximo de las N puntuaciones de CV, lo que reporta quien publica el
  mejor resultado de la búsqueda, y (b) la CV anidada: para cada pliegue externo f se elige la configuración con mejor
  exactitud en el resto de ejemplos y se puntúa en f. Como todas valen lo mismo, (a) está sesgada hacia arriba y
  (b) no. La línea discontinua es la aproximación p + σ·sqrt(1 − ρ)·E[máx de N normales], σ = sqrt(p(1 − p)/n).
*/

const R = 250;

interface Sim {
  maxv: number[];
  nested: number[];
}

function simulate(N: number, n: number, k: number, p: number, lam: number, seed: number): Sim {
  const g = makeRng(9001 * seed + 17);
  const maxv: number[] = [];
  const nested: number[] = [];
  const fold = new Int32Array(n);
  const nf = new Float64Array(k);
  for (let i = 0; i < n; i++) {
    fold[i] = i % k;
    nf[i % k] += 1;
  }
  const S = new Float64Array(N * k);
  const s = new Uint8Array(n);
  for (let r = 0; r < R; r++) {
    S.fill(0);
    for (let i = 0; i < n; i++) s[i] = g.uniform() < p ? 1 : 0;
    for (let j = 0; j < N; j++) {
      const base = j * k;
      for (let i = 0; i < n; i++) {
        const c = lam > 0 && g.uniform() < lam ? s[i] : g.uniform() < p ? 1 : 0;
        S[base + fold[i]] += c;
      }
    }
    let best = -1;
    const T = new Float64Array(N);
    for (let j = 0; j < N; j++) {
      let t = 0;
      for (let f = 0; f < k; f++) t += S[j * k + f];
      T[j] = t;
      if (t > best) best = t;
    }
    maxv.push(best / n);
    let hits = 0;
    for (let f = 0; f < k; f++) {
      let bj = 0;
      let bv = -1;
      for (let j = 0; j < N; j++) {
        const v = (T[j] - S[j * k + f]) / (n - nf[f]);
        if (v > bv) {
          bv = v;
          bj = j;
        }
      }
      hits += S[bj * k + f];
    }
    nested.push(hits / n);
  }
  return { maxv, nested };
}

function histogram(vals: number[], lo: number, hi: number, bins: number) {
  const c = new Array(bins).fill(0);
  for (const v of vals) {
    const b = Math.floor(((v - lo) / (hi - lo)) * bins);
    if (b >= 0 && b < bins) c[b]++;
  }
  return c.map((x) => x / vals.length);
}

export default function NestedCvBias({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [N, setN] = useState(20);
  const [n, setNn] = useState(200);
  const [k, setK] = useState(5);
  const [p, setP] = useState(0.8);
  const [lam, setLam] = useState(0);
  const [seed, setSeed] = useState(1);
  const [sim, setSim] = useState<Sim | null>(null);
  const [busy, setBusy] = useState(true);
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);

  useEffect(() => {
    setBusy(true);
    const id = window.setTimeout(() => {
      setSim(simulate(N, n, k, p, lam, seed));
      setBusy(false);
    }, 30);
    return () => window.clearTimeout(id);
  }, [N, n, k, p, lam, seed]);

  const rho = lam * lam;
  const sigma = Math.sqrt((p * (1 - p)) / n);
  const eN = useMemo(() => expectedMaxNormal(N), [N]);
  const pred = p + sigma * Math.sqrt(1 - rho) * eN;
  const mMax = sim ? mean(sim.maxv) : NaN;
  const mNest = sim ? mean(sim.nested) : NaN;

  // las puntuaciones viven en la rejilla j/n: cada barra abarca un número entero de pasos y está centrada en ellos
  const step = 1 / n;
  const lo0 = Math.max(0, p - 5 * sigma);
  const hi0 = Math.min(1, p + Math.max(5 * sigma, sigma * eN + 4 * sigma));
  const bwRaw = step * Math.max(1, Math.round((hi0 - lo0) / 36 / step));
  const lo = (Math.floor(lo0 / step) - 0.5) * step;
  const bins = Math.ceil((hi0 - lo) / bwRaw);
  const hi = lo + bins * bwRaw;
  const hMax = sim ? histogram(sim.maxv, lo, hi, bins) : [];
  const hNest = sim ? histogram(sim.nested, lo, hi, bins) : [];
  const ymax = Math.max(0.05, ...hMax, ...hNest) * 1.12;
  const H = narrow ? 230 : 250;
  const mg = { l: 14, r: 14, t: 14, b: 38 };
  const sx = scaleOf(lo, hi, mg.l, w - mg.r);
  const sy = scaleOf(0, ymax, H - mg.b, mg.t);
  const bw = bwRaw;
  const stepPath = (hh: number[]) => {
    let d = `M${sx(lo)},${sy(0)}`;
    hh.forEach((v, i) => {
      d += `L${sx(lo + i * bw)},${sy(v)}L${sx(lo + (i + 1) * bw)},${sy(v)}`;
    });
    return d + `L${sx(hi)},${sy(0)}`;
  };

  const reset = () => {
    setN(20);
    setNn(200);
    setK(5);
    setP(0.8);
    setLam(0);
    setSeed(1);
  };

  const biasPts = 100 * (mMax - p);
  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Increase $N$ and watch the maximum move away from the truth; increase $n$ and it moves closer. Make configurations similar with $\\lambda$: bias decreases. Nested CV remains centered on $p$ for any $N$ and $k$." : "Sube $N$ y mira cómo el máximo se separa de la verdad; sube $n$ y se acerca. Haz las configuraciones parecidas con $\\lambda$: el sesgo baja. La CV anidada se queda centrada en $p$ con cualquier $N$ y cualquier $k$."}
      controls={
        <>
          <Slider label={en ? "Configurations tried $N$" : "Configuraciones probadas $N$"} value={N} min={1} max={100} step={1} onChange={setN} format={(v) => String(v)} color="var(--viz-2)" />
          <Slider label={en ? "Validation examples $n$" : "Ejemplos de validación $n$"} value={n} min={50} max={400} step={10} onChange={setNn} format={(v) => String(v)} />
          <Slider label={en ? "Outer folds $k$" : "Pliegues externos $k$"} value={k} min={2} max={10} step={1} onChange={setK} format={(v) => String(v)} color="var(--viz-1)" />
          <Slider label={en ? "True accuracy $p$ (same for all)" : "Exactitud real $p$ (la misma para todas)"} value={p} min={0.6} max={0.95} step={0.01} onChange={setP} format={(v) => num(v, 2)} />
          <Slider label={en ? "Similarity between configurations $\\lambda$" : "Parecido entre configuraciones $\\lambda$"} value={lam} min={0} max={0.95} step={0.05} onChange={setLam} format={(v) => num(v, 2)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Repeat simulation' : 'Repetir la simulación'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Mean of the best of $N$ (bias)" : "Media del mejor de $N$ (sesgo)"} value={sim ? `${num(mMax, 3)} (${signed(biasPts)} ${en ? 'points' : 'puntos'})` : '…'} color="var(--viz-2)" emphasis />
          <Readout label={en ? "Prediction $p + \\sigma\\sqrt{1-\\rho}\\,\\mathbb{E}[\\max]$" : "Predicción $p + \\sigma\\sqrt{1-\\rho}\\,\\mathbb{E}[\\max]$"} value={num(pred, 3)} />
          <Readout label={en ? "Mean nested CV" : "Media de la CV anidada"} value={sim ? `${num(mNest, 3)} (${signed(100 * (mNest - p))} ${en ? 'points' : 'puntos'})` : '…'} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Standard deviation: best of N / nested" : "Desviación típica: mejor de N / anidada"} value={sim ? `${num(sd(sim.maxv), 3)} / ${num(sd(sim.nested), 3)}` : '…'} />
          <Readout label={en ? "$\\sigma$ of one CV and $\\rho = \\lambda^2$" : "$\\sigma$ de una sola CV y $\\rho = \\lambda^2$"} value={`${num(sigma, 3)} ${en ? 'and' : 'y'} ${num(rho, 2)}`} />
          <Callout tone={N === 1 ? 'good' : 'warn'}>
            <RichText
              text={
                N === 1
                  ? (en ? 'With one configuration there is no selection: its CV is not biased by the search.' : 'Con una sola configuración no hay selección: su CV no está sesgada por la búsqueda.')
                  : (en ? `No configuration is better than another, but the best score averages ${num(mMax, 3)}: ${num(biasPts, 1)} points of pure optimism (the normal approximation predicts ${num(eN * Math.sqrt(1 - rho), 2)}·σ = ${num(100 * (pred - p), 1)} points). Reporting that number promises performance that does not exist.` : `Ninguna configuración es mejor que otra, pero la mejor puntuación promedia ${num(mMax, 3)}: ${num(biasPts, 1)} puntos de optimismo puro (la aproximación normal predice ${num(eN * Math.sqrt(1 - rho), 2)}·σ = ${num(100 * (pred - p), 1)} puntos). Si reportas ese número, prometes un rendimiento que no existe.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Distribution of the reported score over ${R} repetitions${busy ? ' · calculating…' : ''}` : `Distribución en ${R} repeticiones de la puntuación que se reporta${busy ? ' · calculando…' : ''}`} />
      </div>
      <div ref={ref} style={{ minWidth: 0, opacity: busy ? 0.55 : 1, transition: 'opacity 120ms' }}>
        <Frame width={w} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(lo, hi, narrow ? 4 : 7)} yTicks={[]} xLabel={en ? "reported accuracy" : "exactitud reportada"} ariaLabel={en ? "Histograms of the best of N and nested CV" : "Histogramas del mejor de N y de la CV anidada"}>
          {sim && <path d={stepPath(hNest)} fill="var(--viz-1)" fillOpacity={0.22} stroke="var(--viz-1)" strokeWidth={1.6} />}
          {sim && <path d={stepPath(hMax)} fill="var(--viz-2)" fillOpacity={0.22} stroke="var(--viz-2)" strokeWidth={1.6} />}
          <line x1={sx(p)} x2={sx(p)} y1={mg.t} y2={H - mg.b} stroke="var(--ink)" strokeWidth={1.8} />
          <line x1={sx(pred)} x2={sx(pred)} y1={mg.t} y2={H - mg.b} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 4" />
          <SvgText x={sx(p) - 5} y={mg.t + 10} anchor="end" size={10.5} color="var(--ink)">
            {`${en ? 'truth' : 'verdad'} ${num(p, 2)}`}
          </SvgText>
          {N > 1 && (
            <SvgText x={sx(pred) + 5} y={mg.t + 10} size={10.5}>
              {en ? 'prediction' : 'predicción'}
            </SvgText>
          )}
        </Frame>
      </div>
      <Legend
        items={[
          { label: en ? "best score in the search" : "mejor puntuación de la búsqueda", color: 'var(--viz-2)', kind: 'area' },
          { label: en ? "nested CV" : "CV anidada", color: 'var(--viz-1)', kind: 'area' },
          { label: en ? "true accuracy" : "exactitud real", color: 'var(--ink)', kind: 'line' },
          { label: en ? "prediction for the maximum" : "predicción para el máximo", color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
