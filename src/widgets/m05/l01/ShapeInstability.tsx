import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, Curve, PointMark, Slider, Segmented, Button, Readout, Callout, Legend, RichText, rng, ROLE, type Vec2 } from '@/widgets/kit';
import { excessKurtosis, skewness, sorted, quantile7, studentT, laplace, logNormal } from './stats';
import { num, big, Box, XAxis, YAxis, PlotText, PlotTitle, niceTicks, useNarrow } from './lib';

/*
  Interactivo 5 de m05-l01: la curtosis (y la asimetría) muestral son estadísticos nerviosos.
  Pregunta: ¿cuántos datos hacen falta para que g₂ (o g₁) se parezca a su valor poblacional?
  Para cada distribución se repiten muchas muestras de tamaño n y se dibuja el histograma de g₂ (izquierda) y cómo
  evolucionan su mediana y su banda 10 %-90 % con n (derecha). Con colas pesadas la banda es enorme, el centro queda
  por debajo del valor teórico y el límite g₂ ≤ n − 5 + 1/(n − 1) impide acercarse a él con n pequeña.
*/

type Dist = 'normal' | 'laplace' | 't5' | 't3' | 'lognormal';
type Stat = 'kurt' | 'skew';

const DISTS: Record<Dist, { label: string; draw: (r: ReturnType<typeof rng>) => number; kurt: number | null; skew: number | null; note: string }> = {
  normal: { label: 'Normal', draw: (r) => r.normal(), kurt: 0, skew: 0, note: 'colas ligeras' },
  laplace: { label: 'Laplace', draw: (r) => laplace(r), kurt: 3, skew: 0, note: 'colas exponenciales' },
  t5: { label: 't con 5 g. l.', draw: (r) => studentT(r, 5), kurt: 6, skew: 0, note: 'cuarto momento finito pero octavo infinito' },
  t3: { label: 't con 3 g. l.', draw: (r) => studentT(r, 3), kurt: null, skew: null, note: 'sin cuarto momento (ni tercero)' },
  lognormal: { label: 'Lognormal (σ = 1)', draw: (r) => logNormal(r, 1), kurt: 110.94, skew: 6.185, note: 'colas muy pesadas y asimétricas' },
};

const NGRID = [10, 20, 50, 100, 200, 400, 700, 1000];
const REPS = 150;
const REPS_HIST = 300;

function replicate(dist: Dist, stat: Stat, n: number, reps: number, seed: number) {
  const r = rng(1000 + seed * 7919 + n);
  const f = stat === 'kurt' ? excessKurtosis : skewness;
  const buf = new Array<number>(n);
  const out: number[] = [];
  for (let k = 0; k < reps; k++) {
    for (let i = 0; i < n; i++) buf[i] = DISTS[dist].draw(r);
    out.push(f(buf));
  }
  return Array.from(sorted(out));
}

