import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Curve,
  Contours,
  Draggable,
  PointMark,
  FunctionGraph,
  Slider,
  Segmented,
  Readout,
  Legend,
  Callout,
  RichText,
  Player,
  useStepper,
  num,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { gaussLoss, gaussRun, klGauss, useMounted, PlotText, type GaussRun } from './lib';

/*
  Interactivo 3 de m06-l26: invariancia del gradiente natural.
  Pregunta: ¿depende la trayectoria del optimizador de cómo escribamos los parámetros?
  Se ajusta N(μ, σ²) a N(0, 1) minimizando la KL (la log-verosimilitud esperada). Cuatro dinámicas: gradiente
  ordinario en (μ, σ) y en (μ, log σ), y gradiente natural en las dos. Las cuatro trayectorias se dibujan en los dos
  sistemas de coordenadas, porque cada punto de cualquiera de los dos planos es la misma gaussiana: el espacio de
  distribuciones. Abajo, las cuatro densidades en el paso k. Las dos naturales recorren (casi) la misma curva; las
  ordinarias, no.
*/

const K = 80;
const K0 = 10;
const START: Vec2 = [-2.5, 1.2];
const COLORS: Record<GaussRun, string> = {
  gdSig: 'var(--viz-2)',
  gdLog: 'var(--viz-3)',
  ngSig: 'var(--viz-1)',
  ngLog: 'var(--viz-7)',
};
const NAMES: Record<GaussRun, string> = {
  gdSig: 'gradiente en $(\\mu, \\sigma)$',
  gdLog: 'gradiente en $(\\mu, \\log\\sigma)$',
  ngSig: 'natural en $(\\mu, \\sigma)$',
  ngLog: 'natural en $(\\mu, \\log\\sigma)$',
};
const RUNS: GaussRun[] = ['gdSig', 'gdLog', 'ngSig', 'ngLog'];
type Show = 'all' | 'gd' | 'ng';

const MU: [number, number] = [-3, 3];
const SIG: [number, number] = [0.15, 3.2];
const LOGS: [number, number] = [Math.log(0.15), Math.log(3.2)];
const LEVELS = [0.02, 0.08, 0.2, 0.4, 0.7, 1.1, 1.6, 2.3, 3.2, 4.5];

const pdf = (x: number, mu: number, s: number) => Math.exp(-((x - mu) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));

function PanelTitle({ text }: { text: string }) {
  return (
    <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
      <RichText text={text} />
    </div>
  );
}

