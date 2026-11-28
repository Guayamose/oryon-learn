import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import {
  Widget,
  Plot,
  Curve,
  PointMark,
  Segment,
  Slider,
  Segmented,
  Toggle,
  Readout,
  Callout,
  Legend,
  RichText,
  LineChart,
  Player,
  useStepper,
  useNarrow,
  VIZ,
  type Vec2,
} from '@/widgets/kit';
import { COL, makeLassoData, lassoPath, f, panelTitle, PlotText } from './lib';

/*
  Interactivo 4 de m06-l15: caminos de regularización y arranque en caliente.
  Pregunta: ¿cuánto ahorra resolver el lasso para toda una rejilla de λ reutilizando la solución anterior?
  Datos sintéticos (n = 60, p = 12, columnas estandarizadas, 4 variables con señal). Se calcula, con descenso por coordenadas,
  el camino de 50 valores de λ desde λ_max hasta 10⁻³ λ_max, una vez desde cero en cada λ y otra con arranque en caliente.
  El lector recorre λ, cambia la tolerancia y la correlación entre columnas y compara las pasadas necesarias.
*/

const K = 50;
const START = 30;
const RATIO = 1e-3;
const SIGNAL = [0, 3, 6, 9];
const TOLS = [1e-2, 1e-4, 1e-6];
const CORRS = [0, 0.5, 0.9];

