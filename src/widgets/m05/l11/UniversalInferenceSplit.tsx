import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Button, Callout, useAnimationFrame } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, twoCols, scaleOf, linearTicks, linePath, histPath, rng, f2, pctf, chi2sf, mixEM, mixLogLik, normalFit, phi } from './lib';

/*
  Interactivo 4 de m05-l11: inferencia universal frente al LRT clásico.
  Pregunta: para contrastar una frente a dos componentes en una mezcla gaussiana (donde Wilks no vale), ¿qué tamaño
  real tiene el LRT con una χ² de referencia elegida «a ojo», y qué cuesta un test con validez garantizada?
  Datos: n = 200 de 0.5·N(−δ/2, 1) + 0.5·N(δ/2, 1); δ = 0 es H₀ (una sola normal). Alternativa: mezcla de dos normales
  con varianza común (4 parámetros frente a 2), ajustada por EM con tres arranques.
  LRT clásico: W = 2(ℓ̂₁ − ℓ̂₀) con todos los datos, referencia χ²₂ o χ²₃.
  Test universal (split LRT): D₁ = segunda mitad para ajustar la mezcla θ̂₁; D₀ = primera mitad para evaluar
  T = L_{D₀}(θ̂₁)/L_{D₀}(θ̂₀,D₀), con θ̂₀,D₀ el EMV nulo en D₀; rechaza si T ≥ 1/α.
  Las curvas son de una simulación previa (2000 réplicas por punto, mismo algoritmo en NumPy); el botón repite en
  directo 400 réplicas con el δ elegido.
*/

const N = 200;
const ALPHA = 0.05;
const LOG_THR = Math.log(1 / ALPHA);
const DELTAS = [0, 1, 1.5, 2, 2.5, 3, 3.5, 4];
// tasas de rechazo con 2000 réplicas por punto (semilla 0), calculadas con el EM vectorizado equivalente en NumPy
const PRE = {
  chi2: [0.058, 0.0635, 0.1225, 0.438, 0.8985, 0.999, 1, 1],
  chi3: [0.0285, 0.03, 0.061, 0.2795, 0.807, 0.997, 1, 1],
  univ: [0.0005, 0.0005, 0.003, 0.0285, 0.182, 0.567, 0.8495, 0.9615],
};
const LIVE_R = 400;
const PER_FRAME = 4;
const C_CL = 'var(--viz-4)';
const C_UN = 'var(--viz-1)';
const C_D0 = 'var(--viz-3)';

type Ref = 'chi2' | 'chi3';

function sample(delta: number, seed: number) {
  const g = rng(seed);
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) x[i] = g.normal() + (g.uniform() < 0.5 ? -delta / 2 : delta / 2);
  return x;
}

function analyse(x: Float64Array) {
  const f0 = normalFit(x);
  const f1 = mixEM(x);
  const W = Math.max(0, 2 * (f1.ll - f0.ll));
  const h = N / 2;
  const alt = mixEM(x, h, N); // θ̂₁ con D₁ (segunda mitad)
  const nul = normalFit(x, 0, h); // EMV nulo con D₀
  const logT = mixLogLik(x, alt, 0, h) - nul.ll;
  return { f0, f1, W, alt, logT };
}

