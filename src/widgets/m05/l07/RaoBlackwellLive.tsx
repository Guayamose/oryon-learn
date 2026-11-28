import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, RichText, Player, useStepper } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linePath, linearTicks, rng, f2, fsig, poissonSample } from './lib';

/*
  Interactivo 3 de m05-l07: Rao-Blackwell en directo.
  Pregunta: ¿qué gana un estimador al condicionarlo a un estadístico suficiente?
  R réplicas de una muestra Poisson(λ) de tamaño n. Cada punto es una réplica: abscisa S = ΣXᵢ, ordenada el valor del
  estimador burdo δ₀ = 1{X₁ = 0} (0 o 1) de g(λ) = e^{−λ}. La animación desliza cada punto hasta la media de su columna,
  E[δ₀ | S] = ((n − 1)/n)^S: es Rao-Blackwell hecho a mano. A la derecha, el histograma horizontal del valor del
  estimador (mismo eje): pasa de dos picos en 0 y 1 a una campana estrecha alrededor de e^{−λ}. La media se mantiene
  (salvo ruido de simulación) y la varianza baja hasta acercarse a la cota de Cramér-Rao λe^{−2λ}/n.
*/

const R = 4000; // réplicas para las lecturas y el histograma
const SHOW = 1200; // réplicas dibujadas como puntos
const FRAMES = 41;
const SEED0 = 10;
const NB = 50;
const COL_PT = 'var(--viz-1)';
const COL_MEAN = 'var(--viz-2)';
const COL_COND = 'var(--viz-5)';

/** Dispersión pseudoaleatoria determinista en [0, 1) (idéntica en servidor y navegador). */
const hash = (i: number, k: number) => {
  let x = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b);
  x ^= x >>> 15;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 13;
  x = Math.imul(x, 0x27d4eb2f);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const r2 = (x: number) => Math.round(x * 100) / 100;

