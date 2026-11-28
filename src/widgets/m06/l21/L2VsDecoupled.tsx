import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Contours,
  Curve,
  PointMark,
  Polygon,
  Slider,
  Toggle,
  Readout,
  Callout,
  RichText,
  Legend,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  num,
  type Vec2,
} from '@/widgets/kit';
import { COL, PlotText, clamp, fmtSig, runQuad2, type Quad2Params } from './lib';

/*
  Interactivo 1 de m06-l21: L2 frente a weight decay desacoplado.
  Pregunta: ¿por qué «Adam con L2» y AdamW, con el mismo coeficiente, no regularizan lo mismo?
  Cuadrático 2D f_c(θ) = ½ c (θ1 − 1.5)² + ½ (θ2 − 1.5)² con gradiente ruidoso; c multiplica la pérdida (y por tanto el
  gradiente entero) de la coordenada 1. Adam es invariante a ese reescalado; AdamW lo hereda y Adam con L2 no: el
  precondicionador divide también el término λθ, así que la coordenada de gradientes grandes casi no se regulariza.
  El panel inferior muestra la tasa de decaimiento que recibe de verdad cada coordenada en cada paso.
*/

const T = 3000;
const STRIDE = 20;
const TARGET: Vec2 = [1.5, 1.5];
const START: Vec2 = [-0.3, -0.3];
const SEED = 7;
const WIN: [number, number] = [-0.45, 2.05];

/** Adam sin regularizar: referencia neutra (el naranja de Adam se confundiría con el rojo de L2) */
const PLAIN = 'var(--ink-3)';
const DEF = { logC: 2, lam: 0.5, sigma: 0.5, logEta: Math.log10(0.02) };

