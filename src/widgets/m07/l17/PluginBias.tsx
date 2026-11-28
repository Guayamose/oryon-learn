import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, Callout, RichText, Button, num, rng, useWidth, useNarrow } from '@/widgets/kit';
import { categoricalSampler, entropyOf, makeDist, meanSd, niceTicks, pluginEntropy, px } from './lib';

/*
  Interactivo 1 de m07-l17: el sesgo del estimador plug-in.
  Pregunta: ¿cuánto se equivoca Ĥ = H(p̂) con n muestras de un alfabeto de K símbolos, y cuánto arregla Miller-Madow?
  Panel superior: histograma de R = 300 réplicas de Ĥ (azul) y de Ĥ_MM (naranja) frente a la H verdadera y al techo log n.
  Panel inferior: la media de cada estimador según n (escala logarítmica) para el K actual, con la predicción de primer
  orden H − (K − 1)/(2n) y el techo log n. Cuando n < K el plug-in queda pegado a log n.
*/

type DistKind = 'uniforme' | 'zipf';
const R = 300;
const R_CURVE = 60;
const N_GRID = [10, 16, 25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 5000];

function simulate(p: Float64Array, n: number, reps: number, seed: number) {
  const draw = categoricalSampler(p);
  const g = rng(seed);
  const K = p.length;
  const counts = new Float64Array(K);
  const h = new Float64Array(reps);
  const hm = new Float64Array(reps);
  let seenSum = 0;
  for (let r = 0; r < reps; r++) {
    counts.fill(0);
    for (let i = 0; i < n; i++) counts[draw(g.uniform())]++;
    const e = pluginEntropy(counts, n);
    h[r] = e.h;
    hm[r] = e.h + (e.seen - 1) / (2 * n);
    seenSum += e.seen;
  }
  return { h, hm, seen: seenSum / reps };
}