export default function UniversalInferenceSplit({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [delta, setDelta] = useState(0);
  const [seed, setSeed] = useState(3);
  const [refDf, setRefDf] = useState<Ref>('chi2');
  const [live, setLive] = useState<{ delta: number; done: number; cl: number; un: number; running: boolean; seed: number } | null>(null);
  const [refA, wA] = useWidth<HTMLDivElement>(380, 250);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const df = refDf === 'chi2' ? 2 : 3;
  const x = useMemo(() => sample(delta, seed * 9973 + Math.round(delta * 100)), [delta, seed]);
  const A = useMemo(() => analyse(x), [x]);
  const pCl = chi2sf(A.W, df);

  useAnimationFrame(
    () => {
      if (!live || !live.running) return;
      let { done, cl, un } = live;
      const crit = refDf === 'chi2' ? 5.991465 : 7.814728;
      for (let k = 0; k < PER_FRAME && done < LIVE_R; k++, done++) {
        const r = analyse(sample(live.delta, 500000 + live.seed * 1009 + done));
        if (r.W > crit) cl++;
        if (r.logT >= LOG_THR) un++;
      }
      setLive({ ...live, done, cl, un, running: done < LIVE_R });
    },
    !!live?.running,
  );

  /* panel A: los datos y los ajustes */
  const hA = narrow ? 250 : 290;
  const mA = { l: 36, r: 10, t: 14, b: 58 };
  const XL = -5;
  const XR = 5;
  const BW = 0.4;
  const nb = Math.round((XR - XL) / BW);
  const dens = useMemo(() => {
    const c = new Float64Array(nb);
    for (const v of x) if (v > XL && v < XR) c[Math.floor((v - XL) / BW)]++;
    return Array.from(c, (k) => k / (N * BW));
  }, [x, nb]);
  const sxA = scaleOf(XL, XR, mA.l, wA - mA.r);
  const yMaxA = Math.max(0.45, ...dens) * 1.08;
  const syA = scaleOf(0, yMaxA, hA - mA.b, mA.t);
  const grid = useMemo(() => Array.from({ length: 241 }, (_, i) => XL + (i * (XR - XL)) / 240), []);
  const dNull = grid.map((t) => phi((t - A.f0.m) / Math.sqrt(A.f0.v)) / Math.sqrt(A.f0.v));
  const mix = (f: { p: number; m1: number; m2: number; v: number }) => (t: number) => (f.p * phi((t - f.m1) / Math.sqrt(f.v)) + (1 - f.p) * phi((t - f.m2) / Math.sqrt(f.v))) / Math.sqrt(f.v);
  const dFull = grid.map(mix(A.f1));
  const dAlt = grid.map(mix(A.alt));

  /* panel B: tasa de rechazo frente a δ */
  const hB = hA;
  const mB = { l: 40, r: 12, t: 14, b: 38 };
  const sxB = scaleOf(0, 4, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);
  const curCl = PRE[refDf];

  const liveHere = live && Math.abs(live.delta - delta) < 1e-9 && live.done > 0 ? live : null;
  const mcErr = (p: number, r: number) => 1.96 * Math.sqrt(Math.max(p * (1 - p), 0.25 / r) / r);

  const reset = () => {
    setDelta(0);
    setSeed(3);
    setRefDf('chi2');
    setLive(null);
  };

  const rejCl = pCl < ALPHA;
  const rejUn = A.logT >= LOG_THR;

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "With $\\delta = 0$ the data come from one normal distribution: any rejection is a type I error. Press Simulate to measure both sizes live." : "Con $\\delta = 0$ los datos son una sola normal: cualquier rechazo es un error de tipo I. Pulsa «Simular» para medir en directo los dos tamaños."}
      controls={
        <>
          <Slider label={en ? "Component separation $\\delta$ ($0$ is $H_0$)" : "Separación de las componentes $\\delta$ ($0$ es $H_0$)"} value={delta} min={0} max={4} step={0.25} onChange={(v) => setDelta(Math.round(v * 4) / 4)} format={(v) => f2(v, 2)} />
          <Segmented label={en ? "Classical LRT reference" : "Referencia del LRT clásico"} value={refDf} options={[{ value: 'chi2', label: en ? 'χ²₂ (4 − 2 parameters)' : 'χ²₂ (4 − 2 parámetros)' }, { value: 'chi3', label: 'χ²₃' }]} onChange={(v) => { setRefDf(v); setLive(null); }} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
            <Button variant="primary" disabled={!!live?.running} onClick={() => setLive({ delta, done: 0, cl: 0, un: 0, running: true, seed: (live?.seed ?? 0) + 1 })}>
              {en ? `Simulate ${LIVE_R} replicates at this δ` : `Simular ${LIVE_R} réplicas con este δ`}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Classical LRT: $W$ and p value with $\\chi^2_${df}$` : `LRT clásico: $W$ y valor p con $\\chi^2_${df}$`} value={`${f2(A.W, 2)}  (p = ${pCl < 0.001 ? '< 0.001' : pCl.toFixed(3)})`} color={C_CL} emphasis />
          <Readout label={en ? "Universal: $\\log T$ (reject if $\\ge \\log 20 = 3.00$)" : "Universal: $\\log T$ (rechaza si $\\ge \\log 20 = 3.00$)"} value={f2(A.logT, 2)} color={C_UN} emphasis />
          {liveHere && (
            <>
              <Readout label={en ? `Live replicates at $\\delta = ${f2(liveHere.delta, 2)}$` : `Réplicas en directo con $\\delta = ${f2(liveHere.delta, 2)}$`} value={en ? `${liveHere.done} of ${LIVE_R}` : `${liveHere.done} de ${LIVE_R}`} />
              <Readout label={en ? "Rejection: classical | universal" : "Rechazo: clásico | universal"} value={`${pctf(liveHere.cl / liveHere.done, 1)} | ${pctf(liveHere.un / liveHere.done, 1)}`} emphasis />
            </>
          )}
          <Callout tone={delta === 0 ? (rejCl || rejUn ? 'warn' : 'info') : 'info'}>
            <RichText
              text={
                delta === 0
                  ? rejCl
                    ? (en ? 'In this sample $H_0$ is true and the classical LRT rejects it: a type I error. How often does this happen? Simulate.' : 'En esta muestra $H_0$ es cierta y el LRT clásico la rechaza: un error de tipo I. ¿Con qué frecuencia ocurre? Simula.')
                    : (en ? 'Here $H_0$ is true. The universal test almost never rejects: its size is guaranteed below 5%, but is often far below.' : 'Aquí $H_0$ es cierta. El universal casi nunca rechaza: su tamaño está garantizado por debajo del 5 %, pero a menudo muy por debajo.')
                  : (en ? `Decision at 5%: classical ${rejCl ? 'rejects' : 'does not reject'}, universal ${rejUn ? 'rejects' : 'does not reject'}. The universal test needs more separation: that is the price of validity without conditions.` : `Decisión al 5 %: clásico ${rejCl ? 'rechaza' : 'no rechaza'}, universal ${rejUn ? 'rechaza' : 'no rechaza'}. El universal necesita más separación: ese es el precio de la validez sin condiciones.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={twoCols(narrow, 1)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `A sample of $n = ${N}$ with $\\delta = ${f2(delta, 2)}$ and the three fits` : `Una muestra de $n = ${N}$ con $\\delta = ${f2(delta, 2)}$ y los tres ajustes`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(XL, XR, 5)} yTicks={linearTicks(0, yMaxA, 4)} xLabel="x" ariaLabel={en ? "Sample histogram with normal fit, mixture fitted on all data and mixture fitted on half D1" : "Histograma de una muestra con el ajuste normal, la mezcla ajustada con todos los datos y la mezcla ajustada con la mitad D1"}
              overlay={
                <g aria-hidden="true">
                  {/* alfombras: D₁ arriba, D₀ abajo, bajo las marcas del eje */}
                  {Array.from(x, (v, i) =>
                    v > XL && v < XR ? <line key={i} x1={sxA(v)} x2={sxA(v)} y1={hA - mA.b + (i < N / 2 ? 29 : 20)} y2={hA - mA.b + (i < N / 2 ? 36 : 27)} stroke={i < N / 2 ? C_D0 : C_UN} strokeWidth={1} opacity={0.75} /> : null,
                  )}
                </g>
              }
            >
              <path d={histPath(dens, XL, BW, sxA, syA)} fill="var(--ink-3)" fillOpacity={0.22} stroke="var(--ink-3)" strokeWidth={0.8} />
              <path d={linePath(grid, dNull, sxA, syA)} fill="none" stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 4" />
              <path d={linePath(grid, dFull, sxA, syA)} fill="none" stroke={C_CL} strokeWidth={2.2} />
              <path d={linePath(grid, dAlt, sxA, syA)} fill="none" stroke={C_UN} strokeWidth={2.2} />
            </Frame>
          </div>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? 'one normal (MLE with all data)' : 'una normal (EMV con todo)', color: 'var(--ink-2)', kind: 'dash' },
                { label: en ? 'mixture on all data: classical LRT' : 'mezcla con todo: LRT clásico', color: C_CL, kind: 'line' },
                { label: en ? 'mixture on $D_1$ (upper marks)' : 'mezcla con $D_1$ (marcas de arriba)', color: C_UN, kind: 'line' },
                { label: en ? '$D_0$, where $T$ is evaluated (below)' : '$D_0$, donde se evalúa $T$ (abajo)', color: C_D0, kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Rejection rate at 5% versus $\\delta$: at $\\delta = 0$ it is actual size, then power" : "Tasa de rechazo al 5 % frente a $\\delta$: en $\\delta = 0$ es el tamaño real, después la potencia"} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(0, 4, 4)} yTicks={linearTicks(0, 1, 5)} xLabel={en ? "separation δ" : "separación δ"} ariaLabel={en ? "Rejection rate of classical LRT and universal test versus separation" : "Tasa de rechazo del LRT clásico y del test universal frente a la separación"}>
              <line x1={sxB(0)} x2={sxB(4)} y1={syB(ALPHA)} y2={syB(ALPHA)} stroke="var(--ink-2)" strokeDasharray="2 3" />
              <path d={linePath(DELTAS, curCl, sxB, syB)} fill="none" stroke={C_CL} strokeWidth={2.4} />
              <path d={linePath(DELTAS, PRE.univ, sxB, syB)} fill="none" stroke={C_UN} strokeWidth={2.4} />
              {DELTAS.map((d, i) => (
                <g key={d}>
                  <circle cx={sxB(d)} cy={syB(curCl[i])} r={3} fill={C_CL} />
                  <circle cx={sxB(d)} cy={syB(PRE.univ[i])} r={3} fill={C_UN} />
                </g>
              ))}
              <line x1={sxB(delta)} x2={sxB(delta)} y1={syB(0)} y2={syB(1)} stroke="var(--ink)" strokeOpacity={0.35} />
              {liveHere &&
                [
                  { p: liveHere.cl / liveHere.done, c: C_CL },
                  { p: liveHere.un / liveHere.done, c: C_UN },
                ].map(({ p, c }, i) => {
                  const e = mcErr(p, liveHere.done);
                  return (
                    <g key={i}>
                      <line x1={sxB(liveHere.delta) + (i ? 5 : -5)} x2={sxB(liveHere.delta) + (i ? 5 : -5)} y1={syB(Math.max(0, p - e))} y2={syB(Math.min(1, p + e))} stroke={c} strokeWidth={2} />
                      <rect x={sxB(liveHere.delta) + (i ? 5 : -5) - 4.5} y={syB(p) - 4.5} width={9} height={9} fill={c} stroke="var(--viz-surface)" strokeWidth={1.2} />
                    </g>
                  );
                })}
              <SvgText x={sxB(4) - 4} y={syB(ALPHA) - 5} anchor="end" color="var(--ink-2)" size={10.5}>
                α = 0.05
              </SvgText>
            </Frame>
          </div>
          <div style={{ marginTop: '0.35rem' }}>
            <Legend
              items={[
                { label: en ? `classical LRT with $\\chi^2_${df}$` : `LRT clásico con $\\chi^2_${df}$`, color: C_CL, kind: 'line' },
                { label: 'universal (split LRT)', color: C_UN, kind: 'line' },
                { label: en ? 'squares: live replicates ± 1.96 Monte Carlo errors' : 'cuadrados: réplicas en directo ± 1.96 errores de Monte Carlo', color: 'var(--ink-2)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