export default function L2VsDecoupled({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logC, setLogC] = useState(DEF.logC);
  const [lam, setLam] = useState(DEF.lam);
  const [sigma, setSigma] = useState(DEF.sigma);
  const [logEta, setLogEta] = useState(DEF.logEta);
  const [showAdam, setShowAdam] = useState(true);
  const narrow = useNarrow();

  const c = Math.pow(10, logC);
  const eta = Math.pow(10, logEta);
  const params: Quad2Params = { c, lam, sigma, eta, T, seed: SEED, target: TARGET, start: START };

  const runs = useMemo(
    () => ({
      adam: runQuad2('adam', params),
      l2: runQuad2('l2', params),
      adamw: runQuad2('adamw', params),
      adamwRef: runQuad2('adamw', { ...params, c: 1 }),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [c, lam, sigma, eta],
  );

  const frames = T / STRIDE + 1;
  const stepper = useStepper(frames, { interval: 40, startAtEnd: true });
  const k = Math.min(T, stepper.step * STRIDE);

  const reset = () => {
    setLogC(DEF.logC);
    setLam(DEF.lam);
    setSigma(DEF.sigma);
    setLogEta(DEF.logEta);
    setShowAdam(true);
    stepper.setPlaying(false);
    stepper.setStep(frames - 1);
  };

  // óptimo del objetivo con L2 (ridge): es el punto estacionario de Adam + L2 sea cual sea el precondicionador
  const ridge: Vec2 = [(c * TARGET[0]) / (c + lam), TARGET[1] / (1 + lam)];
  const box = lam > 0 ? 1 / lam : Infinity;

  const f = (x: number, y: number) => 0.5 * c * (x - TARGET[0]) ** 2 + 0.5 * (y - TARGET[1]) ** 2;
  const levels = useMemo(() => [0.02, 0.08, 0.2, 0.4, 0.7, 1.1, 1.6, 2.2].map((q) => q), []);

  const clip = (p: Vec2): Vec2 => [clamp(p[0], -5, 5), clamp(p[1], -5, 5)];
  const path = (pts: Vec2[]) => pts.slice(0, k + 1).filter((_, i) => i % 4 === 0 || i === k).map(clip);

  const rateNow = runs.l2.rate[Math.max(1, k)];
  const ratio = rateNow[1] > 0 ? rateNow[1] / Math.max(rateNow[0], 1e-300) : NaN;
  const drift = Math.hypot(runs.adamw.tail[0] - runs.adamwRef.tail[0], runs.adamw.tail[1] - runs.adamwRef.tail[1]);

  // tasas de decaimiento por paso a lo largo del entrenamiento (escala logarítmica)
  const sub = (arr: Vec2[], i: 0 | 1) =>
    arr
      .map((r, t) => [t, r[i]] as [number, number])
      .filter(([t, v]) => t >= 1 && v > 0 && (t % 15 === 0 || t === 1));
  const series =
    lam > 0
      ? [
          { name: en ? 'L2, coordinate 1' : 'L2, coordenada 1', color: COL.l2, points: sub(runs.l2.rate, 0) },
          { name: en ? 'L2, coordinate 2' : 'L2, coordenada 2', color: COL.l2, dashed: true, points: sub(runs.l2.rate, 1) },
          { name: en ? 'AdamW, both' : 'AdamW, las dos', color: COL.adamw, points: [[1, eta * lam], [T, eta * lam]] as [number, number][] },
        ]
      : [];

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (en) {
  if (lam === 0) status = { tone: 'info', text: 'With $\\lambda = 0$ all three variants are the same Adam. Increase $\\lambda$.' };
  else if (c >= 20)
    status = {
      tone: 'warn',
      text: `Coordinate 1 has gradients ${num(c, 0)} times larger. With L2, the preconditioner also divides $\\lambda\\theta_1$: its per-step decay is about ${num(ratio, 0)} times smaller than that of $\\theta_2$ and ends at $\\theta_1 \\approx ${num(runs.l2.tail[0], 3)}$, almost unregularized. AdamW decays both by $\\eta\\lambda$ per step.`,
    };
  else if (c <= 1.5)
    status = { tone: 'info', text: 'With $c \\approx 1$ both coordinates have the same scale and L2 and AdamW differ only in strength. Increase $c$ and see which trajectory moves.' };
  else status = { tone: 'info', text: 'Increase $c$: the endpoint of Adam with L2 moves toward $\\theta_1 = 1.5$ while AdamW’s does not move. AdamW inherits Adam’s invariance to rescaling each coordinate.' };
  } else {
  if (lam === 0) status = { tone: 'info', text: 'Con $\\lambda = 0$ las tres variantes son el mismo Adam. Sube $\\lambda$.' };
  else if (c >= 20)
    status = {
      tone: 'warn',
      text: `La coordenada 1 tiene gradientes ${num(c, 0)} veces mayores. Con L2, el precondicionador divide también $\\lambda\\theta_1$: su decaimiento por paso es unas ${num(ratio, 0)} veces menor que el de $\\theta_2$ y acaba en $\\theta_1 \\approx ${num(runs.l2.tail[0], 3)}$, casi sin regularizar. AdamW decae las dos a $\\eta\\lambda$ por paso.`,
    };
  else if (c <= 1.5)
    status = { tone: 'info', text: 'Con $c \\approx 1$ las dos coordenadas tienen la misma escala y L2 y AdamW solo se distinguen por la intensidad. Sube $c$ y mira qué trayectoria se mueve.' };
  else status = { tone: 'info', text: 'Sube $c$: el punto final de Adam con L2 se desplaza hacia $\\theta_1 = 1.5$ y el de AdamW no se mueve. AdamW hereda la invariancia de Adam al reescalado de cada coordenada.' };
  }

  const plotH = narrow ? 300 : 380;

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Change $c$ (the gradient scale of $\\theta_1$) and compare where Adam with L2 and AdamW end with the same $\\lambda$. Play to see the trajectories." : "Mueve $c$ (la escala del gradiente de $\\theta_1$) y compara dónde terminan Adam con L2 y AdamW con el mismo $\\lambda$. Reproduce para ver las trayectorias."}
      controls={
        <>
          <Slider label={en ? "Gradient scale of $\\theta_1$, $c$" : "Escala del gradiente de $\\theta_1$, $c$"} value={logC} min={0} max={3} step={0.01} onChange={setLogC} format={(v) => num(Math.pow(10, v), Math.pow(10, v) < 10 ? 2 : 0)} color={COL.l2} />
          <Slider label={en ? "Coefficient $\\lambda$ (same for both)" : "Coeficiente $\\lambda$ (el mismo en las dos)"} value={lam} min={0} max={1.5} step={0.01} onChange={setLam} format={(v) => num(v, 2)} />
          <Slider label={en ? "Gradient noise $\\sigma$" : "Ruido del gradiente $\\sigma$"} value={sigma} min={0} max={1.5} step={0.01} onChange={setSigma} format={(v) => num(v, 2)} />
          <Slider label={en ? "Rate $\\eta$" : "Tasa $\\eta$"} value={logEta} min={-3} max={-1} step={0.01} onChange={setLogEta} format={(v) => fmtSig(Math.pow(10, v), 2)} />
          <Toggle label={en ? "Unregularized Adam" : "Adam sin regularizar"} checked={showAdam} onChange={setShowAdam} color={PLAIN} />
          <Player locale={locale} stepper={stepper} label={() => `${en ? 'step' : 'paso'} ${k}`} />
        </>
      }
      readouts={
        <>
          <Readout label="Adam + L2, final" value={`(${num(runs.l2.tail[0], 3)}, ${num(runs.l2.tail[1], 3)})`} color={COL.l2} emphasis />
          <Readout label="AdamW, final" value={`(${num(runs.adamw.tail[0], 3)}, ${num(runs.adamw.tail[1], 3)})`} color={COL.adamw} emphasis />
          <Readout label={en ? "Optimum with L2" : "Óptimo con L2"} value={`(${num(ridge[0], 3)}, ${num(ridge[1], 3)})`} />
          <Readout label={en ? "L2: decay per step" : "L2: decaimiento por paso"} value={lam > 0 ? `${fmtSig(rateNow[0], 2)} ${en ? 'and' : 'y'} ${fmtSig(rateNow[1], 2)}` : '0'} />
          <Readout label={en ? "AdamW: decay, $\\eta\\lambda$" : "AdamW: decaimiento, $\\eta\\lambda$"} value={fmtSig(eta * lam, 2)} />
          <Readout label={en ? "AdamW: change versus $c = 1$" : "AdamW: cambio frente a $c = 1$"} value={fmtSig(drift, 2)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <Plot x={WIN} y={WIN} height={plotH} grid="major" xStep={0.5} yStep={0.5} ticks={!narrow} ariaLabel={en ? "Quadratic contours and trajectories of Adam, Adam with L2 and AdamW" : "Curvas de nivel del cuadrático y trayectorias de Adam, Adam con L2 y AdamW"}>
          <Contours f={f} levels={levels} color="var(--ink-3)" width={0.9} />
          {box < 2.05 && (
            <Polygon
              points={[
                [-box, -box],
                [box, -box],
                [box, box],
                [-box, box],
              ]}
              fill="var(--ink-3)"
              fillOpacity={0.05}
              stroke="var(--ink-3)"
              width={1}
            />
          )}
          {showAdam && <Curve points={path(runs.adam.pts)} color={PLAIN} width={1.3} opacity={0.75} />}
          <Curve points={path(runs.l2.pts)} color={COL.l2} width={1.6} opacity={0.85} />
          <Curve points={path(runs.adamw.pts)} color={COL.adamw} width={1.6} opacity={0.85} />
          <PointMark at={TARGET} color={COL.truth} r={6} hollow />
          <PlotText at={TARGET} offset={[0, -16]}>θ*</PlotText>
          {lam > 0 && <PointMark at={ridge} color={COL.l2} r={6} hollow />}
          {showAdam && <PointMark at={clip(runs.adam.pts[k])} color={PLAIN} r={4} />}
          <PointMark at={clip(runs.l2.pts[k])} color={COL.l2} r={5} />
          <PointMark at={clip(runs.adamw.pts[k])} color={COL.adamw} r={5} />
          <PointMark at={START} color="var(--ink)" r={3.5} />
        </Plot>
        <div style={{ marginTop: '0.4rem' }}>
          <Legend
            items={[
              ...(showAdam ? [{ label: en ? 'Unregularized Adam' : 'Adam sin regularizar', color: PLAIN, kind: 'line' as const }] : []),
              { label: 'Adam + L2 (torch.optim.Adam)', color: COL.l2, kind: 'line' },
              { label: 'AdamW', color: COL.adamw, kind: 'line' },
              { label: en ? '$\\theta^*$ and L2 optimum (hollow)' : '$\\theta^*$ y óptimo con L2 (huecos)', color: COL.truth, kind: 'dot' },
              ...(box < 2.05 ? [{ label: en ? 'box $\\norm{\\theta}_\\infty \\le 1/\\lambda$' : 'caja $\\norm{\\theta}_\\infty \\le 1/\\lambda$', color: 'var(--ink-3)', kind: 'dash' as const }] : []),
            ]}
          />
        </div>
      </div>
      {lam > 0 && (
        <div style={{ minWidth: 0, marginTop: '0.6rem' }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
            <RichText text={en ? "Decay received by each coordinate per step (fraction of weight subtracted)" : "Decaimiento que recibe cada coordenada en cada paso (fracción del peso que se resta)"} />
          </div>
          <LineChart height={narrow ? 170 : 190} marker={k} series={series} x={{ label: en ? 'step' : 'paso', domain: [0, T] }} y={{ label: en ? 'rate per step' : 'tasa por paso', log: true }} />
        </div>
      )}
    </Widget>
  );
}