export default function ShapeInstability({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [dist, setDist] = useState<Dist>('laplace');
  const [stat, setStat] = useState<Stat>('kurt');
  const [logN, setLogN] = useState(2);
  const [seed, setSeed] = useState(0);
  const narrow = useNarrow();

  const n = Math.round(Math.pow(10, logN));
  const truth = stat === 'kurt' ? DISTS[dist].kurt : DISTS[dist].skew;

  const grid = useMemo(
    () =>
      NGRID.map((m) => {
        const v = replicate(dist, stat, m, REPS, seed);
        return { n: m, med: quantile7(v, 0.5), lo: quantile7(v, 0.1), hi: quantile7(v, 0.9) };
      }),
    [dist, stat, seed],
  );
  const vals = useMemo(() => replicate(dist, stat, n, REPS_HIST, seed), [dist, stat, n, seed]);

  const med = quantile7(vals, 0.5);
  const q10 = quantile7(vals, 0.1);
  const q90 = quantile7(vals, 0.9);

  // dominio vertical común (valores del estadístico)
  const top0 = Math.max(...grid.map((g) => g.hi), q90, truth !== null && truth < 3 * Math.max(...grid.map((g) => g.hi), 1) ? truth : 0, 1);
  const bot0 = Math.min(...grid.map((g) => g.lo), q10, 0);
  const span = top0 - bot0;
  const dHi = top0 + 0.12 * span;
  const dLo = bot0 - 0.08 * span;

  // histograma: dominio propio (del 1 % al 99 % de los valores simulados, más el valor teórico si está cerca)
  const BINS = 28;
  let hLo = quantile7(vals, 0.01);
  let hHi = quantile7(vals, 0.99);
  if (truth !== null) {
    hLo = Math.min(hLo, truth);
    if (truth <= 2.5 * Math.max(hHi, 1)) hHi = Math.max(hHi, truth);
  }
  hLo = Math.min(hLo, 0);
  const hSpan = Math.max(hHi - hLo, 1e-6);
  const hdHi = hHi + 0.06 * hSpan;
  const hdLo = hLo - 0.04 * hSpan;
  const bw = (hdHi - hdLo) / BINS;
  const counts = new Array<number>(BINS).fill(0);
  let outside = 0;
  for (const v of vals) {
    const j = Math.floor((v - hdLo) / bw);
    if (j >= 0 && j < BINS) counts[j]++;
    else outside++;
  }
  const cmax = Math.max(...counts, 1) * 1.12;
  const H = narrow ? 230 : 270;
  const yLo = (-cmax * 26) / (H - 26 - 10);

  const boundAt = (m: number) => (stat === 'kurt' ? m - 5 + 1 / (m - 1) : (m - 2) / Math.sqrt(m - 1));
  const bound = boundAt(n);
  const lx = (m: number) => Math.log10(m);
  const xLoR = 0.25;
  const xHiR = 3.3;
  const tickX = [1, 2, 3];
  const yTicks = niceTicks(dLo, dHi, 5);
  const hTicks = niceTicks(hdLo, hdHi, 6);

  const statName = stat === 'kurt' ? 'g_2' : 'g_1';
  const trueTxt = truth === null ? (en ? 'does not exist' : 'no existe') : num(truth, truth > 20 ? 1 : 2);

  return (
    <Widget locale={locale}
      onReset={() => {
        setDist('laplace');
        setStat('kurt');
        setLogN(2);
        setSeed(0);
      }}
      hint={en ? 'Increase $n$ and watch the band narrow, if it does. Switch to heavier tails and compare with the theoretical-value line.' : 'Sube $n$ y mira cómo se estrecha la banda (si es que lo hace). Cambia a colas más pesadas y compara con la línea del valor teórico.'}
      controls={
        <>
          <Segmented<Stat>
            label={en ? 'Statistic' : 'Estadístico'}
            value={stat}
            onChange={setStat}
            options={[
              { value: 'kurt', label: en ? 'Kurtosis $g_2$' : 'Curtosis $g_2$' },
              { value: 'skew', label: en ? 'Skewness $g_1$' : 'Asimetría $g_1$' },
            ]}
          />
          <Segmented<Dist> label={en ? 'Distribution' : 'Distribución'} value={dist} onChange={setDist} options={(Object.keys(DISTS) as Dist[]).map((k) => ({ value: k, label: en ? ({ normal: 'Normal', laplace: 'Laplace', t5: 't with 5 d.f.', t3: 't with 3 d.f.', lognormal: 'Lognormal (σ = 1)' } as Record<Dist, string>)[k] : DISTS[k].label }))} />
          <Slider label={en ? 'Sample size $n$' : 'Tamaño de muestra $n$'} value={logN} min={1} max={3} step={0.02} onChange={setLogN} format={() => String(n)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another batch of samples' : 'Otra tanda de muestras'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? `Theoretical value of $${statName}$` : `Valor teórico de $${statName}$`} value={trueTxt} color="var(--ink-2)" />
          <Readout label={en ? `Median of $${statName}$ with $n = ${n}$` : `Mediana de $${statName}$ con $n = ${n}$`} value={num(med, 2)} color={ROLE.data} emphasis />
          <Readout label={en ? '10 %-90 % band' : 'Banda 10 %-90 %'} value={`${num(q10, 2)} ${en ? 'to' : 'a'} ${num(q90, 2)}`} />
          <Readout label={en ? `Maximum possible bound with $n = ${n}$` : `Cota máxima posible con $n = ${n}$`} value={num(bound, 1)} />
          <Callout tone={truth !== null && Math.abs(med - truth) < 0.15 * Math.max(1, Math.abs(truth)) && q90 - q10 < 0.5 * Math.max(1, Math.abs(truth)) ? 'good' : 'warn'}>
            <RichText
              text={
                truth === null
                  ? (en ? `The $t$ distribution with 3 degrees of freedom has no fourth moment: $${statName}$ does not converge to a number and its median keeps growing with $n$.` : `La $t$ con 3 grados de libertad no tiene cuarto momento: $${statName}$ no converge a ningún número y su mediana sigue creciendo con $n$.`)
                  : (en ? `With ${({ normal: 'light tails', laplace: 'exponential tails', t5: 'finite fourth but infinite eighth moment', t3: 'no fourth or third moment', lognormal: 'very heavy asymmetric tails' } as Record<Dist, string>)[dist]}, the median of $${statName}$ is ${num(med, 2)} versus theoretical ${trueTxt}, and the central 80 % of samples ranges from ${num(q10, 2)} to ${num(q90, 2)}.` : `Con ${DISTS[dist].note}, la mediana de $${statName}$ está en ${num(med, 2)} frente al valor teórico ${trueTxt}, y el 80 % central de las muestras abarca de ${num(q10, 2)} a ${num(q90, 2)}.`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <PlotTitle>
            <RichText text={en ? `Histogram of ${REPS_HIST} values of $${statName}$ with $n = ${n}$` : `Histograma de ${REPS_HIST} valores de $${statName}$ con $n = ${n}$`} />
          </PlotTitle>
          <Plot x={[hdLo, hdHi]} y={[yLo, cmax]} equal={false} height={H} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 4 }} ariaLabel={en ? 'Histogram of the shape statistic across repeated samples' : 'Histograma del estadístico de forma en muestras repetidas'}>
            <XAxis at={0} ticks={hTicks} grid top={cmax} />
            {counts.map((c, j) => (
              <Box key={j} x0={hdLo + j * bw} x1={hdLo + (j + 1) * bw} y0={0} y1={c} fill={ROLE.data} fillOpacity={0.55} stroke={ROLE.data} strokeWidth={1} />
            ))}
            {truth !== null && truth >= hdLo && truth <= hdHi && <Segment from={[truth, 0]} to={[truth, cmax]} color="var(--ink)" width={2} dashed />}
            {truth !== null && truth > hdHi && (
              <PlotText at={[hdHi, cmax * 0.9]} anchor="end" offset={[-4, 0]}>
                {`${en ? 'theoretical value' : 'valor teórico'} ${trueTxt} →`}
              </PlotText>
            )}
            <Segment from={[med, 0]} to={[med, cmax * 0.92]} color={ROLE.model} width={3} />
          </Plot>
          {outside > 0 && (
            <div style={{ font: '500 0.75rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.1rem 0 0 0.3rem' }}>{outside} {en ? 'values fall outside the chart.' : 'valores caen fuera del gráfico.'}</div>
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <PlotTitle>
            <RichText text={en ? `Median and 10 %-90 % band of $${statName}$ by $n$ (${REPS} samples per point)` : `Mediana y banda 10 %-90 % de $${statName}$ según $n$ (${REPS} muestras por punto)`} />
          </PlotTitle>
          <Plot x={[xLoR, xHiR]} y={[dLo, dHi]} equal={false} height={H} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 4, bottom: 4 }} ariaLabel={en ? 'Statistic median and band versus sample size' : 'Evolución de la mediana y de la banda del estadístico con el tamaño de muestra'}>
            <YAxis at={0.7} ticks={yTicks} grid />
            <Segment from={[0.7, dLo]} to={[0.7, dHi]} color="var(--viz-axis)" width={1.25} />
            {tickX.map((t) => (
              <PlotText key={t} at={[t, dLo]} offset={[0, -13]} style={{ fontSize: 11, fontWeight: 500, fill: 'var(--viz-text)' }}>
                {`n = ${10 ** t}`}
              </PlotText>
            ))}
            {tickX.map((t) => (
              <Segment key={`g${t}`} from={[t, dLo]} to={[t, dHi]} color="var(--viz-grid)" width={1} />
            ))}
            {truth !== null && <Segment from={[0.7, truth]} to={[xHiR, truth]} color="var(--ink)" width={2} dashed />}
            <Curve points={[...grid.map((g) => [lx(g.n), g.hi] as Vec2), ...[...grid].reverse().map((g) => [lx(g.n), g.lo] as Vec2)]} closed color={ROLE.data} width={0.5} fill={ROLE.data} opacity={0.35} />
            <Curve points={grid.map((g) => [lx(g.n), g.med] as Vec2)} color={ROLE.model} width={2.5} />
            {grid.map((g) => (
              <PointMark key={g.n} at={[lx(g.n), g.med]} color={ROLE.model} r={3.5} />
            ))}
            <Segment from={[logN, dLo]} to={[logN, dHi]} color="var(--ink-3)" width={2} opacity={0.5} />
            <PointMark at={[logN, med]} color={ROLE.model} r={6} />
            <Curve points={NGRID.map((m) => [lx(m), boundAt(m)] as Vec2)} color="var(--viz-8)" width={1.25} dashed />
          </Plot>
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: en ? 'sample median' : 'mediana de las muestras', color: ROLE.model, kind: 'line' },
            { label: en ? '10 %-90 % band' : 'banda 10 %-90 %', color: ROLE.data, kind: 'area' },
            { label: en ? 'theoretical value' : 'valor teórico', color: 'var(--ink)', kind: 'dash' },
            { label: en ? 'maximum possible with $n$ observations' : 'máximo posible con $n$ datos', color: 'var(--viz-8)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
