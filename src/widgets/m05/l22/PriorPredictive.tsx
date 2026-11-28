import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, linePath, f2, pctf, sci, sigmoid, grid } from './lib';

/*
  Interactivo 4 de m05-l22: simulación predictiva a priori de una regresión logística.
  Pregunta: ¿es «poco informativo» un prior N(0, s²) muy ancho sobre los coeficientes?
  Se simulan 4000 pares (β, x) con β ~ N(0, s² I_d) y x ~ N(0, I_d) (predictores estandarizados) y se
  dibuja la distribución de la probabilidad implicada p = σ(βᵀx). Con s grande casi toda la masa se va a p ≈ 0
  y p ≈ 1: el prior «vago» en β es muy informativo (y absurdo) en la escala de los datos. Con d grande el
  problema empeora, porque Var(βᵀx) = d s²; dividir la escala por √d lo corrige.
*/

const N = 4000;
const DMAX = 20;
const BINS = 40;
const NCURVES = 24;
const C_BAR = 'var(--viz-1)';
const C_EXT = 'var(--viz-8)';
const C_CURVE = 'var(--viz-2)';

export default function PriorPredictive({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [logS, setLogS] = useState(1);
  const [d, setD] = useState<'1' | '5' | '20'>('5');
  const [scaled, setScaled] = useState<'fija' | 'raiz'>('fija');
  const [refA, wA] = useWidth<HTMLDivElement>(420, 260);
  const [refB, wB] = useWidth<HTMLDivElement>(300, 240);

  /* u_d = Σ_{j<d} z_j x_j con z, x normales estándar; η = s·u_d */
  const base = useMemo(() => {
    const g = rng(20171);
    const u: Record<string, Float64Array> = { '1': new Float64Array(N), '5': new Float64Array(N), '20': new Float64Array(N) };
    for (let i = 0; i < N; i++) {
      let acc = 0;
      for (let j = 0; j < DMAX; j++) {
        acc += g.normal() * g.normal();
        if (j === 0) u['1'][i] = acc;
        if (j === 4) u['5'][i] = acc;
        if (j === 19) u['20'][i] = acc;
      }
    }
    const gc = rng(77);
    const slopes = Float64Array.from({ length: NCURVES }, () => gc.normal());
    return { u, slopes };
  }, []);

  const s = 10 ** logS;
  const dn = Number(d);
  const sEff = scaled === 'raiz' ? s / Math.sqrt(dn) : s;

  const stats = useMemo(() => {
    const u = base.u[d];
    const counts = new Float64Array(BINS);
    let ext = 0;
    let mid = 0;
    for (let i = 0; i < N; i++) {
      const p = sigmoid(sEff * u[i]);
      if (p < 0.01 || p > 0.99) ext++;
      if (p > 0.1 && p < 0.9) mid++;
      counts[Math.min(BINS - 1, Math.floor(p * BINS))]++;
    }
    return { counts, ext: ext / N, mid: mid / N };
  }, [base, d, sEff]);

  /* panel A: histograma de p */
  const hA = narrow ? 220 : 260;
  const mA = { l: 40, r: 10, t: 12, b: 34 };
  const dens = Array.from(stats.counts, (c) => c / (N / BINS));
  const ymax = Math.max(3, Math.min(14, Math.max(...dens) * 1.08));
  const sxA = scaleOf(0, 1, mA.l, wA - mA.r);
  const syA = scaleOf(0, ymax, hA - mA.b, mA.t);

  /* panel B: curvas p(x₁) = σ(β₁ x₁) */
  const hB = hA;
  const mB = { l: 34, r: 10, t: 12, b: 34 };
  const xs = useMemo(() => grid(-3, 3, 121), []);
  const sxB = scaleOf(-3, 3, mB.l, wB - mB.r);
  const syB = scaleOf(0, 1, hB - mB.b, mB.t);

  const msg =
    stats.ext > 0.5
      ? `Con $\\beta_j \\sim \\Normal(0, ${f2(sEff, 2)}^2)$, el ${pctf(stats.ext, 0)} de los individuos simulados tiene una probabilidad por debajo del 1 % o por encima del 99 %. Antes de ver un dato, este prior «vago» ya afirma que el resultado es casi determinista: es muy informativo en la escala que importa.`
      : stats.ext > 0.15
        ? `Todavía un ${pctf(stats.ext, 0)} de probabilidades extremas: plausible solo si de verdad esperas predictores muy potentes.`
        : `Prior débilmente informativo: solo un ${pctf(stats.ext, 1)} de probabilidades extremas y un ${pctf(stats.mid, 0)} entre 0.1 y 0.9. Descarta efectos absurdos sin imponer un valor concreto.`;
  const msgEn = stats.ext > 0.5
    ? `With $\\beta_j \\sim \\Normal(0, ${f2(sEff, 2)}^2)$, ${pctf(stats.ext, 0)} of simulated individuals have probability below 1% or above 99%. Before seeing any data, this “vague” prior already says the outcome is almost deterministic: it is highly informative on the relevant scale.`
    : stats.ext > 0.15 ? `There are still ${pctf(stats.ext, 0)} extreme probabilities: plausible only if you really expect very powerful predictors.`
      : `Weakly informative prior: only ${pctf(stats.ext, 1)} extreme probabilities and ${pctf(stats.mid, 0)} between 0.1 and 0.9. It rules out absurd effects without imposing a specific value.`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setLogS(1);
        setD('5');
        setScaled('fija');
      }}
      hint={en ? 'Lower the prior scale $s$ and watch the histogram change from a U with mass at the edges to a bell. Then increase $d$ and try dividing the scale by $\\sqrt{d}$.' : 'Baja la escala $s$ del prior y observa cómo el histograma pasa de una U con la masa en los bordes a una campana. Después sube $d$ y prueba a dividir la escala por $\\sqrt{d}$.'}
      controls={
        <>
          <Slider label={en ? 'Prior scale for each coefficient, $s$' : 'Escala del prior de cada coeficiente, $s$'} value={logS} min={-1} max={1.3} step={0.02} onChange={setLogS} format={(v) => sci(10 ** v, 2)} />
          <Segmented
            label={en ? 'Number of predictors $d$' : 'Número de predictores $d$'}
            value={d}
            options={[
              { value: '1', label: '1' },
              { value: '5', label: '5' },
              { value: '20', label: '20' },
            ]}
            onChange={setD}
          />
          <Segmented
            label={en ? 'Scale used' : 'Escala usada'}
            value={scaled}
            options={[
              { value: 'fija', label: '$s$' },
              { value: 'raiz', label: '$s/\\sqrt{d}$' },
            ]}
            onChange={setScaled}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Standard deviation of $\\eta = \\vb{x}\\T\\vb{\\beta}$' : 'Desviación típica de $\\eta = \\vb{x}\\T\\vb{\\beta}$'} value={f2(sEff * Math.sqrt(dn), 2)} />
          <Readout label={en ? 'Fraction with $p < 0.01$ or $p > 0.99$' : 'Fracción con $p < 0.01$ o $p > 0.99$'} value={pctf(stats.ext, 1)} color={C_EXT} emphasis={stats.ext > 0.3} />
          <Readout label={en ? 'Fraction with $0.1 < p < 0.9$' : 'Fracción con $0.1 < p < 0.9$'} value={pctf(stats.mid, 1)} />
          <Callout tone={stats.ext > 0.3 ? 'warn' : stats.ext > 0.15 ? 'info' : 'good'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.35fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }} ref={refA}>
          <div style={panelTitle}>
            <RichText text={en ? `Implied probability $p = \\sigma(\\vb{x}\\T\\vb{\\beta})$ in ${N} prior simulations` : `Probabilidad implicada $p = \\sigma(\\vb{x}\\T\\vb{\\beta})$ en ${N} simulaciones del prior`} />
          </div>
          <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={linearTicks(0, 1, 5)} yTicks={linearTicks(0, ymax, 4)} xLabel="p" ariaLabel={en ? 'Histogram of probabilities implied by the prior' : 'Histograma de las probabilidades implicadas por el prior'}>
            {dens.map((v, k) => {
              const edge = k === 0 || k === BINS - 1;
              const x0 = sxA(k / BINS);
              const x1 = sxA((k + 1) / BINS);
              const top = syA(Math.min(v, ymax));
              return <rect key={k} x={x0 + 0.5} y={top} width={Math.max(0, x1 - x0 - 1)} height={Math.max(0, syA(0) - top)} fill={edge ? C_EXT : C_BAR} fillOpacity={edge ? 0.85 : 0.55} />;
            })}
            <line x1={sxA(0)} x2={sxA(1)} y1={syA(1)} y2={syA(1)} stroke="var(--ink-3)" strokeWidth={1} strokeDasharray="4 3" />
            {dens[0] > ymax && (
              <SvgText x={sxA(0.5 / BINS) + 6} y={mA.t + 12} size={10.5} color={C_EXT}>
                {`↑ ${f2(dens[0], 1)}`}
              </SvgText>
            )}
            {dens[BINS - 1] > ymax && (
              <SvgText x={sxA(1 - 0.5 / BINS) - 6} y={mA.t + 12} anchor="end" size={10.5} color={C_EXT}>
                {`${f2(dens[BINS - 1], 1)} ↑`}
              </SvgText>
            )}
          </Frame>
        </div>
        <div style={{ minWidth: 0 }} ref={refB}>
          <div style={panelTitle}>
            <RichText text={en ? `${NCURVES} curves $p(x_1) = \\sigma(\\beta_1 x_1)$ simulated from the prior` : `${NCURVES} curvas $p(x_1) = \\sigma(\\beta_1 x_1)$ simuladas del prior`} />
          </div>
          <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(-3, 3, 6)} yTicks={linearTicks(0, 1, 4)} xLabel={en ? 'x₁ (standardized)' : 'x₁ (estandarizada)'} ariaLabel={en ? 'Logistic curves simulated from the prior' : 'Curvas logísticas simuladas desde el prior'}>
            {Array.from(base.slopes, (z, i) => (
              <path key={i} d={linePath(xs, Float64Array.from(xs, (x) => sigmoid(sEff * z * x)), sxB, syB)} fill="none" stroke={C_CURVE} strokeWidth={1.4} strokeOpacity={0.6} />
            ))}
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'histogram of $p$ (density)' : 'histograma de $p$ (densidad)', color: C_BAR, kind: 'area' },
            { label: en ? 'extreme bins, $p < 0.025$ or $p > 0.975$' : 'casillas extremas, $p < 0.025$ o $p > 0.975$', color: C_EXT, kind: 'area' },
            { label: en ? 'uniform density for reference' : 'densidad uniforme como referencia', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
