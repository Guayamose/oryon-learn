import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Contours,
  Segment,
  Slider,
  Segmented,
  Toggle,
  Button,
  Readout,
  Callout,
  Legend,
  RichText,
  Player,
  useStepper,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { AxesGrid, PlotText, decadeTicks, niceTicks, clamp, num, runSaddle, saddleF, useMounted, type SaddleRun } from './lib';

/*
  Interactivo 1 de m06-l23 (diseño: saddle-escape-race): escapar de una silla.
  Pregunta: ¿cuánto tarda GD en salir de una silla estricta, y qué cambia una perturbación aleatoria?
  f_γ(x, y) = ‖x‖² − γy² + y⁴/4 tiene una silla estricta en el origen (variedad estable: y = 0) y mínimos en y = ±√(2γ).
  GD y GD perturbado (PGD) salen del mismo punto, a distancia |y₀| de la variedad estable. GD tarda ln(√γ/|y₀|)/ln(1 + 2ηγ)
  iteraciones (y no sale nunca si y₀ = 0); PGD perturba en cuanto el gradiente es pequeño y escapa en un tiempo que no
  depende de y₀ y crece solo como log d con la dimensión.
*/

const ETA = 0.1;
const X0 = 1.8;
const G_THRESH = 0.05;
const T_WAIT = 25;
const FRAMES = 241;
const C_GD = 'var(--viz-1)';
const C_PGD = 'var(--viz-2)';
const C_MAN = 'var(--viz-6)';
const DIMS = ['2', '10', '100', '1000'] as const;
type Dim = (typeof DIMS)[number];
type Panel = 'f' | 'y';

