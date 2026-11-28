import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, RichText } from '@/widgets/kit';
import {
  Frame,
  SvgText,
  useNarrow,
  useWidth,
  panelTitle,
  twoCols,
  scaleOf,
  linePath,
  bandPath,
  linearTicks,
  rng,
  f2,
  LAWS,
  divisorEcm,
  optimalDivisor,
  type LawKey,
} from './lib';

/*
  Interactivo 1 de m05-l04: la diana del sesgo y la varianza.
  Pregunta: ¿qué divisor d de Σ(Xᵢ − X̄)²/d minimiza el error cuadrático medio de σ²?
  Cada disparo es el estimador de una muestra nueva (R = 4000 muestras de tamaño n de una ley con σ² = 1). El histograma
  y la tira de puntos muestran los disparos; el centro (sesgo) y la dispersión (varianza) se leen en vivo. A la derecha,
  el ECM exacto descompuesto en sesgo² más varianza para todos los divisores a la vez: el mínimo es n + 1 + κ(n − 1)/n.
*/

const R = 4000;
const SHOTS = 140;
const LAW_OPTS: { value: LawKey; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'laplace', label: 'Laplace' },
  { value: 'expo', label: 'Exponencial' },
  { value: 'unif', label: 'Uniforme' },
];
const XMAX = 3;
const NB = 54;

/** Dispersión vertical pseudoaleatoria y determinista (hash entero: idéntica en el servidor y en el navegador). */
const jit = (i: number) => Math.round(((Math.imul(i + 1, 2654435761) >>> 0) / 4294967296) * 100) / 100;

