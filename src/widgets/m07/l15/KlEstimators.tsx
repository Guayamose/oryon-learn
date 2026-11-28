import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Button, Readout, Callout, RichText, rng, useWidth, useNarrow } from '@/widgets/kit';
import { num, px, quantileSorted, useMounted, svgText, panelTitle } from './lib';

/*
  Interactivo 3 de m07-l15: «k1, k2 y k3: sesgo y varianza».
  Pregunta: con muestras de q, ¿qué estimador de D(q‖p) conviene usar y cuándo falla cada uno?
  Para dos gaussianas (q = N(0, 1), p = N(μ, 1)) o dos categóricas, se repiten M = 3000 estimaciones, cada una media
  de N muestras de q, con los tres estimadores de Schulman: k1 = −log ρ, k2 = ½(log ρ)², k3 = (ρ − 1) − log ρ, con
  ρ = p(x)/q(x). Los histogramas comparten eje y llevan la KL verdadera. k1 es insesgado pero toma valores negativos;
  k2 es siempre positivo pero sesgado; k3 es insesgado y no negativo, aunque su varianza explota cuando ρ tiene cola.
  Todo el muestreo se hace en el cliente (semilla fija) para no depender del servidor.
*/

const M = 3000;
const NB = 48;
const QCAT = [0.3, 0.25, 0.18, 0.12, 0.1, 0.05];
const GCAT = [-1.2, -0.6, 0, 0.4, 1.0, 1.6];

type Fam = 'gauss' | 'cat';
const COLORS = ['var(--viz-2)', 'var(--viz-7)', 'var(--viz-3)'];
const NAMES = ['k1', 'k2', 'k3'];

