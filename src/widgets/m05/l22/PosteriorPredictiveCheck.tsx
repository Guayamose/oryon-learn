import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, Legend, RichText, Callout, Button, rng } from '@/widgets/kit';
import { Frame, SvgText, useNarrow, useWidth, panelTitle, scaleOf, linearTicks, f2, poissonDraw, gammaDraw } from './lib';

/*
  Interactivo 5 de m05-l22: comprobación predictiva posterior.
  Pregunta: ¿qué estadísticos delatan que un modelo de Poisson no sirve para recuentos con exceso de ceros?
  Datos: n = 80 recuentos de una Poisson(3) inflada con ceros (fracción π de ceros estructurales).
  Modelo: Poisson con prior de Jeffreys, λ ~ Gamma(½, 0) impropio, de modo que λ | y ~ Gamma(Σy + ½, n).
  Se simulan 1000 réplicas: λ⁽ˢ⁾ del posterior e y_rep ~ Poisson(λ⁽ˢ⁾)ⁿ. Izquierda: frecuencias observadas frente
  a la banda del 90 % de las réplicas. Derecha: la distribución de T(y_rep) para el estadístico elegido y el
  valor observado T(y), con el valor p predictivo posterior P(T(y_rep) ≥ T(y) | y).
  La media es (casi) suficiente para λ: el modelo la reproduce siempre y su p_B ronda 0.5 aunque el modelo
  sea falso. La varianza y la proporción de ceros, que el modelo no ajusta directamente, lo delatan.
*/

type Stat = 'media' | 'varianza' | 'ceros' | 'max';
const NOBS = 80;
const REPS = 1000;
const LAM = 3;
const KMAX = 11;
const C_OBS = 'var(--viz-1)';
const C_REP = 'var(--viz-2)';
const C_TAIL = 'var(--viz-5)';

