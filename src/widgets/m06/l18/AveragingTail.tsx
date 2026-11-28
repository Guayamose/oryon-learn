import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Plot, Contours, Curve, PointMark, Slider, Toggle, Readout, Callout, RichText, LineChart, Player, useStepper, useNarrow, num, type Vec2 } from '@/widgets/kit';
import { COL, sci, simulateAveraging, avgNoiseFloor, avgStationary, AVG_LAMS, AVG_X0 } from './lib';

/*
  Interactivo 3 de m06-l18: promediar el ruido.
  Pregunta: con paso constante el último iterado se queda en una bola de ruido; ¿qué error tiene su promedio?
  Cuadrática 2D F(x) = ½(x₁² + 0.1 x₂²) con ruido gaussiano de desviación σ por coordenada, desde (2, 2).
  Izquierda: una réplica (iterados, promedio de Polyak-Ruppert y promedio de la cola desde k₀).
  Derecha: error cuadrático medio de las tres estimaciones sobre 100 réplicas, con el suelo de ruido tr(A⁻²Σ)/k.
  El promedio de toda la historia hereda el sesgo del arranque (decae como 1/k²); el de la cola lo olvida.
*/

const T = 1000;
const R = 100;
const SIGMA = 0.5;
const thin = <P,>(a: P[], max: number) => {
  const st = Math.max(1, Math.ceil(a.length / max));
  return a.filter((_, i) => i % st === 0 || i === a.length - 1);
};