export default function NaturalGradientReparam({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [start, setStart] = useState<Vec2>(START);
  const [etaGd, setEtaGd] = useState(0.05);
  const [etaNg, setEtaNg] = useState(0.05);
  const [show, setShow] = useState<Show>('all');
  const stepper = useStepper(K + 1, { interval: 120 });
  const k = stepper.step;
  // estado inicial: un paso intermedio, donde las cuatro gaussianas todavía se distinguen
  useEffect(() => stepper.setStep(K0), []); // eslint-disable-line react-hooks/exhaustive-deps
  const narrow = useNarrow();
  const mounted = useMounted();

  const runs = useMemo(() => {
    const out = {} as Record<GaussRun, { pts: Vec2[]; broke: boolean }>;
    for (const r of RUNS) out[r] = gaussRun(r, start[0], start[1], r.startsWith('gd') ? etaGd : etaNg, K);
    return out;
  }, [start, etaGd, etaNg]);
  const at = (r: GaussRun): Vec2 => {
    const p = runs[r].pts;
    return p[Math.min(k, p.length - 1)];
  };
  const visible = RUNS.filter((r) => show === 'all' || r.startsWith(show));

  const a = at('gdSig');
  const b = at('gdLog');
  const c = at('ngSig');
  const d = at('ngLog');
  // mayor KL entre las dos versiones, paso a paso, a lo largo de todo el camino
  const maxKl = (r1: GaussRun, r2: GaussRun) => {
    const p = runs[r1].pts;
    const q = runs[r2].pts;
    let m = 0;
    for (let i = 0; i < Math.min(p.length, q.length); i++) m = Math.max(m, klGauss(p[i][0], p[i][1], q[i][0], q[i][1]));
    return m;
  };
  const klGd = maxKl('gdSig', 'gdLog');
  const klNg = maxKl('ngSig', 'ngLog');
  const broke = runs.gdSig.broke || runs.gdLog.broke;

  // escala vertical de las densidades: el pico más alto entre las visibles y el objetivo, con un mínimo
  const yTop = Math.round(100 * Math.max(0.5, ...visible.map((r) => 1.1 / (at(r)[1] * Math.sqrt(2 * Math.PI))))) / 100;
  const fmtKL =(v: number) => (v < 1e-3 && v > 0 ? v.toExponential(1).replace('-', '−') : num(v, 3));
  const plotH = narrow ? 230 : 270;

  const panel = (log: boolean) => {
    const toY = (s: number) => (log ? Math.log(s) : s);
    return (
      <Plot x={MU} y={log ? LOGS : SIG} equal={false} height={plotH} grid={false} ticks={false} axes={false} margin={{ left: 30, bottom: 22, top: 6, right: 8 }} ariaLabel={log ? (en ? "Trajectories in (μ, log σ) coordinates" : 'Trayectorias en coordenadas (μ, log σ)') : (en ? "Trajectories in (μ, σ) coordinates" : 'Trayectorias en coordenadas (μ, σ)')}>
        {mounted && (
          <>
            <Contours f={(x, y) => gaussLoss(x, log ? Math.exp(y) : y)} levels={LEVELS} color="var(--viz-grid)" width={1} resolution={90} />
            {[-2, 0, 2].map((m) => (
              <PlotText key={m} at={[m, log ? LOGS[0] : SIG[0]]} offset={[0, -8]}>
                {m === 0 ? 'μ = 0' : `μ = ${num(m, 0)}`}
              </PlotText>
            ))}
            {(log ? [0.25, 0.5, 1, 2] : narrow ? [1, 2, 3] : [0.5, 1, 2, 3]).map((s) => (
              <PlotText key={s} at={[MU[0], toY(s)]} anchor="start" offset={[4, 0]}>
                {`σ = ${num(s, s < 1 ? 2 : 0)}`}
              </PlotText>
            ))}
            {visible.map((r) => (
              <Curve key={r} points={runs[r].pts.map(([m, s]) => [m, toY(s)] as Vec2)} color={COLORS[r]} width={r.startsWith('ng') ? (r === 'ngLog' ? 2 : 4.5) : 2} opacity={r === 'ngSig' ? 0.45 : 0.95} dashed={r === 'ngLog'} />
            ))}
            {visible.map((r) => {
              const p = at(r);
              return <PointMark key={`p${r}`} at={[p[0], toY(p[1])]} color={COLORS[r]} r={4.5} />;
            })}
            <PointMark at={[0, 0]} color="var(--ink)" r={4} hollow />
            {log ? (
              <Draggable value={[start[0], Math.log(start[1])]} onChange={(q) => setStart([q[0], Math.exp(q[1])])} color="var(--ink-2)" r={6.5} name={en ? "starting point (log σ)" : "punto de partida (log σ)"} constrain={(q) => [Math.max(-2.9, Math.min(2.9, q[0])), Math.max(Math.log(0.25), Math.min(Math.log(3.1), q[1]))]} />
            ) : (
              <Draggable value={start} onChange={(q) => setStart(q)} color="var(--ink-2)" r={6.5} name={en ? "starting point" : "punto de partida"} constrain={(q) => [Math.max(-2.9, Math.min(2.9, q[0])), Math.max(0.25, Math.min(3.1, q[1]))]} />
            )}
          </>
        )}
      </Plot>
    );
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setStart(START);
        setEtaGd(0.05);
        setEtaNg(0.05);
        setShow('all');
        stepper.setPlaying(false);
        stepper.setStep(K0);
      }}
      hint={en ? "Drag the starting point in either plane. Lower the natural-gradient rate: its two trajectories merge." : "Arrastra el punto de partida en cualquiera de los dos planos. Baja la tasa del natural: sus dos trayectorias se funden en una."}
      controls={
        <>
          <Slider label={en ? "Gradient rate $\\eta$" : String.raw`Tasa del gradiente $\eta$`} value={etaGd} min={0.005} max={0.12} step={0.005} onChange={setEtaGd} format={(v) => num(v, 3)} color="var(--viz-2)" />
          <Slider label={en ? "Natural-gradient rate $\\eta$" : String.raw`Tasa del natural $\eta$`} value={etaNg} min={0.005} max={0.4} step={0.005} onChange={setEtaNg} format={(v) => num(v, 3)} color="var(--viz-1)" />
          <Segmented
            label={en ? "Show" : "Mostrar"}
            value={show}
            options={[
              { value: 'all', label: (en ? "All" : 'Todas') },
              { value: 'gd', label: (en ? "Gradient" : 'Gradiente') },
              { value: 'ng', label: 'Natural' },
            ]}
            onChange={setShow}
          />
          <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
            <Player locale={locale} stepper={stepper} label={(s) => `${en ? "step" : "paso"} ${s}`} />
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Maximum KL along the two ordinary paths" : "KL máxima en el camino entre los dos ordinarios"} value={mounted ? fmtKL(klGd) : '…'} color="var(--viz-2)" />
          <Readout label={en ? "Maximum KL along the two natural paths" : "KL máxima en el camino entre los dos naturales"} value={mounted ? fmtKL(klNg) : '…'} color="var(--viz-1)" emphasis />
          <Readout label={en ? "Loss: ordinary in $\\sigma$ / in $\\log\\sigma$" : String.raw`Pérdida: ordinario en $\sigma$ / en $\log\sigma$`} value={mounted ? `${num(gaussLoss(a[0], a[1]), 3)} / ${num(gaussLoss(b[0], b[1]), 3)}` : '…'} />
          <Readout label={en ? "Loss: natural in $\\sigma$ / in $\\log\\sigma$" : String.raw`Pérdida: natural en $\sigma$ / en $\log\sigma$`} value={mounted ? `${num(gaussLoss(c[0], c[1]), 3)} / ${num(gaussLoss(d[0], d[1]), 3)}` : '…'} />
          {broke && (
            <Callout tone="warn">
              <RichText text={en ? "The ordinary gradient in $(\\mu, \\sigma)$ stepped to $\\sigma \\le 0$ or diverged: for small $\\sigma$ its gradient grows as $1/\\sigma^3$. Lower its rate." : String.raw`El gradiente ordinario en $(\mu, \sigma)$ ha dado un paso a $\sigma \le 0$ o ha divergido: con $\sigma$ pequeño su gradiente crece como $1/\sigma^3$. Baja su tasa.`} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.75rem' }}>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Coordinates $(\\mu, \\sigma)$" : String.raw`Coordenadas $(\mu, \sigma)$`} />
          {panel(false)}
        </div>
        <div style={{ minWidth: 0 }}>
          <PanelTitle text={en ? "Coordinates $(\\mu, \\log\\sigma)$ (logarithmic vertical axis)" : String.raw`Coordenadas $(\mu, \log\sigma)$ (eje vertical logarítmico)`} />
          {panel(true)}
        </div>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <PanelTitle text={`${en ? "The four Gaussians at step" : "Las cuatro gaussianas en el paso"} ${k} ${en ? "and the target" : "y el objetivo"} $\\mathcal{N}(0, 1)$`} />
        <Plot x={[-5, 5]} y={[0, yTop]} equal={false} height={narrow ? 120 : 130} grid={false} ticks={false} axes={false} margin={{ left: 8, bottom: 6, top: 4, right: 8 }} ariaLabel={en ? "Densities at the current step" : "Densidades en el paso actual"}>
          {mounted && (
            <>
              <FunctionGraph f={(x) => pdf(x, 0, 1)} color="var(--ink-3)" width={1.5} dashed />
              {visible.map((r) => {
                const p = at(r);
                return <FunctionGraph key={r} f={(x) => pdf(x, p[0], p[1])} color={COLORS[r]} width={r === 'ngSig' ? 4 : 2} opacity={r === 'ngSig' ? 0.45 : 1} dashed={r === 'ngLog'} />;
              })}
            </>
          )}
        </Plot>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend items={[...RUNS.map((r) => ({ label: en ? NAMES[r].replace("gradiente en", "gradient in").replace("natural en", "natural in") : NAMES[r], color: COLORS[r], kind: (r === 'ngLog' ? 'dash' : 'line') as 'dash' | 'line' })), { label: (en ? "optimum $\\mathcal{N}(0, 1)$" : 'óptimo $\\mathcal{N}(0, 1)$'), color: 'var(--ink)', kind: 'dot' as const }]} />
      </div>
    </Widget>
  );
}