export default function SaddleEscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const mounted = useMounted();
  const [gam, setGam] = useState(0.5);
  const [logY0, setLogY0] = useState(-8);
  const [exact, setExact] = useState(false);
  const [radius, setRadius] = useState(0.05);
  const [dim, setDim] = useState<Dim>('2');
  // semilla 0: la perturbación «típica» (la de escape mediano entre 15 semillas)
  const [seed, setSeed] = useState(0);
  const [panel, setPanel] = useState<Panel>('f');
  const [stats, setStats] = useState<{ d: number; mean: number; p95: number; key: string } | null>(null);

  const d = Number(dim);
  const y0 = exact ? 0 : 10 ** logY0;
  const rate = Math.log(1 + 2 * ETA * gam);
  const predGD = exact ? Infinity : Math.log(Math.sqrt(gam) / y0) / rate;

  const runs = useMemo(() => {
    if (!mounted) return null;
    let s0 = seed;
    if (seed === 0) {
      const esc = Array.from({ length: 15 }, (_, i) => ({ s: 101 + i, e: runSaddle({ d, x0: X0, y0, gam, eta: ETA, gThresh: G_THRESH, tWait: T_WAIT, seed: 101 + i, radius, K: 4000 }).escape ?? 4000 }));
      esc.sort((a, b) => a.e - b.e);
      s0 = esc[7].s;
    }
    const base = { d, x0: X0, y0, gam, eta: ETA, gThresh: G_THRESH, tWait: T_WAIT, seed: s0 };
    // horizonte: lo que tarde el más lento de los dos (con margen), entre 150 y 4000 iteraciones
    const probe = runSaddle({ ...base, radius, K: 4000 });
    const gdEsc = Number.isFinite(predGD) ? predGD : 0;
    const K = Math.round(clamp(Math.max(gdEsc, probe.escape ?? 0) * 1.25 + 40, 150, 4000));
    const gd: SaddleRun = runSaddle({ ...base, radius: 0, K });
    const pgd: SaddleRun = runSaddle({ ...base, radius, K });
    return { K, gd, pgd };
  }, [mounted, d, y0, gam, radius, seed, predGD]);

  const stepper = useStepper(FRAMES, { interval: 22, startAtEnd: true });
  const K = runs?.K ?? 200;
  const k = Math.round((stepper.step * K) / (FRAMES - 1));

  const statKey = `${d}|${gam}|${radius}`;
  const measure = () => {
    const ts: number[] = [];
    for (let s = 0; s < 200; s++) {
      const r = runSaddle({ d, x0: X0, y0: 0, gam, eta: ETA, radius, gThresh: G_THRESH, tWait: T_WAIT, K: 6000, seed: 1000 + s });
      ts.push(r.escape ?? 6000);
    }
    ts.sort((a, b) => a - b);
    setStats({ d, mean: ts.reduce((a, b) => a + b, 0) / ts.length, p95: ts[Math.floor(0.95 * ts.length)], key: statKey });
  };

  const reset = () => {
    setGam(0.5);
    setLogY0(-8);
    setExact(false);
    setRadius(0.05);
    setDim('2');
    setSeed(0);
    setPanel('f');
    setStats(null);
    stepper.setPlaying(false);
    stepper.setStep(FRAMES - 1);
  };

  /* ------------------------------ panel principal ------------------------------ */
  const YM = 1.8;
  const levels = useMemo(() => {
    const fs = -gam * gam;
    return [fs + 0.02, fs + 0.08, fs * 0.5, -0.02, 0, 0.12, 0.4, 0.9, 1.6, 2.6, 3.8].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b);
  }, [gam]);
  const ymin = Math.sqrt(2 * gam);
  const upTo = (r: SaddleRun) => r.s.slice(0, k + 1).map((s, i) => [s, r.y[i]] as Vec2);
  const hDim = d === 2 ? 'x' : '±‖x‖';

  /* ------------------------------ panel inferior ------------------------------ */
  const fStar = -gam * gam;
  const lo = panel === 'f' ? -10 : -16;
  const valOf = (r: SaddleRun, i: number) => (panel === 'f' ? Math.log10(Math.max(r.f[i] - fStar, 1e-10)) : Math.log10(Math.max(Math.abs(r.y[i]), 1e-16)));
  const hi = panel === 'f' ? 1 : 0.5;
  const series = (r: SaddleRun) => Array.from({ length: Math.min(k, r.f.length - 1) + 1 }, (_, i) => [i, clamp(valOf(r, i), lo, hi)] as Vec2);

  const gdEsc = runs?.gd.escape ?? null;
  const pgdEsc = runs?.pgd.escape ?? null;
  // perturbaciones hasta el escape (después, PGD sigue perturbando en el mínimo, como debe)
  const kicks = (runs?.pgd.kicks ?? []).filter((kk) => pgdEsc === null || kk <= pgdEsc);

  let tone: 'info' | 'good' | 'warn' = 'info';
  let msg = '';
  if (en) {
  if (exact) {
    tone = 'warn';
    msg = 'With exactly $y_0 = 0$, GD remains on the stable manifold forever: $y_k = 0$ and it converges to the saddle. This measure-zero case is the only one where GD fails. PGD escapes.';
  } else if (gdEsc !== null && pgdEsc !== null && gdEsc > 1.5 * pgdEsc) {
    tone = 'good';
    msg = `The GD plateau lasts until $|y_k| = (1 + 2\\eta\\gamma)^k|y_0|$ grows: about $${num(predGD, 0)}$ iterations, $${num(Math.log(10) / rate, 1)}$ for each decimal digit of $|y_0|$. PGD does not wait: as soon as $\\norm{\\grad f}$ is small, a perturbation of radius $r$ gives $|y| \\approx r/\\sqrt{d}$.`;
  } else {
    msg = 'Far from the stable manifold, GD already escapes quickly and perturbation adds nothing. Lower $\\log_{10}|y_0|$ or select “$y_0 = 0$”.';
  }
  } else {
  if (exact) {
    tone = 'warn';
    msg = 'Con $y_0 = 0$ exacto, GD se queda en la variedad estable para siempre: $y_k = 0$ y converge a la silla. Un punto de medida cero, pero el único caso en que GD falla. PGD ni se entera.';
  } else if (gdEsc !== null && pgdEsc !== null && gdEsc > 1.5 * pgdEsc) {
    tone = 'good';
    msg = `La meseta de GD dura lo que tarda $|y_k| = (1 + 2\\eta\\gamma)^k|y_0|$ en crecer: unas $${num(predGD, 0)}$ iteraciones, $${num(Math.log(10) / rate, 1)}$ por cada cifra decimal de $|y_0|$. PGD no espera: en cuanto $\\norm{\\grad f}$ es pequeño, una perturbación de radio $r$ le da $|y| \\approx r/\\sqrt{d}$.`;
  } else {
    msg = 'Desde lejos de la variedad estable, GD ya escapa deprisa y la perturbación no aporta nada. Baja $\\log_{10}|y_0|$ o marca «$y_0 = 0$».';
  }
  }

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Press play. Move the starting point toward the stable manifold (smaller y₀) and compare the GD plateau with perturbed GD; then increase the dimension." : "Pulsa reproducir. Acerca el punto de partida a la variedad estable (y₀ cada vez menor) y compara la meseta de GD con la de GD perturbado; después sube la dimensión."}
      controls={
        <>
          <Slider label={en ? "Distance to stable manifold, log₁₀|y₀|" : "Distancia a la variedad estable, log₁₀|y₀|"} value={logY0} min={-15} max={-1} step={1} onChange={(v) => { setLogY0(v); setExact(false); }} format={(v) => num(v, 0)} disabled={exact} />
          <Toggle label={en ? "Start on the manifold (y₀ = 0)" : "Empezar sobre la variedad (y₀ = 0)"} checked={exact} onChange={setExact} />
          <Slider label={en ? "Negative curvature γ" : "Curvatura negativa γ"} value={gam} min={0.1} max={1} step={0.05} onChange={setGam} format={(v) => num(v, 2)} />
          <Slider label={en ? "Perturbation radius r" : "Radio de la perturbación r"} value={radius} min={0.005} max={0.2} step={0.005} onChange={setRadius} format={(v) => num(v, 3)} />
          <Segmented<Dim> label={en ? "Dimension d" : "Dimensión d"} value={dim} onChange={setDim} options={DIMS.map((v) => ({ value: v, label: v }))} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'Another perturbation' : 'Otra perturbación'}</Button>
            <Button onClick={measure}>{en ? 'Measure 200 trials' : 'Medir 200 ensayos'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "iteration k" : "iteración k"} value={`${k} / ${K}`} />
          <Readout label={en ? "GD: escapes at" : "GD: escapa en"} value={gdEsc === null ? (exact ? (en ? 'never' : 'nunca') : `> ${K}`) : `k = ${gdEsc}`} color={C_GD} emphasis />
          <Readout label={en ? "GD prediction" : "predicción para GD"} value={Number.isFinite(predGD) ? `≈ ${num(predGD, 0)}` : '∞'} color="var(--ink-2)" />
          <Readout label={en ? "PGD: escapes at" : "PGD: escapa en"} value={pgdEsc === null ? `> ${K}` : `k = ${pgdEsc}`} color={C_PGD} emphasis />
          <Readout label={en ? "PGD perturbations before escape" : "perturbaciones de PGD hasta escapar"} value={String(kicks.length)} />
          {stats && stats.key === statKey && <Readout label={`PGD ${en ? 'at' : 'en'} d = ${stats.d}, ${en ? 'from' : 'desde'} y₀ = 0 (${en ? 'mean; 95th percentile' : 'media; percentil 95'})`} value={`${num(stats.mean, 0)}; ${stats.p95}`} color={C_PGD} />}
          <Callout tone={tone}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <Plot x={[-2.1, 2.1]} y={[-YM, YM]} height={narrow ? 280 : 340} grid={false} axes={false} ticks={false} margin={{ left: 6, right: 6, top: 6, bottom: 6 }} ariaLabel={en ? "Saddle contours with GD and perturbed GD trajectories" : "Curvas de nivel de la silla con las trayectorias de GD y de GD perturbado"}>
        <Contours f={(s, y) => saddleF(s * s, y, gam)} levels={levels} color="var(--ink-3)" width={1} resolution={110} />
        <Segment from={[-2.1, 0]} to={[2.1, 0]} color={C_MAN} width={2.5} dashed />
        <Segment from={[0, -YM]} to={[0, YM]} color="var(--viz-grid)" width={1} />
        <PlotText at={[2.05, 0]} anchor="end" offset={[0, -14]} style={{ fill: C_MAN, fontSize: 11 }}>{en ? 'stable manifold (y = 0)' : 'variedad estable (y = 0)'}</PlotText>
        <PlotText at={[0.06, YM]} anchor="start" offset={[0, 10]} style={{ fill: 'var(--ink-3)', fontSize: 11, fontWeight: 400 }}>{'y'}</PlotText>
        <PlotText at={[-2.05, 0]} anchor="start" offset={[0, 11]} style={{ fill: 'var(--ink-3)', fontSize: 11, fontWeight: 400 }}>{hDim}</PlotText>
        <PointMark at={[0, ymin]} color="var(--ink-2)" r={4.5} hollow />
        <PointMark at={[0, -ymin]} color="var(--ink-2)" r={4.5} hollow />
        <PlotText at={[0, ymin]} anchor="start" offset={[9, 0]} style={{ fontSize: 11, fontWeight: 400 }}>{en ? 'minimum' : 'mínimo'}</PlotText>
        <PlotText at={[0, 0]} anchor="start" offset={[8, 12]} style={{ fontSize: 11, fontWeight: 400 }}>{en ? 'saddle' : 'silla'}</PlotText>
        <PointMark at={[0, 0]} color="var(--ink)" r={4} />
        {runs && (
          <>
            <Curve points={upTo(runs.gd)} color={C_GD} width={2.5} />
            <Curve points={upTo(runs.pgd)} color={C_PGD} width={2} dashed />
            {kicks.filter((kk) => kk <= k).map((kk) => (
              <PointMark key={kk} at={[runs.pgd.s[kk], runs.pgd.y[kk]]} color={C_PGD} r={6} hollow />
            ))}
            <PointMark at={[runs.gd.s[Math.min(k, runs.gd.s.length - 1)], runs.gd.y[Math.min(k, runs.gd.y.length - 1)]]} color={C_GD} r={5.5} />
            <PointMark at={[runs.pgd.s[Math.min(k, runs.pgd.s.length - 1)], runs.pgd.y[Math.min(k, runs.pgd.y.length - 1)]]} color={C_PGD} r={5} />
          </>
        )}
        <PointMark at={[X0, 0]} color="var(--ink-2)" r={4} hollow />
      </Plot>
      <Player locale={locale} stepper={stepper} label={() => `${en ? 'iteration' : 'iteración'} ${k}`} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem 0.75rem', margin: '0.35rem 0 0 0.25rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)' }}>
          <RichText text={panel === 'f' ? (en ? String.raw`$f(\vb{x}_k) - f^\star$ per iteration (log scale): the plateau is the saddle` : String.raw`$f(\vb{x}_k) - f^\star$ por iteración (escala log): la meseta es la silla`) : (en ? String.raw`Distance to the stable manifold $|y_k|$ (log scale)` : String.raw`Distancia a la variedad estable $|y_k|$ (escala log)`)} />
        </div>
        <Segmented<Panel> value={panel} onChange={setPanel} options={[{ value: 'f', label: en ? 'Loss' : 'Pérdida' }, { value: 'y', label: '|y|' }]} />
      </div>
      <Plot x={[0, K]} y={[lo, hi]} equal={false} height={narrow ? 150 : 170} grid={false} axes={false} ticks={false} margin={{ left: 44, right: 12, top: 8, bottom: 30 }} ariaLabel={en ? "Loss or distance to stable manifold over time" : "Evolución de la pérdida o de la distancia a la variedad estable"}>
        <AxesGrid xTicks={niceTicks(0, K, narrow ? 4 : 6)} yTicks={decadeTicks(lo, hi, 5)} xLabel={en ? "iteration k" : "iteración k"} />
        {panel === 'f' && <Segment from={[0, Math.log10(gam * gam)]} to={[K, Math.log10(gam * gam)]} color="var(--ink-3)" width={1} dashed />}
        {panel === 'f' && <PlotText at={[K, Math.log10(gam * gam)]} anchor="end" offset={[-4, -9]} style={{ fontSize: 10, fontWeight: 400, fill: 'var(--ink-3)' }}>{en ? 'value at the saddle' : 'valor en la silla'}</PlotText>}
        {panel === 'y' && <Segment from={[0, Math.log10(Math.sqrt(gam))]} to={[K, Math.log10(Math.sqrt(gam))]} color="var(--ink-3)" width={1} dashed />}
        {runs && (
          <>
            <Curve points={series(runs.gd)} color={C_GD} width={2.5} />
            <Curve points={series(runs.pgd)} color={C_PGD} width={2} dashed />
            {gdEsc !== null && gdEsc <= k && <PointMark at={[gdEsc, clamp(valOf(runs.gd, gdEsc), lo, hi)]} color={C_GD} r={4.5} />}
            {pgdEsc !== null && pgdEsc <= k && <PointMark at={[pgdEsc, clamp(valOf(runs.pgd, pgdEsc), lo, hi)]} color={C_PGD} r={4.5} />}
          </>
        )}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: 'GD', color: C_GD, kind: 'line' },
            { label: en ? 'Perturbed GD (circle: perturbation)' : 'GD perturbado (círculo: perturbación)', color: C_PGD, kind: 'dash' },
            { label: en ? 'saddle stable manifold' : 'variedad estable de la silla', color: C_MAN, kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