export default function AveragingTail({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [logEta, setLogEta] = useState(-0.5);
  const [k0, setK0] = useState(300);
  const [theory, setTheory] = useState(true);
  const stepper = useStepper(T, { interval: 14, startAtEnd: true });
  const narrow = useNarrow();

  const eta = Math.pow(10, logEta);
  const k = stepper.step;
  const sim = useMemo(() => simulateAveraging({ eta, sigma: SIGMA, k0, T, R, seed: 5 }), [eta, k0]);
  const floorC = avgNoiseFloor(SIGMA);
  const plateau = avgStationary(eta, SIGMA);

  const idx = Array.from({ length: T }, (_, i) => i);
  const lo = 1e-4;
  const hi = 12;
  const clampV = (v: number) => Math.min(hi, Math.max(lo, v));
  const mk = (m: number[], from = 0) => thin(idx.filter((i) => i >= from && Number.isFinite(m[i])).map((i) => [i + 1, clampV(m[i])] as [number, number]), 260);
  const series = [
    { name: en ? 'last iterate' : 'último iterado', color: COL.sgd, points: mk(sim.msdLast) },
    { name: en ? 'full-run average' : 'promedio de todo el recorrido', color: COL.avg, points: mk(sim.msdPR) },
    { name: en ? 'tail average' : 'promedio de la cola', color: COL.tail, points: mk(sim.msdTail, k0) },
    ...(theory
      ? [
          { name: en ? 'noise floor ∝ 1/k' : 'suelo de ruido ∝ 1/k', color: 'var(--ink-3)', dashed: true, points: [1, T].map((t) => [t, clampV(floorC / t)] as [number, number]) },
          { name: en ? 'last-iterate plateau' : 'meseta del último iterado', color: 'var(--ink-3)', dashed: true, points: [[1, clampV(plateau)], [T, clampV(plateau)]] as [number, number][] },
        ]
      : []),
  ];

  const pt = (a: Float64Array, i: number): Vec2 => [a[2 * i], a[2 * i + 1]];
  const pathPts = thin(idx.slice(0, k + 1).map((i) => pt(sim.path, i)), 500);
  const prPts = thin(idx.slice(0, k + 1).map((i) => pt(sim.pr, i)), 300);
  const tailPts = idx.slice(k0, k + 1).filter((i) => Number.isFinite(sim.tail[2 * i])).map((i) => pt(sim.tail, i));
  const tailThin = thin(tailPts, 300);
  const [l1, l2] = AVG_LAMS;
  const h = narrow ? 250 : 340;

  const eLast = sim.msdLast[k];
  const ePR = sim.msdPR[k];
  const eTail = sim.msdTail[k];
  const better = ePR < eLast;

  let status: { tone: 'info' | 'good' | 'warn'; text: string };
  if (k < 40) {
    status = { tone: 'info', text: en ? 'At first the average is worse than the last iterate: it carries the starting-point bias. Advance the animation and see where the curves cross.' : 'Al principio el promedio es peor que el último iterado: arrastra el punto de partida. Avanza la animación y mira dónde se cruzan las curvas.' };
  } else if (Number.isFinite(eTail) && eTail < ePR) {
    status = { tone: 'good', text: en ? 'The tail average forgets the start and beats the full-run average, but sees only $k - k_0 + 1$ iterates: its noise floor is somewhat higher. Move $k_0$ to see the tradeoff.' : 'El promedio de la cola olvida el arranque y gana al de todo el recorrido, pero solo ve $k - k_0 + 1$ iterados: su suelo de ruido es algo mayor. Mueve $k_0$ para ver el compromiso.' };
  } else if (better) {
    status = { tone: 'good', text: en ? 'The average now beats the last iterate: its error falls as $1/k$ with constant $\\operatorname{tr}(\\mathbf{A}^{-2}\\Sigma)$ independent of step size, while the last iterate stays on its plateau.' : 'El promedio ya supera al último iterado: su error baja como $1/k$ con una constante $\\operatorname{tr}(\\mathbf{A}^{-2}\\Sigma)$ que no depende del paso, mientras el último iterado se queda en su meseta.' };
  } else {
    status = { tone: 'info', text: en ? 'Average error has two parts: noise (floor $\\propto 1/k$) and start bias, which decays as $1/(\\eta\\mu k)^2$. With small $\\eta$ the bias takes a long time to vanish.' : 'El error del promedio tiene dos partes: el ruido (suelo $\\propto 1/k$) y el sesgo del arranque, que decae como $1/(\\eta\\mu k)^2$. Con $\\eta$ pequeño el sesgo tarda mucho en irse.' };
  }

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setLogEta(-0.5);
        setK0(300);
        setTheory(true);
        stepper.setPlaying(false);
        stepper.setStep(T - 1);
      }}
      hint={en ? "Play the path and see the magenta average settle while iterates still fluctuate. Change $\\eta$ and $k_0$ and compare the three error curves." : "Reproduce la trayectoria y mira cómo el promedio magenta se asienta mientras los iterados siguen vibrando. Cambia $\\eta$ y $k_0$ y compara las tres curvas de error."}
      controls={
        <>
          <Slider label={en ? "Constant step $\\eta$" : "Paso constante $\\eta$"} value={logEta} min={-2} max={0.18} step={0.01} onChange={setLogEta} format={(v) => num(Math.pow(10, v), 3)} color={COL.sgd} />
          <Slider label={en ? "Tail start $k_0$" : "Inicio de la cola $k_0$"} value={k0} min={0} max={800} step={10} onChange={setK0} format={(v) => String(v)} color={COL.tail} />
          <Toggle label={en ? "Show theoretical floor and plateau" : "Mostrar suelo teórico y meseta"} checked={theory} onChange={setTheory} />
          <Player locale={locale} stepper={stepper} label={() => `k = ${k + 1}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Last iterate error²" : "Error² del último iterado"} value={sci(eLast)} color={COL.sgd} />
          <Readout label={en ? "Full-run average error²" : "Error² del promedio de todo el recorrido"} value={sci(ePR)} color={COL.avg} emphasis />
          <Readout label={en ? "Tail average error²" : "Error² del promedio de la cola"} value={Number.isFinite(eTail) ? sci(eTail) : (en ? 'n/a' : 'n/d')} color={COL.tail} />
          <Readout label={en ? "Last ÷ average ratio" : "Cociente último ÷ promedio"} value={num(eLast / ePR, 1)} />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={[-1.3, 2.6]} y={[-1.7, 2.5]} height={h} grid={false} ticks={false} ariaLabel={en ? "One constant-step SGD run, its average and tail average over contours" : "Una réplica de SGD con paso constante, su promedio y su promedio de cola sobre las curvas de nivel"}>
            <Contours f={(x, y) => 0.5 * (l1 * x * x + l2 * y * y)} levels={[0.02, 0.1, 0.3, 0.7, 1.3, 2.2, 3.5]} color="var(--viz-4)" width={1} />
            <Curve points={pathPts} color={COL.sgd} width={1} opacity={0.55} />
            <Curve points={prPts} color={COL.avg} width={2.5} />
            {tailThin.length > 1 && <Curve points={tailThin} color={COL.tail} width={2.5} />}
            <PointMark at={pt(sim.path, k)} color={COL.sgd} r={4} />
            <PointMark at={pt(sim.pr, k)} color={COL.avg} r={5} />
            {Number.isFinite(sim.tail[2 * k]) && <PointMark at={pt(sim.tail, k)} color={COL.tail} r={5} />}
            <PointMark at={[0, 0]} color="var(--ink)" r={5} hollow />
            <PointMark at={AVG_X0} color="var(--ink-3)" r={4} label="x_0" labelOffset={[-14, -12]} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart height={h} marker={k + 1} series={series} x={{ label: en ? 'iteration k (log scale)' : 'iteración k (escala log)', log: true, domain: [1, T], format: (v) => String(v) }} y={{ label: en ? 'mean error² (100 runs)' : 'error² medio (100 réplicas)', log: true, domain: [lo, hi] }} />
        </div>
      </div>
    </Widget>
  );
}