function catP(t: number) {
  const lw = QCAT.map((q, i) => Math.log(q) + t * GCAT[i]);
  const m = Math.max(...lw);
  const e = lw.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

interface Sim {
  trueKL: number;
  est: Float64Array[];
  mean: number[];
  sd: number[];
  negSample: number;
  negEst: number;
}

function simulate(fam: Fam, d: number, n: number, seed: number): Sim {
  const g = rng(seed);
  const est = [new Float64Array(M), new Float64Array(M), new Float64Array(M)];
  let neg = 0;
  let trueKL: number;
  // log ρ(x) = log p(x) − log q(x) para una muestra x ∼ q
  let draw: () => number;
  if (fam === 'gauss') {
    trueKL = (d * d) / 2;
    draw = () => {
      const x = g.normal();
      return d * x - (d * d) / 2;
    };
  } else {
    const p = catP(d);
    trueKL = QCAT.reduce((s, q, i) => s + q * Math.log(q / p[i]), 0);
    const lr = QCAT.map((q, i) => Math.log(p[i] / q));
    const cdf: number[] = [];
    QCAT.reduce((s, q, i) => (cdf[i] = s + q), 0);
    draw = () => {
      const u = g.uniform();
      let i = 0;
      while (i < cdf.length - 1 && u > cdf[i]) i++;
      return lr[i];
    };
  }
  for (let m = 0; m < M; m++) {
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    for (let j = 0; j < n; j++) {
      const l = draw();
      if (-l < 0) neg++;
      s1 += -l;
      s2 += 0.5 * l * l;
      s3 += Math.expm1(l) - l;
    }
    est[0][m] = s1 / n;
    est[1][m] = s2 / n;
    est[2][m] = s3 / n;
  }
  const mean = est.map((e) => e.reduce((a, b) => a + b, 0) / M);
  const sd = est.map((e, k) => Math.sqrt(e.reduce((a, b) => a + (b - mean[k]) ** 2, 0) / (M - 1)));
  let negEst = 0;
  for (let m = 0; m < M; m++) if (est[0][m] < 0) negEst++;
  return { trueKL, est, mean, sd, negSample: neg / (M * n), negEst: negEst / M };
}

export default function KlEstimators({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [fam, setFam] = useState<Fam>('gauss');
  const [d, setD] = useState(0.5);
  const [nStr, setNStr] = useState<'1' | '4' | '16' | '64'>('4');
  const [seed, setSeed] = useState(7);
  const mounted = useMounted();
  const [wrapRef, width] = useWidth<HTMLDivElement>(560, 260);
  const narrow = useNarrow();
  const n = Number(nStr);

  const sim = useMemo(() => (mounted ? simulate(fam, d, n, seed) : null), [mounted, fam, d, n, seed]);

  const view = useMemo(() => {
    if (!sim) return null;
    const all = new Float64Array(3 * M);
    sim.est.forEach((e, k) => all.set(e, k * M));
    const sorted = Float64Array.from(all).sort();
    let lo = Math.min(0, quantileSorted(sorted, 0.004));
    let hi = Math.max(sim.trueKL * 1.5, quantileSorted(sorted, 0.992));
    if (hi - lo < 1e-6) hi = lo + 0.01;
    const pad = (hi - lo) * 0.03;
    lo -= pad;
    hi += pad;
    const bw = (hi - lo) / NB;
    const hists = sim.est.map((e) => {
      const c = new Array(NB).fill(0);
      let out = 0;
      for (const v of e) {
        const b = Math.floor((v - lo) / bw);
        if (b < 0 || b >= NB) out++;
        else c[b]++;
      }
      return { c, out, max: Math.max(...c) };
    });
    return { lo, hi, bw, hists };
  }, [sim]);

  const rowH = narrow ? 64 : 74;
  const m = { l: 30, r: 10, t: 6, b: 22 };
  const H = m.t + 3 * rowH + m.b;
  const X = (v: number) => (view ? m.l + ((v - view.lo) / (view.hi - view.lo)) * (width - m.l - m.r) : 0);
  const step = view ? niceStep(view.hi - view.lo) : 1;

  const note = (() => {
    if (!sim) return null;
    if (fam === 'gauss' && d >= 1.6)
      return { tone: 'warn' as const, text: en ? `When the distributions are far apart, $\\rho = p/q$ has a heavy tail: k3 remains unbiased, but its standard deviation (${num(sim.sd[2], 2)}) exceeds k1’s (${num(sim.sd[0], 2)}) and most estimates fall below its mean.` : `Con las distribuciones lejos, $\\rho = p/q$ tiene una cola pesada: k3 sigue siendo insesgado, pero su desviación (${num(sim.sd[2], 2)}) supera a la de k1 (${num(sim.sd[0], 2)}) y la mayoría de las estimaciones quedan por debajo de su media.` };
    if (sim.negEst > 0.02)
      return { tone: 'info' as const, text: en ? `${num(100 * sim.negEst, 1)} % of k1 estimates are negative, although KL is ${num(sim.trueKL, 3)}. k3 is never negative and its mean stays on the truth; k2 shifts: bias ${num(sim.mean[1] - sim.trueKL, 4)}.` : `${num(100 * sim.negEst, 1)} % de las estimaciones de k1 son negativas, aunque la KL es ${num(sim.trueKL, 3)}. k3 nunca lo es, y su media sigue sobre la verdad; k2 se desplaza: sesgo ${num(sim.mean[1] - sim.trueKL, 4)}.` };
    return { tone: 'info' as const, text: en ? `With $N = ${n}$ samples per estimate, the standard deviation of k1 is ${num(sim.sd[0] / Math.max(sim.trueKL, 1e-9), 1)} times KL itself. Move the distributions apart or increase $N$.` : `Con $N = ${n}$ muestras por estimación, la desviación de k1 es ${num(sim.sd[0] / Math.max(sim.trueKL, 1e-9), 1)} veces la propia KL. Aleja las distribuciones o sube $N$.` };
  })();

  return (
    <Widget
      onReset={() => {
        setFam('gauss');
        setD(0.5);
        setNStr('4');
        setSeed(7);
      }}
      hint={en ? "Move $p$ away from $q$ using the slider and change the number of samples per estimate. Each histogram contains 3,000 estimates." : "Aleja $p$ de $q$ con el deslizador y cambia el número de muestras por estimación. Cada histograma reúne 3000 estimaciones."}
      controls={
        <>
          <Segmented
            label={en ? "Distributions" : "Distribuciones"}
            value={fam}
            options={[
              { value: 'gauss', label: (en ? 'Gaussian' : 'Gaussianas') },
              { value: 'cat', label: (en ? 'Categorical' : 'Categóricas') },
            ]}
            onChange={setFam}
          />
          <Slider
            label={fam === 'gauss' ? (en ? 'Distance: $p = \\mathcal{N}(\\mu, 1)$' : 'Distancia: $p = \\mathcal{N}(\\mu, 1)$') : (en ? 'Distance: tilt $t$' : 'Distancia: inclinación $t$')}
            value={d}
            min={0.05}
            max={fam === 'gauss' ? 2.5 : 3}
            step={0.05}
            onChange={setD}
            format={(v) => num(v, 2)}
          />
          <Segmented
            label={en ? "Samples per estimate $N$" : "Muestras por estimación $N$"}
            value={nStr}
            options={[
              { value: '1', label: '1' },
              { value: '4', label: '4' },
              { value: '16', label: '16' },
              { value: '64', label: '64' },
            ]}
            onChange={setNStr}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? "Resample" : "Remuestrear"}</Button>
        </>
      }
      readouts={
        sim ? (
          <>
            <Readout label={en ? "True KL" : "KL verdadera"} value={`${num(sim.trueKL, 4)} nats`} emphasis />
            {NAMES.map((nm, k) => (
              <Readout key={nm} label={`${nm} (${en ? "mean / sd" : "media / desv."})`} value={`${num(sim.mean[k], 4)} / ${num(sim.sd[k], 3)}`} color={COLORS[k]} />
            ))}
            <Readout label={en ? "Samples with k1 < 0" : "Muestras con k1 < 0"} value={`${num(100 * sim.negSample, 1)} %`} />
            {note && (
              <Callout tone={note.tone}>
                <RichText text={note.text} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label={en ? "$\\KL(q\\,\\|\\,p)$ true" : "$\\KL(q\\,\\|\\,p)$ verdadera"} value="…" />
        )
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? "Histograms of 3,000 estimates of each type; the solid line is the true KL and the dashed line is the mean" : "Histogramas de 3000 estimaciones de cada tipo; la línea continua es la KL verdadera y la de trazos, la media"} />
        </div>
        <svg width={width} height={H} role="img" aria-label={en ? "Histograms of the k1, k2 and k3 KL divergence estimators" : "Histogramas de los estimadores k1, k2 y k3 de la divergencia KL"} style={{ display: 'block', maxWidth: '100%' }}>
          {view &&
            sim &&
            view.hists.map((h, k) => {
              const y0 = m.t + (k + 1) * rowH;
              const hh = rowH - 14;
              const bwPx = (width - m.l - m.r) / NB;
              return (
                <g key={k}>
                  <line x1={m.l} x2={width - m.r} y1={y0} y2={y0} stroke="var(--viz-axis)" strokeWidth={1} />
                  {h.c.map((c, b) =>
                    c > 0 ? (
                      <rect key={b} x={px(m.l + b * bwPx + 0.5)} y={px(y0 - (hh * c) / h.max)} width={px(Math.max(1, bwPx - 1))} height={px((hh * c) / h.max)} fill={COLORS[k]} opacity={0.85} />
                    ) : null,
                  )}
                  <line x1={px(X(sim.mean[k]))} x2={px(X(sim.mean[k]))} y1={y0 - hh - 4} y2={y0} stroke={COLORS[k]} strokeWidth={2} strokeDasharray="4 3" />
                  <text x={m.l - 4} y={y0 - hh / 2} textAnchor="end" dominantBaseline="middle" style={{ ...svgText, fontWeight: 700, fill: 'var(--ink-2)' }}>
                    {NAMES[k]}
                  </text>
                  {h.out > 0 && (
                    <text x={width - m.r} y={y0 - hh + 4} textAnchor="end" style={svgText}>
                      {`${h.out} ${en ? "outside" : "fuera"}`}
                    </text>
                  )}
                </g>
              );
            })}
          {view && sim && (
            <>
              <line x1={px(X(0))} x2={px(X(0))} y1={m.t} y2={m.t + 3 * rowH} stroke="var(--viz-axis)" strokeWidth={1} strokeDasharray="2 3" />
              <line x1={px(X(sim.trueKL))} x2={px(X(sim.trueKL))} y1={m.t} y2={m.t + 3 * rowH} stroke="var(--ink)" strokeWidth={1.75} />
              {ticks(view.lo, view.hi, step).map((t) => (
                <text key={t} x={px(X(t))} y={H - 6} textAnchor="middle" style={svgText}>
                  {num(t, step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0)}
                </text>
              ))}
            </>
          )}
        </svg>
      </div>
    </Widget>
  );
}

function niceStep(span: number) {
  const raw = span / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const r = raw / pow;
  return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * pow;
}
function ticks(lo: number, hi: number, step: number) {
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-12; v += step) out.push(Math.round(v / step) * step);
  return out;
}
