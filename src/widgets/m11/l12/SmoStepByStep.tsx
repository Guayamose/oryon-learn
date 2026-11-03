import { useMemo, useState } from 'react';
import { Widget, Plot, Segment, InfiniteLine, PointMark, Polygon, FunctionGraph, Label, Segmented, Readout, Callout, RichText, Legend, LineChart, Player, useStepper, useNarrow, num } from '@/widgets/kit';
import { SMO_X, SMO_Y, smoLinear, alphaKind, levelLine, type PairRule } from './lib';
import { Corridor, Ring, DataPoint, PlotText } from './ui';

/*
  Interactivo 3 de m11-l12: SMO paso a paso.
  Pregunta: ¿qué hace exactamente cada paso de SMO y por qué converge tan deprisa con la regla de máxima violación?
  Datos: los 20 puntos de SMO_X (celda «SMO desde cero»). Se ejecuta SMO (tolerancia 1e−3, la de LIBSVM) y se graba
  cada paso. A la izquierda, los datos con la frontera y el pasillo del paso actual y el par (i, j) resaltado.
  Arriba a la derecha, el cuadrado [0, C]² de (α_i, α_j): la recta de la restricción y_i α_i + y_j α_j = cte, el
  segmento factible (entre L y H), el punto de partida, el óptimo sin caja y el recortado. Debajo, la ganancia del
  objetivo dual a lo largo de esa recta, ΔD(α_j) = (E_i − E_j) t − ½ η t² con t = y_j (α_j − α_j^old): una parábola
  cuyo máximo es el óptimo sin caja. Abajo, el objetivo dual y la máxima violación de KKT por paso. Con «Al azar», el
  par se elige uniformemente (rng del kit): la misma fórmula, muchos más pasos.
*/

const XR: [number, number] = [-2.4, 2.6];
const YR: [number, number] = [-1.8, 2.2];
type CKey = '0.1' | '1' | '10';