export default function RaoBlackwellLive({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [lambda, setLambda] = useState(2);
  const [n, setN] = useState(10);
  // semilla inicial elegida para que la primera simulación sea representativa (media de δ₀ a menos de 0.001 de e^{−λ})
  const [seed, setSeed] = useState(SEED0);
  const st = useStepper(FRAMES, { interval: 70 });
  const t = ease(st.step / (FRAMES - 1));
  const [refL, wL] = useWidth<HTMLDivElement>(430, 200);
  const [refR, wR] = useWidth<HTMLDivElement>(200, 110);

  const sim = useMemo(() => {
    const g = rng(seed * 7919 + Math.round(lambda * 100) * 31 + n * 7);
    const S = new Int32Array(R);
    const d0 = new Float64Array(R);
    const d1 = new Float64Array(R);
    const q = (n - 1) / n;
    for (let r = 0; r < R; r++) {
      const x1 = poissonSample(lambda, g);
      let rest = 0;
      // Σ de n − 1 Poisson(λ) = Poisson((n − 1)λ); por tramos para que el método de Knuth no pierda precisión
      let left = (n - 1) * lambda;
      while (left > 0) {
        const c = Math.min(left, 25);
        rest += poissonSample(c, g);
        left -= c;
      }
      S[r] = x1 + rest;
      d0[r] = x1 === 0 ? 1 : 0;
      d1[r] = q ** S[r];
    }
    // medias empíricas por columna
    const cm = new Map<number, { s: number; c: number }>();
    for (let r = 0; r < R; r++) {
      const e = cm.get(S[r]) ?? { s: 0, c: 0 };
      e.s += d0[r];
      e.c += 1;
      cm.set(S[r], e);
    }
    return { S, d0, d1, cols: [...cm.entries()].map(([s, e]) => ({ s, m: e.s / e.c, c: e.c })) };
  }, [lambda, n, seed]);

  const vals = useMemo(() => {
    const y = new Float64Array(R);
    let m = 0;
    for (let r = 0; r < R; r++) {
      y[r] = (1 - t) * sim.d0[r] + t * sim.d1[r];
      m += y[r];
    }
    m /= R;
    let v = 0;
    const bins = new Float64Array(NB);
    for (let r = 0; r < R; r++) {
      v += (y[r] - m) ** 2;
      bins[Math.min(NB - 1, Math.max(0, Math.floor(y[r] * NB)))]++;
    }
    return { y, m, v: v / (R - 1), bins };
  }, [sim, t]);

  const g = Math.exp(-lambda);
  const var0 = g * (1 - g);
  const var1 = Math.exp(-2 * lambda) * (Math.exp(lambda / n) - 1);
  const crlb = (lambda * Math.exp(-2 * lambda)) / n;
  const q = (n - 1) / n;

  const mu = n * lambda;
  const sLo = Math.max(0, Math.floor(mu - 3.6 * Math.sqrt(mu)) - 1);
  const sHi = Math.ceil(mu + 3.6 * Math.sqrt(mu)) + 1;

  /* ---------- panel izquierdo: réplicas frente a S ---------- */
  const H = narrow ? 300 : 360;
  const mL = { l: 40, r: 10, t: 14, b: 34 };
  const sx = scaleOf(sLo - 0.5, sHi + 0.5, mL.l, wL - mL.r);
  const sy = scaleOf(-0.06, 1.08, H - mL.b, mL.t);
  const colW = Math.max(1, sx(1) - sx(0));
  const sGrid = Array.from({ length: (sHi - sLo) * 4 + 1 }, (_, i) => sLo + i / 4);
  const curve = sGrid.map((s) => q ** s);

  /* ---------- panel derecho: histograma horizontal ---------- */
  const mR = { l: 6, r: 10, t: 14, b: 34 };
  let bMax = 0;
  for (const b of vals.bins) bMax = Math.max(bMax, b);
  const sxR = scaleOf(0, bMax / R, mR.l, wR - mR.r - 4);
  const sdNow = Math.sqrt(vals.v);

  const stage = st.step === 0 ? 'δ₀ = 1{X₁ = 0}' : st.step === FRAMES - 1 ? 'δ₁ = E[δ₀ | S] = ((n−1)/n)^S' : (en ? 'mixture (1 − t)δ₀ + t δ₁' : 'mezcla (1 − t)δ₀ + t δ₁');

  const reset = () => {
    setLambda(2);
    setN(10);
    setSeed(SEED0);
    st.reset();
  };

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Play: each replicate slides to the mean of its $S$ column. Watch the center stay fixed as spread collapses.' : 'Reproduce: cada réplica se desliza hasta la media de su columna $S$. Observa que el centro no se mueve y la dispersión se desploma.'}
      controls={
        <>
          <Player locale={locale} stepper={st} label={(s) => `t = ${(ease(s / (FRAMES - 1))).toFixed(2)}`} />
          <Slider label={en ? 'True $\\lambda$' : '$\\lambda$ verdadero'} value={lambda} min={0.5} max={4} step={0.1} onChange={(v) => setLambda(Math.round(v * 10) / 10)} format={(v) => v.toFixed(1)} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño muestral $n$'} value={n} min={2} max={30} step={1} onChange={setN} format={(v) => String(v)} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another' : 'Otras'} {R} {en ? 'replicates' : 'réplicas'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Estimator shown' : 'Estimador mostrado'} value={stage} />
          <Readout label={en ? 'Mean of replicates | $g(\\lambda) = e^{-\\lambda}$' : 'Media de las réplicas | $g(\\lambda) = e^{-\\lambda}$'} value={`${f2(vals.m, 4)} | ${f2(g, 4)}`} color={COL_MEAN} />
          <Readout label={en ? 'Variance of replicates' : 'Varianza de las réplicas'} value={fsig(vals.v, 4)} emphasis />
          <Readout label="$\Var(\delta_0) = e^{-\lambda}(1 - e^{-\lambda})$" value={fsig(var0, 4)} />
          <Readout label="$\Var(\delta_1) = e^{-2\lambda}(e^{\lambda/n} - 1)$" value={fsig(var1, 4)} />
          <Readout label={en ? 'Cramér–Rao bound $\\lambda e^{-2\\lambda}/n$' : 'Cota de Cramér-Rao $\\lambda e^{-2\\lambda}/n$'} value={fsig(crlb, 4)} />
          <Readout label={en ? 'Reduction $\\Var(\\delta_0)/\\Var(\\delta_1)$ | efficiency of $\\delta_1$' : 'Reducción $\\Var(\\delta_0)/\\Var(\\delta_1)$ | eficiencia de $\\delta_1$'} value={`×${f2(var0 / var1, 1)} | ${f2((100 * crlb) / var1, 1)} %`} emphasis />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.3fr) minmax(0, 1fr)', gap: '0.4rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? `${SHOW} of ${R} replicates: estimator value versus $S = \\sum X_i$` : `${SHOW} de ${R} réplicas: valor del estimador frente a $S = \\sum X_i$`} />
          </div>
          <div ref={refL} style={{ minWidth: 0 }}>
            <Frame
              width={wL}
              height={H}
              m={mL}
              sx={sx}
              sy={sy}
              xTicks={linearTicks(sLo, sHi, narrow ? 4 : 6)}
              yTicks={linearTicks(0, 1, 4)}
              xLabel="S = ΣXᵢ"
              ariaLabel={en ? 'Estimator replicates versus sum S; points slide to conditional mean' : 'Réplicas del estimador frente a la suma S; los puntos se deslizan hasta la media condicional'}
            >
              <line x1={mL.l} x2={wL - mL.r} y1={sy(g)} y2={sy(g)} stroke={COL_MEAN} strokeWidth={1.4} strokeDasharray="5 4" />
              {Array.from({ length: SHOW }, (_, r) => {
                const s = sim.S[r];
                if (s < sLo || s > sHi) return null;
                const jx = (hash(r, 1) - 0.5) * 0.62 * colW * (1 - 0.55 * t);
                const jy = (hash(r, 2) - 0.5) * 0.07 * (1 - t);
                return <circle key={r} cx={r2(sx(s) + jx)} cy={r2(sy(vals.y[r] + jy))} r={1.9} fill={COL_PT} fillOpacity={0.42} />;
              })}
              <path d={linePath(sGrid, curve, sx, sy)} fill="none" stroke="var(--ink-2)" strokeWidth={1.8} />
              {sim.cols
                .filter((c) => c.s >= sLo && c.s <= sHi && c.c >= 25)
                .map((c) => (
                  <rect key={c.s} x={r2(sx(c.s) - 3.5)} y={r2(sy(c.m) - 3.5)} width={7} height={7} transform={`rotate(45 ${r2(sx(c.s))} ${r2(sy(c.m))})`} fill="var(--viz-surface)" stroke={COL_COND} strokeWidth={1.8} />
                ))}
              <SvgText x={wL - mL.r - 4} y={sy(g) - 6} anchor="end" color={COL_MEAN} size={10.5}>
                {`g(λ) = ${f2(g, 3)}`}
              </SvgText>
            </Frame>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Its distribution' : 'Su distribución'}</div>
          <div ref={refR} style={{ minWidth: 0 }}>
            <Frame width={wR} height={H} m={mR} sx={sxR} sy={sy} xTicks={[]} yTicks={[]} ariaLabel={en ? 'Horizontal histogram of estimator value' : 'Histograma horizontal del valor del estimador'} xLabel={en ? 'frequency' : 'frecuencia'}>
              {Array.from(vals.bins).map((b, i) =>
                b > 0 ? <rect key={i} x={mR.l} y={sy((i + 1) / NB)} width={Math.max(0.6, sxR(b / R) - mR.l)} height={Math.max(0.6, sy(i / NB) - sy((i + 1) / NB) - 0.5)} fill={COL_PT} fillOpacity={0.5} /> : null,
              )}
              <line x1={mR.l} x2={wR - mR.r} y1={sy(vals.m)} y2={sy(vals.m)} stroke={COL_MEAN} strokeWidth={2.2} />
              <line x1={wR - mR.r - 5} x2={wR - mR.r - 5} y1={sy(Math.max(-0.05, vals.m - sdNow))} y2={sy(Math.min(1.07, vals.m + sdNow))} stroke="var(--viz-3)" strokeWidth={3.5} strokeLinecap="round" />
            </Frame>
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'replicates' : 'réplicas', color: COL_PT, kind: 'dot' },
            { label: '$\\E[\\delta_0 \\given S = s] = ((n-1)/n)^s$', color: 'var(--ink-2)', kind: 'line' },
            { label: en ? 'diamonds: empirical mean of each column' : 'rombos: media empírica de cada columna', color: COL_COND, kind: 'dot' },
            { label: en ? 'estimator mean' : 'media del estimador', color: COL_MEAN, kind: 'line' },
            { label: en ? '±1 standard deviation' : '±1 desviación típica', color: 'var(--viz-3)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
