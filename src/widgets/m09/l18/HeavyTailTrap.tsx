import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, LineChart, Button, useNarrow, pct, fmtCount } from '@/widgets/kit';
import { paretoSampler, Z95 } from './lib';

/*
  Interactivo 3 de m09-l18: la trampa de las colas pesadas.
  Pregunta: ¿qué le pasa a la media muestral y a su intervalo cuando la varianza es infinita?
  Modelo: X = U^{−1/α} (Pareto con x_m = 1): media α/(α − 1) para α > 1, varianza finita solo si α > 2.
  Trayectoria de una semilla hasta N = 10⁵ con Welford (media y varianza en streaming) en 61 puntos logarítmicos;
  cobertura del intervalo al 95 % medida con 400 réplicas independientes de N = 1000 muestras. Todo con rng(seed).
*/

const NMAX = 100_000;
const CHECK = Array.from({ length: 61 }, (_, j) => Math.round(10 ** (1 + (4 * j) / 60)));
const NCOV = 1000;
const RCOV = 400;
const C_MEAN = 'var(--viz-1)';
const C_BAD = 'var(--viz-8)';

export default function HeavyTailTrap({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [alpha, setAlpha] = useState(1.5);
  const [seed, setSeed] = useState(26);
  const mu = alpha / (alpha - 1);
  const finiteVar = alpha > 2;

  const run = useMemo(() => {
    const draw = paretoSampler(alpha, 7919 * seed + 13);
    const pts: [number, number][] = [];
    const band: [number, number, number][] = [];
    let m = 0;
    let M2 = 0;
    let max = 0;
    let iMax = 0;
    let sum = 0;
    let next = 0;
    let seAtJump = 0;
    let meanBeforeJump = 0;
    for (let n = 1; n <= NMAX; n++) {
      const x = draw();
      if (x > max) {
        max = x;
        iMax = n;
        seAtJump = n > 2 ? Math.sqrt(M2 / (n - 2) / (n - 1)) : NaN;
        meanBeforeJump = m;
      }
      sum += x;
      const dlt = x - m;
      m += dlt / n;
      M2 += dlt * (x - m);
      while (next < CHECK.length && CHECK[next] === n) {
        const se = Math.sqrt(M2 / (n - 1) / n);
        pts.push([n, m]);
        band.push([n, m - Z95 * se, m + Z95 * se]);
        next++;
      }
    }
    const se = Math.sqrt(M2 / (NMAX - 1) / NMAX);
    return { pts, band, mean: m, se, max, iMax, share: max / sum, seAtJump, meanBeforeJump };
  }, [alpha, seed]);

  const coverage = useMemo(() => {
    let hits = 0;
    for (let r = 0; r < RCOV; r++) {
      const draw = paretoSampler(alpha, 104729 + 31 * r);
      let m = 0;
      let M2 = 0;
      for (let n = 1; n <= NCOV; n++) {
        const x = draw();
        const dlt = x - m;
        m += dlt / n;
        M2 += dlt * (x - m);
      }
      const se = Math.sqrt(M2 / (NCOV - 1) / NCOV);
      if (Math.abs(m - mu) <= Z95 * se) hits++;
    }
    return hits / RCOV;
  }, [alpha, mu]);

  // dominio vertical: alrededor de la media real, recortando la banda
  const lo = Math.max(1, mu * 0.4);
  const hi = mu * 1.8;
  const clip = (v: number) => Math.min(hi, Math.max(lo, v));
  const inside = Math.abs(run.mean - mu) <= Z95 * run.se;

  return (
    <Widget locale={locale}
      onReset={() => {
        setAlpha(1.5);
        setSeed(26);
      }}
      hint={tr("Con α = 1.5, mira cómo la media se queda por debajo de la real durante mucho tiempo y salta de golpe. Cambia de semilla varias veces. Después sube α por encima de 2.", "With α = 1.5, see how the mean remains below the true mean for a long time and jumps suddenly. Change the seed several times. Then raise α above 2.")}
      controls={
        <>
          <Slider label={tr("Índice de cola $\\alpha$", "Tail index $\\alpha$")} value={alpha} min={1.1} max={3} step={0.05} onChange={setAlpha} format={(v) => v.toFixed(2)} />
          <Button onClick={() => setSeed((s) => s + 1)}>{tr('Otra semilla', 'Another seed')} ({seed})</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Media real α/(α − 1)", "True mean α/(α − 1)")} value={mu.toFixed(3)} />
          <Readout label={tr("Varianza", "Variance")} value={finiteVar ? ((alpha / ((alpha - 1) ** 2 * (alpha - 2))).toFixed(3)) : '∞'} color={finiteVar ? undefined : C_BAD} />
          <Readout label={`${tr('Media con', 'Mean with')} N = ${fmtCount(NMAX)}`} value={`${run.mean.toFixed(3)} ± ${(Z95 * run.se).toFixed(3)}`} emphasis color={inside ? C_MEAN : C_BAD} />
          <Readout label={`${tr('Peso en la suma de la mayor muestra', 'Share of the sum from the largest sample')} (${fmtCount(Math.round(run.max))}, ${tr('en', 'at')} n = ${fmtCount(run.iMax)})`} value={pct(run.share, 1)} />
          <Readout label={`${tr('Cobertura real del IC al 95 %', 'Actual 95% CI coverage')} (${RCOV} ${tr('réplicas', 'replicates')}, N = ${fmtCount(NCOV)})`} value={pct(coverage, 1)} color={coverage < 0.9 ? C_BAD : undefined} />
          <Callout tone={finiteVar ? 'good' : 'warn'}>
            <RichText
              text={
                locale === 'en' ? (finiteVar ? 'With $\\alpha > 2$ the variance is finite: the CLT applies and coverage approaches 95% as $N$ grows.' : `With $\\alpha \\le 2$ the variance is infinite: the estimated standard error is random and often too small. Right before its largest sample, this run had mean ${run.meanBeforeJump.toFixed(2)} and standard error ${Number.isFinite(run.seAtJump) ? run.seAtJump.toFixed(3) : '·'}.`) : finiteVar
                  ? 'Con $\\alpha > 2$ la varianza es finita: el TCL se aplica y la cobertura se acerca al 95 % al crecer $N$.'
                  : `Con $\\alpha \\le 2$ la varianza es infinita: el error estándar estimado es una cantidad aleatoria que suele quedarse corta. Justo antes de su mayor muestra, esta trayectoria tenía media ${run.meanBeforeJump.toFixed(2)} y error estándar ${Number.isFinite(run.seAtJump) ? run.seAtJump.toFixed(3) : '·'}.`
              }
            />
          </Callout>
        </>
      }
    >
      <LineChart
        height={narrow ? 260 : 320}
        series={[
          { name: tr("Media acumulada ± 1.96 SE", "Running mean ± 1.96 SE"), points: run.pts.map(([n, v]) => [n, clip(v)] as [number, number]), band: run.band.map(([n, a, b]) => [n, clip(a), clip(b)] as [number, number, number]), color: C_MEAN },
          { name: tr("Media real", "True mean"), points: [[10, mu], [NMAX, mu]], color: 'var(--ink-2)', dashed: true },
        ]}
        x={{ label: tr("muestras N", "samples N"), log: true, domain: [10, NMAX] }}
        y={{ label: tr("media muestral", "sample mean"), domain: [lo, hi] }}
      />
    </Widget>
  );
}