export default function SmoStepByStep() {
  const narrow = useNarrow();
  const [cKey, setCKey] = useState<CKey>('1');
  const [rule, setRule] = useState<PairRule>('mvp');
  const C = Number(cKey);
  const run = useMemo(() => smoLinear(SMO_X, SMO_Y, C, { tol: 1e-3, maxIter: 5000, record: true, pairs: rule, seed: 7 }), [C, rule]);
  const best = useMemo(() => smoLinear(SMO_X, SMO_Y, C, { tol: 1e-10, maxIter: 100000 }), [C]);
  const mvpIters = useMemo(() => smoLinear(SMO_X, SMO_Y, C, { tol: 1e-3, maxIter: 5000 }).iters, [C]);
  const total = run.steps.length;
  const stepper = useStepper(Math.max(1, total), { interval: rule === 'mvp' ? 700 : 60 });
  const k = Math.min(stepper.step, total - 1);
  const st = run.steps[k];
  const dStar = best.duals[best.duals.length - 1];

  // geometría del cuadrado de (α_i, α_j)
  const sgn = SMO_Y[st.i] * SMO_Y[st.j]; // α_i = α_i^old + s (α_j^old − α_j)
  const aiAt = (aj: number) => st.aiOld + sgn * (st.ajOld - aj);
  const pad = 0.55 * C;
  const sq: [number, number] = [-pad, C + pad];
  const tOf = (aj: number) => SMO_Y[st.j] * (aj - st.ajOld);
  const gain = (aj: number) => (st.Ei - st.Ej) * tOf(aj) - 0.5 * st.eta * tOf(aj) ** 2;
  const ajUncShow = Math.min(Math.max(st.ajUnc, sq[0]), sq[1]);
  const clipped = Math.abs(st.ajUnc - st.aj) > 1e-9 * C;
  const gMax = Math.max(1e-6, gain(st.ajUnc), gain(st.aj));
  const gMin = Math.min(gain(sq[0]), gain(sq[1]), -0.2 * gMax);

  const dualSeries: [number, number][] = run.duals.map((d, t) => [t, d]);
  const gapSeries: [number, number][] = run.gaps.map((g, t) => [t, Math.max(g, 1e-4)]);
  const kindName = (a: number) => (alphaKind(a, C) === 0 ? '0' : alphaKind(a, C) === 2 ? 'C' : 'libre');

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setCKey('1');
        setRule('mvp');
        stepper.reset();
      }}
      hint="Reproduce o avanza paso a paso. En cada paso SMO solo mueve dos multiplicadores, por la recta que conserva $\sum_i \alpha_i y_i = 0$."
      controls={
        <>
          <Player stepper={stepper} label={(s) => `paso ${Math.min(s, total - 1) + 1} de ${total}`} />
          <Segmented label="C" value={cKey} options={[{ value: '0.1', label: '0.1' }, { value: '1', label: '1' }, { value: '10', label: '10' }]} onChange={(v) => { setCKey(v); stepper.reset(); }} />
          <Segmented label="Elección del par" value={rule} options={[{ value: 'mvp', label: 'Máxima violación' }, { value: 'random', label: 'Al azar' }]} onChange={(v) => { setRule(v); stepper.reset(); }} />
        </>
      }
      readouts={
        <>
          <Readout label="Par $(i, j)$ e $y_i y_j$" value={`(${st.i + 1}, ${st.j + 1}),  ${sgn > 0 ? '+1' : '−1'}`} />
          <Readout label="$E_i - E_j$ y $\eta$" value={`${num(st.Ei - st.Ej, 3)} y ${num(st.eta, 3)}`} />
          <Readout label="$[L, H]$ para $\alpha_j$" value={`[${num(st.L, 3)}, ${num(st.H, 3)}]`} />
          <Readout label="$\alpha_j$: sin caja → recortado" value={`${num(st.ajUnc, 3)} → ${num(st.aj, 3)}`} emphasis={clipped} />
          <Readout label="$\alpha_i$ y $\alpha_j$ quedan" value={`${kindName(st.ai)} y ${kindName(st.aj)}`} />
          <Readout label="Ganancia dual $\Delta D$" value={num(st.dAfter - st.dBefore, 4)} />
          <Readout label="Violación de KKT antes del paso" value={num(st.gap, 4)} />
          <Callout tone={k === total - 1 ? 'good' : 'info'}>
            <RichText
              text={
                k === total - 1
                  ? `Tras ${total} pasos la violación es ${num(run.gap, 5)} < $10^{-3}$: KKT se cumple con la tolerancia de LIBSVM y $D = ${num(run.duals[run.duals.length - 1], 4)}$ (óptimo ${num(dStar, 4)}).${rule === 'random' ? ` Con la regla de máxima violación bastan ${mvpIters} pasos.` : ''}`
                  : clipped
                    ? 'El óptimo sin restricciones se sale de la caja: SMO lo recorta al extremo del segmento factible y uno de los dos α queda en una cota.'
                    : 'El óptimo de la parábola cae dentro del segmento: el paso es exacto y no hace falta recortar.'
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 0.8fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={XR} y={YR} height={narrow ? 300 : 360} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel="Datos, frontera actual de SMO y par elegido">
            <Corridor w={st.w} b={st.b} xr={XR} yr={YR} />
            <InfiniteLine {...levelLine(best.w, best.b, 0)} color="var(--ink-3)" width={1.25} dashed opacity={0.7} />
            {SMO_X.map((p, t) => (alphaKind(st.alpha[t], C) > 0 ? <Ring key={`r${t}`} at={p} r={8} dashed={alphaKind(st.alpha[t], C) === 2} /> : null))}
            {[st.i, st.j].map((t, q) => (
              <Ring key={`p${q}`} at={SMO_X[t]} r={13} color="var(--viz-7)" />
            ))}
            {SMO_X.map((p, t) => (
              <DataPoint key={t} at={p} yy={SMO_Y[t]} faded={alphaKind(st.alpha[t], C) === 0} />
            ))}
            <PlotText at={SMO_X[st.i]} offset={[0, -22]} style={{ fill: 'var(--viz-7)' }}>
              {`i = ${st.i + 1}`}
            </PlotText>
            <PlotText at={SMO_X[st.j]} offset={[0, 22]} style={{ fill: 'var(--viz-7)' }}>
              {`j = ${st.j + 1}`}
            </PlotText>
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <Plot x={sq} y={sq} height={narrow ? 240 : 250} grid={false} axes={false} ticks={false} margin={{ left: 22, bottom: 18, top: 6, right: 6 }} ariaLabel="Cuadrado de los dos multiplicadores con la recta de la restricción">
            <Polygon points={[[0, 0], [C, 0], [C, C], [0, C]]} fill="var(--viz-7)" fillOpacity={0.07} stroke="var(--ink-3)" width={1.25} />
            <InfiniteLine point={[st.aiOld, st.ajOld]} direction={[-sgn, 1]} color="var(--ink-3)" width={1} dashed />
            <Segment from={[aiAt(st.L), st.L]} to={[aiAt(st.H), st.H]} color="var(--viz-7)" width={3.5} />
            <PointMark at={[st.aiOld, st.ajOld]} color="var(--ink-2)" r={5} hollow />
            <PointMark at={[aiAt(ajUncShow), ajUncShow]} color="var(--viz-8)" r={4.5} hollow />
            <PointMark at={[st.ai, st.aj]} color="var(--viz-7)" r={5.5} />
            <Label at={[C / 2, 0]} offset={[-6, 4]} tex="\alpha_i" color="var(--ink-2)" />
            <Label at={[0, C / 2]} offset={[-22, -10]} tex="\alpha_j" color="var(--ink-2)" />
            <PlotText at={[C, 0]} offset={[0, 10]}>{`C = ${C}`}</PlotText>
            <PlotText at={[0, 0]} offset={[-8, 10]}>{'0'}</PlotText>
          </Plot>
          <div style={{ font: '600 0.75rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.2rem 0 0 0.25rem' }}>
            <RichText text="Ganancia $\Delta D$ a lo largo de la recta, frente a $\alpha_j$" />
          </div>
          <Plot x={sq} y={[gMin * 1.1, gMax * 1.35]} equal={false} height={narrow ? 120 : 115} grid={false} axes={false} ticks={false} margin={{ left: 22, bottom: 6, top: 6, right: 6 }} ariaLabel="Ganancia del objetivo dual a lo largo de la recta">
            <Polygon points={[[sq[0], gMin * 1.1], [st.L, gMin * 1.1], [st.L, gMax * 1.35], [sq[0], gMax * 1.35]]} fill="var(--ink-3)" fillOpacity={0.1} width={0} />
            <Polygon points={[[st.H, gMin * 1.1], [sq[1], gMin * 1.1], [sq[1], gMax * 1.35], [st.H, gMax * 1.35]]} fill="var(--ink-3)" fillOpacity={0.1} width={0} />
            <Segment from={[sq[0], 0]} to={[sq[1], 0]} color="var(--viz-axis)" width={1} />
            <FunctionGraph f={gain} color="var(--viz-7)" width={2} />
            <PointMark at={[ajUncShow, gain(ajUncShow)]} color="var(--viz-8)" r={4.5} hollow />
            <PointMark at={[st.aj, gain(st.aj)]} color="var(--viz-7)" r={5} />
          </Plot>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', marginTop: '0.4rem' }}>
        <div style={{ minWidth: 0 }}>
          <LineChart height={150} marker={k} endDots={false} series={[{ name: 'D(α)', color: 'var(--viz-7)', points: dualSeries }, { name: 'óptimo D*', color: 'var(--ink-3)', dashed: true, points: [[0, dStar], [total, dStar]] }]} x={{ label: 'paso', domain: [0, total] }} y={{ label: 'objetivo dual' }} />
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart height={150} marker={k} endDots={false} series={[{ name: 'máxima violación', color: 'var(--viz-8)', points: gapSeries }, { name: 'tolerancia 10⁻³', color: 'var(--ink-3)', dashed: true, points: [[0, 1e-3], [total, 1e-3]] }]} x={{ label: 'paso', domain: [0, total] }} y={{ label: 'm(α) − M(α)', log: true, domain: [5e-4, 20] }} />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'par elegido $(i, j)$', color: 'var(--viz-7)', kind: 'dot' },
            { label: 'segmento factible', color: 'var(--viz-7)', kind: 'line' },
            { label: 'óptimo sin caja', color: 'var(--viz-8)', kind: 'dot' },
            { label: 'frontera final', color: 'var(--ink-3)', kind: 'dash' },
            { label: 'anillo: soporte (discontinuo si $\\alpha = C$)', color: 'var(--ink)', kind: 'line' },
          ]}
        />
      </div>
    </Widget>
  );
}