export default function LassoPathWarmStart({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [corrIdx, setCorrIdx] = useState(1);
  const [tolIdx, setTolIdx] = useState(1);
  const [showCold, setShowCold] = useState(true);
  const narrow = useNarrow();
  const stepper = useStepper(K, { interval: 150, startAtEnd: false });
  useEffect(() => stepper.setStep(START), []); // eslint-disable-line react-hooks/exhaustive-deps

  const data = useMemo(() => makeLassoData(CORRS[corrIdx]), [corrIdx]);
  const path = useMemo(() => lassoPath(data, K, RATIO, TOLS[tolIdx]), [data, tolIdx]);

  const k = stepper.step;
  const lamK = path.lams[k];
  const wK = path.W[k];
  const nnz = Array.from(wK).filter((v) => v !== 0).length;
  const totalCold = path.cold.reduce((a, b) => a + b, 0);
  const totalWarm = path.warm.reduce((a, b) => a + b, 0);
  const cumCold = path.cold.slice(0, k + 1).reduce((a, b) => a + b, 0);
  const cumWarm = path.warm.slice(0, k + 1).reduce((a, b) => a + b, 0);

  // eje horizontal del camino: −log10(λ/λ_max) de 0 a 3, para que λ baje hacia la derecha como en el panel de pasadas
  const xs = path.lams.map((l) => -Math.log10(l / data.lamMax));
  const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶'];
  const coefMax = Math.max(0.5, ...path.W.flatMap((w) => Array.from(w).map((v) => Math.abs(v)))) * 1.2;

  const colorOf = (j: number) => (SIGNAL.includes(j) ? VIZ(SIGNAL.indexOf(j) + 1) : 'var(--ink-3)');

  const chartSeries = [
    ...(showCold ? [{ name: en ? 'Cold start' : 'Desde cero', color: COL.cold, points: path.cold.map((v, i) => [i, v] as [number, number]) }] : []),
    { name: en ? 'Warm start' : 'Arranque en caliente', color: COL.warm, points: path.warm.map((v, i) => [i, v] as [number, number]) },
  ];
  const yMax = Math.max(4, ...(showCold ? path.cold : path.warm)) * 1.1;

  const ratio = totalWarm > 0 ? totalCold / totalWarm : 1;
  let note: { tone: 'info' | 'good' | 'warn'; text: string };
  if (tolIdx === 2 && corrIdx === 2) {
    note = { tone: 'warn', text: en ? `With highly correlated columns and strict tolerance, the last passes’ linear convergence dominates and warm starts save only a factor of ${f(ratio, 1)}: savings occur mainly at the start of each $\\lambda$.` : `Con columnas muy correlacionadas y tolerancia estricta, la convergencia lineal de las últimas pasadas manda y el arranque en caliente solo ahorra un factor ${f(ratio, 1)}: el ahorro está sobre todo en el tramo inicial de cada $\\lambda$.` };
  } else if (ratio >= 2.5) {
    note = { tone: 'good', text: en ? `The full path costs ${totalWarm} passes with warm starts versus ${totalCold} from zero: ${f(ratio, 1)} times fewer. Each $\\lambda$ starts with a solution that nearly meets the new threshold.` : `El camino completo cuesta ${totalWarm} pasadas con arranque en caliente frente a ${totalCold} desde cero: ${f(ratio, 1)} veces menos. Cada $\\lambda$ parte de una solución que ya casi cumple el nuevo umbral.` };
  } else {
    note = { tone: 'info', text: en ? `${totalWarm} warm-start passes versus ${totalCold} from zero (${f(ratio, 1)} times fewer). Peaks in the aqua curve mark values of $\\lambda$ where a variable enters the model.` : `${totalWarm} pasadas con arranque en caliente frente a ${totalCold} desde cero (${f(ratio, 1)} veces menos). Los picos de la curva aguamarina son los $\\lambda$ en los que una variable entra en el modelo.` };
  }

  const hP = narrow ? 300 : 360;

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setCorrIdx(1);
        setTolIdx(1);
        setShowCold(true);
        stepper.setPlaying(false);
        stepper.setStep(START);
      }}
      hint={en ? "Move $\\lambda$ along the path or press play. Compare passes with and without warm starts; change the tolerance and correlation between columns." : "Mueve $\\lambda$ a lo largo del camino o pulsa reproducir. Compara las pasadas con y sin arranque en caliente; cambia la tolerancia y la correlación entre las columnas."}
      controls={
        <>
          <Slider
            label={en ? "Position on the $\\lambda$ path" : "Posición en el camino de $\\lambda$"}
            value={k}
            min={0}
            max={K - 1}
            step={1}
            onChange={(v) => {
              stepper.setPlaying(false);
              stepper.setStep(v);
            }}
            format={(v) => `${v + 1} / ${K}`}
            color={COL.cd}
          />
          <Segmented<string>
            label={en ? "Correlation between columns" : "Correlación entre columnas"}
            value={String(corrIdx)}
            onChange={(v) => setCorrIdx(Number(v))}
            options={CORRS.map((c, i) => ({ value: String(i), label: c === 0 ? (en ? 'none' : 'ninguna') : String(c) }))}
          />
          <Segmented<string>
            label={en ? "Tolerance (relative gap)" : "Tolerancia (brecha relativa)"}
            value={String(tolIdx)}
            onChange={(v) => setTolIdx(Number(v))}
            options={TOLS.map((t, i) => ({ value: String(i), label: `10⁻${SUP[Math.round(-Math.log10(t))]}` }))}
          />
          <Toggle label={en ? "Show cold start" : "Mostrar el arranque desde cero"} checked={showCold} onChange={setShowCold} color={COL.cold} />
          <Player locale={locale} stepper={stepper} label={(s) => `λ ${en ? 'no.' : 'n.º'} ${s + 1} / ${K}`} />
        </>
      }
      readouts={
        <>
          <Readout label="$\lambda/\lambda_{\max}$" value={f(lamK / data.lamMax, 4)} emphasis />
          <Readout label={en ? "Nonzero variables" : "Variables no nulas"} value={`${nnz} ${en ? 'of' : 'de'} ${data.p}`} />
          <Readout label={en ? "Passes at this $\\lambda$, cold start" : "Pasadas en este $\\lambda$, desde cero"} value={String(path.cold[k])} color={COL.cold} />
          <Readout label={en ? "Passes at this $\\lambda$, warm start" : "Pasadas en este $\\lambda$, arranque en caliente"} value={String(path.warm[k])} color={COL.warm} />
          <Readout label={en ? "Cumulative so far (cold / warm)" : "Acumuladas hasta aquí (cero / caliente)"} value={`${cumCold} / ${cumWarm}`} />
          <Readout label={en ? "Full path (cold / warm)" : "Camino completo (cero / caliente)"} value={`${totalCold} / ${totalWarm}`} emphasis />
          <Callout tone={note.tone}>
            <RichText text={note.text} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Coefficient path $\\hat{\\vb{w}}(\\lambda)$ (the four signal variables in color)" : "Camino de coeficientes $\\hat{\\vb{w}}(\\lambda)$ (las cuatro variables con señal, en color)"} />
          </div>
          <Plot x={[-0.15, 3.15]} y={[-coefMax, coefMax]} equal={false} height={hP} grid={false} ticks={false} margin={{ left: 12, right: 12, top: 8, bottom: 22 }} ariaLabel={en ? "Lasso regularization path: coefficients versus log λ" : "Camino de regularización del lasso: coeficientes según log λ"}>
            <Segment from={[-0.15, 0]} to={[3.15, 0]} color="var(--viz-axis)" width={1.25} />
            {[0, 1, 2, 3].map((e) => (
              <g key={e}>
                <Segment from={[e, -coefMax]} to={[e, coefMax]} color="var(--viz-grid)" width={1} />
                <PlotText at={[e, -coefMax]} offset={[0, -9]} size={11} color="var(--viz-text)">
                  {e === 0 ? '1' : `10⁻${SUP[e]}`}
                </PlotText>
              </g>
            ))}
            {Array.from({ length: data.p }, (_, j) => j)
              .sort((a, b) => Number(SIGNAL.includes(a)) - Number(SIGNAL.includes(b)))
              .map((j) => (
                <Curve key={j} points={xs.map((x, i) => [x, path.W[i][j]] as Vec2)} color={colorOf(j)} width={SIGNAL.includes(j) ? 2.25 : 1.1} opacity={SIGNAL.includes(j) ? 1 : 0.7} />
              ))}
            <Segment from={[xs[k], -coefMax]} to={[xs[k], coefMax]} color="var(--ink)" width={1.5} dashed />
            {Array.from({ length: data.p }, (_, j) => j).map((j) => (
              <PointMark key={`p${j}`} at={[xs[k], wK[j]]} color={colorOf(j)} r={SIGNAL.includes(j) ? 4.5 : 3} />
            ))}
            <PlotText at={[xs[k], coefMax]} offset={[xs[k] < 1.2 ? 6 : -6, 10]} anchor={xs[k] < 1.2 ? 'start' : 'end'} color="var(--ink)">
              {`λ = ${f(lamK / data.lamMax, 3)} ${en ? 'λmax' : 'λmáx'}`}
            </PlotText>
          </Plot>
          <div style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--ink-3)' }}>
            <RichText text={en ? "$\\lambda/\\lambda_{\\max}$ (logarithmic scale, decreasing to the right)" : "$\\lambda/\\lambda_{\\max}$ (escala logarítmica, decreciente hacia la derecha)"} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Complete passes needed for each $\\lambda$ on the path" : "Pasadas completas necesarias para cada $\\lambda$ del camino"} />
          </div>
          <LineChart height={hP} marker={k} series={chartSeries} x={{ label: en ? 'λ no. (largest to smallest)' : 'n.º de λ (de mayor a menor)', domain: [0, K - 1] }} y={{ label: en ? 'passes' : 'pasadas', domain: [0, yMax] }} />
        </div>
      </div>
      <Legend
        items={[
          { label: en ? 'cold start at each $\\lambda$' : 'desde cero en cada $\\lambda$', color: COL.cold },
          { label: en ? 'warm start' : 'arranque en caliente', color: COL.warm },
          { label: en ? 'variables without signal' : 'variables sin señal', color: 'var(--ink-3)' },
        ]}
      />
    </Widget>
  );
}