export default function BiasVarianceDartboard({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [law, setLaw] = useState<LawKey>('normal');
  const [n, setN] = useState(10);
  const [k, setK] = useState(-1);
  const [seed, setSeed] = useState(1);
  const [refA, wA] = useWidth<HTMLDivElement>(430, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(340, 240);

  const L = LAWS[law];
  const d = n + k;

  // sumas de cuadrados Σ(Xᵢ − X̄)² de R muestras (σ² = 1)
  const SS = useMemo(() => {
    const g = rng(seed * 7919 + n * 131 + Object.keys(LAWS).indexOf(law) * 17 + 5);
    const out = new Float64Array(R);
    const x = new Float64Array(n);
    for (let r = 0; r < R; r++) {
      let s = 0;
      for (let i = 0; i < n; i++) {
        x[i] = L.draw(g);
        s += x[i];
      }
      const m = s / n;
      let q = 0;
      for (let i = 0; i < n; i++) q += (x[i] - m) ** 2;
      out[r] = q;
    }
    return out;
  }, [law, n, seed, L]);

  const stats = useMemo(() => {
    const est = SS.map((q) => q / d);
    let m = 0;
    for (const e of est) m += e;
    m /= R;
    let v = 0;
    let ecm = 0;
    let ecm2 = 0;
    for (const e of est) {
      v += (e - m) ** 2;
      ecm += (e - 1) ** 2;
      ecm2 += (e - 1) ** 4;
    }
    v /= R - 1;
    ecm /= R;
    const sdEcm = Math.sqrt(Math.max(0, ecm2 / R - ecm * ecm));
    const counts = new Float64Array(NB);
    const bw = XMAX / NB;
    let out = 0;
    for (const e of est) {
      if (e >= 0 && e < XMAX) counts[Math.floor(e / bw)]++;
      else out++;
    }
    return { est, m, v, ecm, mcseBias: Math.sqrt(v / R), mcseEcm: sdEcm / Math.sqrt(R), dens: counts.map((c) => c / (R * bw)), bw, outside: out / R };
  }, [SS, d]);

  const exact = divisorEcm(n, d, L.kappa);
  const dStar = optimalDivisor(n, L.kappa);
  const best = divisorEcm(n, dStar, L.kappa);

  /* ---------- panel A: los disparos ---------- */
  const hA = narrow ? 290 : 330;
  const mA = { l: 40, r: 10, t: 22, b: 36 };
  const stripH = 44;
  const sxA = scaleOf(0, XMAX, mA.l, wA - mA.r);
  let yMax = 0;
  for (const v of stats.dens) yMax = Math.max(yMax, v);
  yMax = Math.max(yMax, 0.5) * 1.12;
  const yBase = hA - mA.b - stripH;
  const syA = scaleOf(0, yMax, yBase, mA.t + 56);
  const sd = Math.sqrt(stats.v);

  /* ---------- panel B: ECM exacto frente al divisor ---------- */
  const hB = narrow ? 260 : 330;
  const mB = { l: 46, r: 10, t: 22, b: 36 };
  const dLo = Math.max(1, n - 2);
  const dHi = n + 10;
  const dGrid = useMemo(() => Array.from({ length: 121 }, (_, i) => dLo + ((dHi - dLo) * i) / 120), [dLo, dHi]);
  const curves = useMemo(() => dGrid.map((dd) => divisorEcm(n, dd, L.kappa)), [dGrid, n, L]);
  const varC = curves.map((c) => c.variance);
  const totC = curves.map((c) => c.ecm);
  const zero = dGrid.map(() => 0);
  const ymaxB = Math.max(1e-6, ...totC.filter((v, i) => dGrid[i] >= n - 1)) * 1.1;
  const sxB = scaleOf(dLo, dHi, mB.l, wB - mB.r);
  const syB = scaleOf(0, ymaxB, hB - mB.b, mB.t);

  const reset = () => {
    setLaw('normal');
    setN(10);
    setK(-1);
    setSeed(1);
  };

  const preset = (v: number) => setK(Math.round(v * 10) / 10);

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Each shot is $\\hat\\sigma^2 = \\sum(X_i - \\bar X)^2/d$ from a new sample. Divisor $n - 1$ aims at the center but spreads out; move $d$ and find the thick MSE curve’s minimum.' : 'Cada disparo es $\\hat\\sigma^2 = \\sum(X_i - \\bar X)^2/d$ con una muestra nueva. El divisor $n - 1$ apunta al centro pero dispersa; mueve $d$ y busca el mínimo de la curva gruesa del ECM.'}
      controls={
        <>
          <Segmented label={en ? 'Data distribution' : 'Ley de los datos'} value={law} options={en ? LAW_OPTS.map((o) => ({ ...o, label: ({ normal: 'Normal', laplace: 'Laplace', expo: 'Exponential', unif: 'Uniform' } as Record<LawKey, string>)[o.value] })) : LAW_OPTS} onChange={setLaw} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={3} max={40} step={1} onChange={setN} format={(v) => String(v)} />
          <Slider label={en ? 'Divisor $d = n + k$' : 'Divisor $d = n + k$'} value={k} min={-1} max={8} step={0.1} onChange={setK} format={(v) => `n ${v < 0 ? '−' : '+'} ${Math.abs(v).toFixed(1)} = ${f2(n + v, 1)}`} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <Button onClick={() => preset(-1)}>n − 1 (Bessel)</Button>
            <Button onClick={() => preset(0)}>n ({en ? 'MLE' : 'EMV'})</Button>
            <Button onClick={() => preset(1)}>n + 1</Button>
            <Button onClick={() => preset(Math.min(8, Math.max(-1, dStar - n)))} variant="primary">
              {en ? 'Optimum' : 'Óptimo'}
            </Button>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch of' : 'Otra tanda de'} {R}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Bias (simulated)' : 'Sesgo (simulado)'} value={`${f2(stats.m - 1, 3)} ± ${f2(stats.mcseBias, 3)}`} />
          <Readout label={en ? 'Exact bias' : 'Sesgo exacto'} value={f2((n - 1) / d - 1, 3)} />
          <Readout label={en ? 'Variance (simulated | exact)' : 'Varianza (simulada | exacta)'} value={`${f2(stats.v, 3)} | ${f2(exact.variance, 3)}`} />
          <Readout label={en ? 'MSE (simulated)' : 'ECM (simulado)'} value={`${f2(stats.ecm, 3)} ± ${f2(stats.mcseEcm, 3)}`} emphasis color="var(--viz-1)" />
          <Readout label={en ? 'Exact MSE = bias² + variance' : 'ECM exacto = sesgo² + varianza'} value={`${f2(exact.bias2, 3)} + ${f2(exact.variance, 3)} = ${f2(exact.ecm, 3)}`} emphasis />
          <Readout label={en ? `Optimal divisor $n + 1 + \\kappa(n-1)/n$ ($\\kappa = ${L.kappa}$)` : `Divisor óptimo $n + 1 + \\kappa(n-1)/n$ ($\\kappa = ${L.kappa}$)`} value={`${f2(dStar, 2)}, ${en ? 'MSE' : 'ECM'} ${f2(best.ecm, 3)}`} />
        </>
      }
    >
      <div style={twoCols(narrow)}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Shots: $\\hat\\sigma^2$ in ${R} samples of size $n = ${n}$ (target $\\sigma^2 = 1$)` : `Los disparos: $\\hat\\sigma^2$ en ${R} muestras de tamaño $n = ${n}$ (diana en $\\sigma^2 = 1$)`} />
          </div>
          <div ref={refA} style={{ minWidth: 0 }}>
            <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, XMAX, 6)} yTicks={[]} xLabel={en ? 'estimate of σ²' : 'estimación de σ²'} ariaLabel={en ? 'Histogram and shots of the variance estimator' : 'Histograma y disparos del estimador de la varianza'}>
              {Array.from(stats.dens).map((dn, i) => (
                <rect key={i} x={sxA(i * stats.bw)} y={syA(dn)} width={Math.max(0.5, sxA((i + 1) * stats.bw) - sxA(i * stats.bw) - 0.6)} height={Math.max(0, syA(0) - syA(dn))} fill="var(--viz-1)" fillOpacity={0.34} />
              ))}
              {/* tira de disparos */}
              {Array.from({ length: SHOTS }, (_, i) => {
                const e = stats.est[i];
                if (e < 0 || e > XMAX) return null;
                return <circle key={i} cx={sxA(e)} cy={Math.round((yBase + 8 + jit(i) * (stripH - 14)) * 100) / 100} r={2.6} fill="var(--viz-1)" fillOpacity={0.65} />;
              })}
              {/* desviación típica */}
              <line x1={sxA(Math.max(0, stats.m - sd))} x2={sxA(Math.min(XMAX, stats.m + sd))} y1={mA.t + 20} y2={mA.t + 20} stroke="var(--viz-1)" strokeWidth={3} strokeLinecap="round" />
              <SvgText x={Math.min(Math.max(sxA(stats.m), mA.l + 52), wA - mA.r - 52)} y={mA.t + 14} anchor="middle" color="var(--viz-1)" size={10.5}>
                {`${en ? 'spread' : 'dispersión'} ±${f2(sd, 2)}`}
              </SvgText>
              {/* verdad y centro */}
              <line x1={sxA(1)} x2={sxA(1)} y1={mA.t + 26} y2={hA - mA.b} stroke="var(--ink)" strokeWidth={1.6} />
              <line x1={sxA(stats.m)} x2={sxA(stats.m)} y1={mA.t + 26} y2={hA - mA.b} stroke="var(--viz-2)" strokeWidth={2.4} />
              {Math.abs(stats.m - 1) > 0.015 && (
                <g>
                  <line x1={sxA(1)} x2={sxA(stats.m)} y1={mA.t + 36} y2={mA.t + 36} stroke="var(--viz-2)" strokeWidth={2.4} />
                  <SvgText x={sxA((1 + stats.m) / 2)} y={mA.t + 50} anchor="middle" color="var(--viz-2)" size={10.5}>
                    {en ? 'bias' : 'sesgo'}
                  </SvgText>
                </g>
              )}
              <SvgText x={sxA(1) + (stats.m < 1 ? 6 : -6)} y={yBase - 8} anchor={stats.m < 1 ? 'start' : 'end'} color="var(--ink)" size={10.5}>
                {en ? 'truth' : 'verdad'}
              </SvgText>
              {stats.outside > 0.001 && (
                <SvgText x={wA - mA.r - 4} y={yBase + stripH - 4} anchor="end" color="var(--ink-3)" size={10}>
                  {`${f2(100 * stats.outside, 1)} % ${en ? 'outside window' : 'fuera de la ventana'}`}
                </SvgText>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'shots' : 'disparos', color: 'var(--viz-1)', kind: 'area' },
                { label: en ? 'center of shots' : 'centro de los disparos', color: 'var(--viz-2)', kind: 'line' },
                { label: en ? 'truth $\\sigma^2$' : 'verdad $\\sigma^2$', color: 'var(--ink)', kind: 'line' },
              ]}
            />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `Exact MSE versus divisor, in units of $\\sigma^4$ ($n = ${n}$)` : `ECM exacto frente al divisor, en unidades de $\\sigma^4$ ($n = ${n}$)`} />
          </div>
          <div ref={refB} style={{ minWidth: 0 }}>
            <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(dLo, dHi, 6)} yTicks={linearTicks(0, ymaxB, 4)} xLabel="divisor d" ariaLabel={en ? 'Exact MSE decomposed into squared bias and variance versus divisor' : 'ECM exacto descompuesto en sesgo al cuadrado y varianza según el divisor'}>
              <path d={bandPath(dGrid, zero, varC, sxB, syB)} fill="var(--viz-1)" fillOpacity={0.3} />
              <path d={bandPath(dGrid, varC, totC, sxB, syB)} fill="var(--viz-2)" fillOpacity={0.34} />
              <path d={linePath(dGrid, varC, sxB, syB)} fill="none" stroke="var(--viz-1)" strokeWidth={1.8} />
              <path d={linePath(dGrid, totC, sxB, syB)} fill="none" stroke="var(--ink)" strokeWidth={2.4} />
              {[n - 1, n, n + 1].map((dd, i) =>
                dd >= dLo ? (
                  <g key={dd}>
                    <line x1={sxB(dd)} x2={sxB(dd)} y1={mB.t} y2={hB - mB.b} stroke="var(--viz-axis)" strokeDasharray="2 3" />
                    <SvgText x={sxB(dd)} y={mB.t + 11 + i * 0} anchor="middle" color="var(--ink-3)" size={10}>
                      {['n−1', 'n', 'n+1'][i]}
                    </SvgText>
                  </g>
                ) : null,
              )}
              <line x1={sxB(d)} x2={sxB(d)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={1.4} />
              <circle cx={sxB(d)} cy={syB(exact.ecm)} r={5} fill="var(--ink)" stroke="var(--viz-surface)" strokeWidth={1.5} />
              <circle cx={sxB(d)} cy={syB(stats.ecm)} r={4.5} fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth={2} />
              {dStar >= dLo && dStar <= dHi && (
                <g>
                  <circle cx={sxB(dStar)} cy={syB(best.ecm)} r={5.5} fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth={1.5} />
                  <SvgText x={sxB(dStar)} y={syB(best.ecm) + 20} anchor="middle" color="var(--viz-3)" size={10.5}>
                    {`${en ? 'minimum' : 'mínimo'} d = ${f2(dStar, 1)}`}
                  </SvgText>
                </g>
              )}
            </Frame>
          </div>
          <div style={{ marginTop: '0.3rem' }}>
            <Legend
              items={[
                { label: en ? 'variance' : 'varianza', color: 'var(--viz-1)', kind: 'area' },
                { label: en ? 'bias²' : 'sesgo²', color: 'var(--viz-2)', kind: 'area' },
                { label: en ? 'MSE = bias² + variance' : 'ECM = sesgo² + varianza', color: 'var(--ink)', kind: 'line' },
                { label: en ? 'simulated MSE' : 'ECM simulado', color: 'var(--viz-1)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}