const LABEL: Record<Stat, string> = { media: 'media', varianza: 'varianza', ceros: 'proporción de ceros', max: 'máximo' };
const DE: Record<Stat, string> = { media: 'de la media', varianza: 'de la varianza', ceros: 'de la proporción de ceros', max: 'del máximo' };
const OBS: Record<Stat, string> = { media: 'observada', varianza: 'observada', ceros: 'observada', max: 'observado' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function statsOf(y: ArrayLike<number>): [number, number, number, number] {
  const n = y.length;
  let s = 0;
  let z = 0;
  let mx = 0;
  for (let i = 0; i < n; i++) {
    s += y[i];
    if (y[i] === 0) z++;
    if (y[i] > mx) mx = y[i];
  }
  const m = s / n;
  let v = 0;
  for (let i = 0; i < n; i++) v += (y[i] - m) ** 2;
  return [m, v / (n - 1), z / n, mx];
}
const IDX: Record<Stat, number> = { media: 0, varianza: 1, ceros: 2, max: 3 };

export default function PosteriorPredictiveCheck({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const labelsEn: Record<Stat, string> = { media: 'mean', varianza: 'variance', ceros: 'zero proportion', max: 'maximum' };
  const narrow = useNarrow();
  const [pi, setPi] = useState(0.3);
  const [seed, setSeed] = useState(1);
  const [stat, setStat] = useState<Stat>('ceros');
  const [refA, wA] = useWidth<HTMLDivElement>(360, 240);
  const [refB, wB] = useWidth<HTMLDivElement>(360, 240);

  /* flujo fijo de uniformes y de Poisson: al mover π solo cambia qué recuentos se vuelven ceros */
  const raw = useMemo(() => {
    const g = rng(5000 + seed * 31);
    const u = Float64Array.from({ length: NOBS }, () => g.uniform());
    const ys = Float64Array.from({ length: NOBS }, () => poissonDraw(LAM, g));
    return { u, ys };
  }, [seed]);
  const y = useMemo(() => Float64Array.from(raw.ys, (v, i) => (raw.u[i] < pi ? 0 : v)), [raw, pi]);

  const sim = useMemo(() => {
    let S = 0;
    for (const v of y) S += v;
    const a = S + 0.5;
    const g = rng(91 + seed * 7);
    const T = [new Float64Array(REPS), new Float64Array(REPS), new Float64Array(REPS), new Float64Array(REPS)];
    const freq: Float64Array[] = Array.from({ length: KMAX + 1 }, () => new Float64Array(REPS));
    const yr = new Float64Array(NOBS);
    for (let s = 0; s < REPS; s++) {
      const lam = gammaDraw(a, g) / NOBS;
      for (let i = 0; i < NOBS; i++) {
        yr[i] = poissonDraw(lam, g);
        freq[Math.min(KMAX, yr[i])][s]++;
      }
      const t = statsOf(yr);
      for (let j = 0; j < 4; j++) T[j][s] = t[j];
    }
    const band = freq.map((f) => {
      const srt = Array.from(f).sort((p, q) => p - q);
      return [srt[Math.floor(0.05 * REPS)], srt[Math.floor(0.5 * REPS)], srt[Math.floor(0.95 * REPS) - 1]];
    });
    return { T, band, lamMean: a / NOBS };
  }, [y, seed]);

  const obs = statsOf(y);
  const tObs = obs[IDX[stat]];
  const tRep = sim.T[IDX[stat]];
  let ge = 0;
  for (const v of tRep) if (v >= tObs - 1e-12) ge++;
  const pB = ge / REPS;
  const pAll = (['media', 'varianza', 'ceros', 'max'] as Stat[]).map((st) => {
    const t = obs[IDX[st]];
    let c = 0;
    for (const v of sim.T[IDX[st]]) if (v >= t - 1e-12) c++;
    return c / REPS;
  });

  /* panel A: frecuencias observadas y banda de las réplicas */
  const obsFreq = new Float64Array(KMAX + 1);
  for (const v of y) obsFreq[Math.min(KMAX, v)]++;
  const hA = narrow ? 220 : 260;
  const mA = { l: 34, r: 10, t: 12, b: 34 };
  const fmax = Math.max(...obsFreq, ...sim.band.map((b) => b[2])) * 1.1;
  const sxA = scaleOf(-0.6, KMAX + 0.6, mA.l, wA - mA.r);
  const syA = scaleOf(0, fmax, hA - mA.b, mA.t);
  const bw = Math.max(4, sxA(1) - sxA(0));

  /* panel B: distribución de T(y_rep) */
  const hB = hA;
  const mB = { l: 14, r: 12, t: 12, b: 34 };
  let lo = Math.min(tObs, ...tRep);
  let hi = Math.max(tObs, ...tRep);
  const discrete = stat === 'max' || stat === 'ceros';
  const step = stat === 'max' ? 1 : stat === 'ceros' ? 1 / NOBS : (hi - lo) / 34 || 0.1;
  lo -= step;
  hi += step;
  const nb = Math.max(1, Math.round((hi - lo) / step));
  const counts = new Float64Array(nb + 1);
  for (const v of tRep) counts[Math.min(nb, Math.max(0, Math.round((v - lo) / step - (discrete ? 0 : 0.5))))]++;
  const cmax = Math.max(...counts) * 1.12;
  const sxB = scaleOf(lo - step / 2, hi + step / 2, mB.l, wB - mB.r);
  const syB = scaleOf(0, cmax, hB - mB.b, mB.t);
  const binX = (k: number) => lo + (k + (discrete ? 0 : 0.5)) * step;

  const tone = pB < 0.025 || pB > 0.975 ? 'warn' : 'info';
  const msg =
    stat === 'media'
      ? `La media observada (${f2(obs[0], 2)}) cae en el centro de las réplicas, $p_B = ${f2(pB, 2)}$, sea cual sea $\\pi$. El modelo ajusta $\\lambda$ precisamente para reproducir la media: este estadístico no puede delatarlo.`
      : pB < 0.025 || pB > 0.975
        ? `El valor observado ${DE[stat]} (${f2(tObs, 2)}) está ${pB < 0.025 ? 'por encima' : 'por debajo'} de casi todas las réplicas: $p_B = ${f2(pB, 3)}$. Los datos tienen algo que la Poisson no puede generar.`
        : `Con este estadístico los datos son compatibles con el modelo ($p_B = ${f2(pB, 2)}$). ${pi > 0.1 ? 'Prueba con otro: el exceso de ceros está ahí.' : 'Con $\\pi$ pequeño el modelo es casi correcto.'}`;
  const msgEn = stat === 'media'
    ? `The observed mean (${f2(obs[0], 2)}) falls in the center of the replications, $p_B = ${f2(pB, 2)}$, regardless of $\\pi$. The model fits $\\lambda$ specifically to reproduce the mean: this statistic cannot reveal the problem.`
    : pB < 0.025 || pB > 0.975
      ? `The observed ${labelsEn[stat]} (${f2(tObs, 2)}) is ${pB < 0.025 ? 'above' : 'below'} almost all replications: $p_B = ${f2(pB, 3)}$. The data contain something the Poisson model cannot generate.`
      : `For this statistic the data are compatible with the model ($p_B = ${f2(pB, 2)}$). ${pi > 0.1 ? 'Try another: the excess zeros are there.' : 'With small $\\pi$ the model is almost correct.'}`;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setPi(0.3);
        setSeed(1);
        setStat('ceros');
      }}
      hint={en ? 'Choose the discrepancy statistic and compare its observed value (line) with its distribution across replications. Set $\\pi$ to 0 to see how $p_B$ behaves when the model is correct.' : 'Elige el estadístico de discrepancia y compara su valor observado (línea) con su distribución en las réplicas. Lleva $\\pi$ a 0 para ver cómo se comportan los $p_B$ cuando el modelo es correcto.'}
      controls={
        <>
          <Segmented
            label={en ? 'Statistic $T(y)$' : 'Estadístico $T(y)$'}
            value={stat}
            options={[
              { value: 'media', label: en ? 'mean' : 'media' },
              { value: 'varianza', label: en ? 'variance' : 'varianza' },
              { value: 'ceros', label: en ? 'zeros' : 'ceros' },
              { value: 'max', label: en ? 'maximum' : 'máximo' },
            ]}
            onChange={setStat}
          />
          <Slider label={en ? 'Fraction of structural zeros $\\pi$' : 'Fracción de ceros estructurales $\\pi$'} value={pi} min={0} max={0.5} step={0.01} onChange={setPi} format={(v) => f2(v, 2)} />
          <div>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another sample' : 'Otra muestra'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Posterior mean of $\\lambda$' : 'Media posterior de $\\lambda$'} value={f2(sim.lamMean, 3)} />
          <Readout label={en ? `Observed ${labelsEn[stat]} | median across replications` : `${cap(LABEL[stat])} ${OBS[stat]} | mediana en las réplicas`} value={`${f2(tObs, 3)} | ${f2(Array.from(tRep).sort((a, b) => a - b)[REPS / 2], 3)}`} />
          <Readout label="$p_B = \Pr(T(y^{\text{rep}}) \ge T(y) \given y)$" value={f2(pB, 3)} emphasis color={C_TAIL} />
          <Readout label={en ? '$p_B$ for mean | variance | zeros | maximum' : '$p_B$ de media | varianza | ceros | máximo'} value={pAll.map((v) => f2(v, 2)).join(' | ')} />
          <Callout tone={tone}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.6rem 1.1rem' }}>
        <div style={{ minWidth: 0 }} ref={refA}>
          <div style={panelTitle}>
            <RichText text={en ? `Observed frequencies ($n = ${NOBS}$) and 90% band of replications` : `Frecuencias observadas ($n = ${NOBS}$) y banda del 90 % de las réplicas`} />
          </div>
          <Frame width={wA} height={hA} m={mA} sx={sxA} sy={syA} xTicks={Array.from({ length: KMAX + 1 }, (_, k) => ({ v: k, label: k === KMAX ? `${KMAX}+` : narrow && k % 2 ? '' : String(k) }))} yTicks={linearTicks(0, fmax, 4)} xLabel={en ? 'count y' : 'recuento y'} ariaLabel={en ? 'Observed frequencies versus posterior predictive band' : 'Frecuencias observadas frente a la banda predictiva posterior'}>
            {Array.from(obsFreq, (f, k) => (
              <rect key={`o${k}`} x={sxA(k) - bw * 0.36} y={syA(f)} width={bw * 0.72} height={Math.max(0, syA(0) - syA(f))} fill={C_OBS} fillOpacity={0.55} />
            ))}
            {sim.band.map((b, k) => (
              <g key={`b${k}`}>
                <line x1={sxA(k)} x2={sxA(k)} y1={syA(b[0])} y2={syA(b[2])} stroke={C_REP} strokeWidth={Math.max(3, bw * 0.22)} strokeOpacity={0.55} strokeLinecap="round" />
                <circle cx={sxA(k)} cy={syA(b[1])} r={3} fill={C_REP} />
              </g>
            ))}
          </Frame>
        </div>
        <div style={{ minWidth: 0 }} ref={refB}>
          <div style={panelTitle}>
            <RichText text={en ? `${cap(labelsEn[stat])} in ${REPS} replications versus observed value` : `${cap(LABEL[stat])} en ${REPS} réplicas frente al valor observado`} />
          </div>
          <Frame width={wB} height={hB} m={mB} sx={sxB} sy={syB} xTicks={linearTicks(lo, hi, narrow ? 4 : 5)} yTicks={[]} xLabel={`T(y) = ${en ? labelsEn[stat] : LABEL[stat]}`} ariaLabel={en ? 'Posterior predictive distribution of the discrepancy statistic' : 'Distribución predictiva posterior del estadístico de discrepancia'}>
            {Array.from(counts, (c, k) => {
              const xc = binX(k);
              const x0 = sxB(xc - step / 2);
              const x1 = sxB(xc + step / 2);
              const inTail = xc >= tObs - 1e-9;
              return <rect key={k} x={x0 + 0.4} y={syB(c)} width={Math.max(0.6, x1 - x0 - 0.8)} height={Math.max(0, syB(0) - syB(c))} fill={inTail ? C_TAIL : C_REP} fillOpacity={inTail ? 0.7 : 0.5} />;
            })}
            <line x1={sxB(tObs)} x2={sxB(tObs)} y1={mB.t} y2={hB - mB.b} stroke="var(--ink)" strokeWidth={2} />
            <SvgText x={sxB(tObs) + (sxB(tObs) > wB * 0.7 ? -5 : 5)} y={mB.t + 12} anchor={sxB(tObs) > wB * 0.7 ? 'end' : 'start'} size={10.5} color="var(--ink)">
              {`T(y) = ${f2(tObs, 2)}`}
            </SvgText>
            <SvgText x={sxB(tObs) + (sxB(tObs) > wB * 0.7 ? -5 : 5)} y={mB.t + 26} anchor={sxB(tObs) > wB * 0.7 ? 'end' : 'start'} size={10.5} color={C_TAIL}>
              {`p_B = ${f2(pB, 3)}`}
            </SvgText>
          </Frame>
        </div>
      </div>
      <div style={{ marginTop: '0.35rem' }}>
        <Legend
          items={[
            { label: en ? 'observed data' : 'datos observados', color: C_OBS, kind: 'area' },
            { label: en ? 'replications: median and 5%–95% band' : 'réplicas: mediana y banda del 5 % al 95 %', color: C_REP, kind: 'line' },
            { label: en ? 'replications with $T(y^{\\text{rep}}) \\ge T(y)$' : 'réplicas con $T(y^{\\text{rep}}) \\ge T(y)$', color: C_TAIL, kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}