export default function PluginBias({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lk, setLk] = useState(2); // log10 K
  const [ln, setLn] = useState(2); // log10 n
  const [kind, setKind] = useState<DistKind>('uniforme');
  const [seed, setSeed] = useState(7);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [wrapRef, w] = useWidth<HTMLDivElement>(560, 280);
  const narrow = useNarrow();

  const K = Math.max(2, Math.round(10 ** lk));
  const n = Math.max(5, Math.round(10 ** ln));
  const p = useMemo(() => makeDist(K, kind), [K, kind]);
  const H = useMemo(() => entropyOf(p), [p]);
  const logn = Math.log(n);

  const sim = useMemo(() => (mounted ? simulate(p, n, R, seed) : null), [mounted, p, n, seed]);
  const curve = useMemo(() => {
    if (!mounted) return null;
    return N_GRID.map((nn, i) => {
      const s = simulate(p, nn, R_CURVE, seed * 101 + i);
      return { n: nn, plug: meanSd(s.h).mean, mm: meanSd(s.hm).mean };
    });
  }, [mounted, p, seed]);

  const st = sim ? meanSd(sim.h) : null;
  const stm = sim ? meanSd(sim.hm) : null;
  const pred = -(K - 1) / (2 * n);

  // ---------- geometría ----------
  const m = { l: 44, r: 14 };
  const hA = narrow ? 130 : 160;
  const hB = narrow ? 150 : 180;
  const topA = 8;
  const gap = 66;
  const topB = topA + hA + gap;
  const Hsvg = topB + hB + 34;
  const plotW = w - m.l - m.r;

  // panel A: dominio de los histogramas
  let lo = H;
  let hi = H;
  if (sim) {
    for (const v of sim.h) lo = Math.min(lo, v);
    for (const v of sim.hm) hi = Math.max(hi, v);
    for (const v of sim.h) hi = Math.max(hi, v);
  }
  if (logn < H) lo = Math.min(lo, logn);
  const pad = Math.max(0.02, 0.08 * (hi - lo));
  const dA: [number, number] = [Math.max(0, lo - pad), hi + pad];
  const XA = (v: number) => px(m.l + ((v - dA[0]) / (dA[1] - dA[0])) * plotW);
  const BINS = 36;
  const binW = (dA[1] - dA[0]) / BINS;
  const hist = (vals: Float64Array | undefined) => {
    const c = new Array(BINS).fill(0);
    if (vals) for (const v of vals) c[Math.min(BINS - 1, Math.max(0, Math.floor((v - dA[0]) / binW)))]++;
    return c;
  };
  const cP = hist(sim?.h);
  const cM = hist(sim?.hm);
  const cMax = Math.max(1, ...cP, ...cM);
  const YA = (c: number) => px(topA + hA * (1 - c / (cMax * 1.08)));

  // panel B: E[Ĥ] frente a n (log)
  const nLo = Math.log10(N_GRID[0]);
  const nHi = Math.log10(N_GRID[N_GRID.length - 1]);
  const XB = (nn: number) => px(m.l + ((Math.log10(nn) - nLo) / (nHi - nLo)) * plotW);
  const yMaxB = Math.max(H, 0.5) * 1.18;
  const YB = (v: number) => px(topB + hB * (1 - Math.max(0, Math.min(v, yMaxB)) / yMaxB));
  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${XB(a)},${YB(b)}`).join('');
  const fine = Array.from({ length: 80 }, (_, i) => 10 ** (nLo + ((nHi - nLo) * i) / 79));
  const predPts = fine.map((nn) => [nn, H - (K - 1) / (2 * nn)] as [number, number]).filter(([, v]) => v >= 0);
  const lognPts = fine.map((nn) => [nn, Math.log(nn)] as [number, number]).filter(([, v]) => v <= yMaxB);

  const txt = { fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--ink-3)', fontVariantNumeric: 'tabular-nums' as const };
  const halo = { paintOrder: 'stroke' as const, stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' as const };

  const reset = () => {
    setLk(2);
    setLn(2);
    setKind('uniforme');
    setSeed(7);
  };

  const note = (() => {
    if (!st || !stm) return null;
    if (n < K)
      return {
        tone: 'warn' as const,
        text: en ? `Undersampled: $n = ${n}$ samples reveal at most $n$ symbols, so $\\hat H \\le \\log n = ${num(logn, 2)}$ even though $H = ${num(H, 2)}$. The first-order correction no longer applies and Miller-Madow recovers only part.` : `Submuestreado: con $n = ${n}$ muestras se ven como mucho $n$ símbolos, así que $\\hat H \\le \\log n = ${num(logn, 2)}$ aunque $H = ${num(H, 2)}$. La corrección de primer orden ya no vale y Miller-Madow solo recupera una parte.`,
      };
    if (Math.abs(st.mean - H) < 2 * st.sd)
      return { tone: 'good' as const, text: en ? 'With $n \\gg K$ bias is smaller than dispersion: plug-in is reliable and the correction barely changes it.' : 'Con $n \\gg K$ el sesgo es menor que la dispersión: el plug-in ya es fiable y la corrección apenas mueve nada.' };
    return {
      tone: 'info' as const,
      text: en ? `The blue histogram lies left of $H$: bias (${num(st.mean - H, 3)}) is ${num(Math.abs(st.mean - H) / st.sd, 1)} times the standard deviation. No single replicate reveals it; repetition does.` : `Todo el histograma azul cae a la izquierda de $H$: el sesgo (${num(st.mean - H, 3)}) supera ${num(Math.abs(st.mean - H) / st.sd, 1)} veces la desviación típica. Ninguna réplica individual lo delata; solo se ve al repetir.`,
    };
  })();

  return (
    <Widget
      onReset={reset}
      hint={en ? "Reduce $n$ below $K$ and watch the blue histogram hit $\\log n$. Switch to Zipf: with the same $K$ first-order bias is unchanged, but dispersion is much larger." : "Baja $n$ por debajo de $K$ y mira cómo el histograma azul choca con $\\log n$. Cambia a Zipf: con la misma $K$ el sesgo de primer orden es el mismo, pero la dispersión es mucho mayor."}
      controls={
        <>
          <Slider label={en ? "Alphabet $K$" : "Alfabeto $K$"} value={lk} min={Math.log10(2)} max={3} step={0.01} onChange={setLk} format={() => String(K)} />
          <Slider label={en ? "Samples $n$" : "Muestras $n$"} value={ln} min={1} max={Math.log10(5000)} step={0.01} onChange={setLn} format={() => String(n)} color="var(--viz-5)" />
          <Segmented
            label={en ? "Distribution" : "Distribución"}
            value={kind}
            options={[
              { value: 'uniforme', label: en ? 'Uniform' : 'Uniforme' },
              { value: 'zipf', label: 'Zipf' },
            ]}
            onChange={setKind}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New replicates' : 'Nuevas réplicas'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "True $H$ (nats)" : "$H$ verdadera (nats)"} value={num(H, 3)} />
          <Readout label={en ? "Mean plug-in bias" : "Sesgo medio del plug-in"} value={st ? num(st.mean - H, 3) : '…'} color="var(--viz-1)" emphasis />
          <Readout label={en ? "First-order prediction" : "Predicción de primer orden"} value={num(pred, 3)} />
          <Readout label={en ? "Mean Miller-Madow bias" : "Sesgo medio de Miller-Madow"} value={stm ? num(stm.mean - H, 3) : '…'} color="var(--viz-2)" />
          <Readout label={en ? "Standard deviation of $\\hat H$" : "Desviación típica de $\\hat H$"} value={st ? num(st.sd, 3) : '…'} />
          <Readout label={en ? "Symbols seen (mean)" : "Símbolos vistos (media)"} value={sim ? `${num(sim.seen, 1)} ${en ? 'of' : 'de'} ${K}` : '…'} />
          <Readout label={en ? "Ceiling $\\log n$" : "Techo $\\log n$"} value={num(logn, 3)} color="var(--viz-8)" />
          {note && (
            <Callout tone={note.tone}>
              <RichText text={note.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={en ? `${R} replicates of $\\hat H$ with $K = ${K}$ and $n = ${n}$` : `${R} réplicas de $\\hat H$ con $K = ${K}$ y $n = ${n}$`} />
        </div>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Histogram of plug-in and Miller-Madow estimates and their mean by sample size" : "Histograma de las estimaciones plug-in y de Miller-Madow y su media según el tamaño muestral"} style={{ display: 'block', maxWidth: '100%' }}>
          {/* ---------- panel A ---------- */}
          <line x1={m.l} x2={w - m.r} y1={YA(0)} y2={YA(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
          {cP.map((c, i) =>
            c > 0 ? <rect key={`p${i}`} x={XA(dA[0] + i * binW) + 0.5} y={YA(c)} width={Math.max(1, px(XA(dA[0] + binW) - XA(dA[0]) - 1))} height={px(YA(0) - YA(c))} fill="var(--viz-1)" opacity={0.6} /> : null,
          )}
          {cM.map((c, i) =>
            c > 0 ? <rect key={`m${i}`} x={XA(dA[0] + i * binW) + 0.5} y={YA(c)} width={Math.max(1, px(XA(dA[0] + binW) - XA(dA[0]) - 1))} height={px(YA(0) - YA(c))} fill="var(--viz-2)" opacity={0.5} /> : null,
          )}
          {niceTicks(dA[0], dA[1], narrow ? 4 : 6).map((t) => (
            <text key={t} x={XA(t)} y={YA(0) + 14} textAnchor="middle" style={txt}>
              {num(t, dA[1] - dA[0] < 0.2 ? 3 : 2)}
            </text>
          ))}
          <text x={w - m.r} y={YA(0) + 30} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'estimate (nats)' : 'estimación (nats)'}
          </text>
          {logn >= dA[0] && logn <= dA[1] && (
            <>
              <line x1={XA(logn)} x2={XA(logn)} y1={topA} y2={YA(0)} stroke="var(--viz-8)" strokeWidth={2.5} opacity={0.75} />
              <text x={XA(logn) - 5} y={topA + 26} textAnchor="end" style={{ ...txt, fill: 'var(--viz-8)', fontWeight: 600, ...halo }}>
                log n
              </text>
            </>
          )}
          {/* H verdadera, encima del techo cuando coinciden */}
          <line x1={XA(H)} x2={XA(H)} y1={topA} y2={YA(0)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
          <text x={XA(H) + (XA(H) > w - 70 ? -5 : 5)} y={topA + 11} textAnchor={XA(H) > w - 70 ? 'end' : 'start'} style={{ ...txt, fill: 'var(--ink-2)', fontWeight: 600, ...halo }}>
            H
          </text>
          {st && <circle cx={XA(st.mean)} cy={YA(0)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />}
          {stm && <circle cx={XA(stm.mean)} cy={YA(0)} r={4.5} fill="var(--viz-2)" stroke="var(--viz-surface)" strokeWidth={1.5} />}

          {/* ---------- panel B ---------- */}
          <text x={m.l - 40} y={topB - 16} style={{ font: '600 0.78rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? `Mean of each estimator by n (K = ${K})` : `Media de cada estimador según n (K = ${K})`}
          </text>
          {niceTicks(0, yMaxB, 4).map((t) => (
            <g key={t}>
              <line x1={m.l} x2={w - m.r} y1={YB(t)} y2={YB(t)} stroke="var(--viz-grid)" strokeWidth={1} />
              <text x={m.l - 6} y={YB(t)} textAnchor="end" dominantBaseline="middle" style={txt}>
                {num(t, t % 1 === 0 ? 0 : 1)}
              </text>
            </g>
          ))}
          {[10, 100, 1000].map((t) => (
            <text key={t} x={XB(t)} y={topB + hB + 15} textAnchor="middle" style={txt}>
              {t}
            </text>
          ))}
          <text x={w - m.r} y={Hsvg - 4} textAnchor="end" style={{ ...txt, fontStyle: 'italic' }}>
            {en ? 'n (logarithmic scale)' : 'n (escala logarítmica)'}
          </text>
          <line x1={XB(n)} x2={XB(n)} y1={topB} y2={topB + hB} stroke="var(--viz-5)" strokeWidth={1.5} strokeDasharray="2 3" />
          <line x1={m.l} x2={w - m.r} y1={YB(H)} y2={YB(H)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="5 4" />
          {lognPts.length > 1 && <path d={path(lognPts)} fill="none" stroke="var(--viz-8)" strokeWidth={1.5} />}
          {predPts.length > 1 && <path d={path(predPts)} fill="none" stroke="var(--viz-1)" strokeWidth={1.5} strokeDasharray="2 3" />}
          {curve && (
            <>
              <path d={path(curve.map((c) => [c.n, c.plug]))} fill="none" stroke="var(--viz-1)" strokeWidth={2.5} strokeLinejoin="round" />
              <path d={path(curve.map((c) => [c.n, c.mm]))} fill="none" stroke="var(--viz-2)" strokeWidth={2.5} strokeLinejoin="round" />
              {curve.map((c) => (
                <circle key={c.n} cx={XB(c.n)} cy={YB(c.plug)} r={2.5} fill="var(--viz-1)" />
              ))}
            </>
          )}
        </svg>
        <Legend
          items={[
            { label: 'plug-in $\\hat H$', color: 'var(--viz-1)', kind: 'area' },
            { label: 'Miller-Madow $\\hat H_{\\mathrm{MM}}$', color: 'var(--viz-2)', kind: 'area' },
            { label: en ? 'true $H$' : '$H$ verdadera', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'ceiling $\\log n$' : 'techo $\\log n$', color: 'var(--viz-8)', kind: 'line' },
            { label: en ? 'first order $H - (K-1)/(2n)$' : 'primer orden $H - (K-1)/(2n)$', color: 'var(--viz-1)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
