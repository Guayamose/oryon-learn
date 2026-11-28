import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Segment, Slider, Readout, Callout, RichText, Legend, useNarrow, num } from '@/widgets/kit';
import { dopri5, bdf2, vdpRHS, vdpJac, dp5Radius, Dots, PlotText, pow10 } from './lib';

/*
  Interactivo 3 de m09-l12: la rigidez de Van der Pol.
  Pregunta: ¿por qué un integrador explícito se arrastra en un problema rígido aunque la solución sea suave?
  y1' = y2, y2' = μ(1 − y1²) y2 − y1 desde (2, 0), con rtol = 1e-4 y atol = 1e-6. Dormand-Prince 5(4)
  (explícito, dopri5) y BDF2 de paso variable con Newton (implícito, bdf2), ambos de lib.ts, integran el mismo
  intervalo. Arriba, y1(t) con los pasos de BDF2 marcados; abajo, el tamaño del paso de cada uno en escala
  logarítmica y, en discontinuo, el límite de estabilidad de DP5, 3.31/|λ| con λ el autovalor del jacobiano
  más restrictivo en cada punto. Si el explícito supera su presupuesto de pasos, se detiene y se extrapola.
*/

const MUS = [1, 3, 10, 30, 100, 300, 1000];
const RTOL = 1e-4;
const ATOL = 1e-6;
const BUDGET = 250000;
/** periodos del ciclo límite para cada μ (solve_ivp con Radau y rtol = atol = 1e-10, entre máximos de y1) */
const PERIODS = [6.663, 8.859, 19.078, 50.544, 162.837, 485.142, 1614.401];
/** dos periodos */
const horizon = (i: number) => 2 * PERIODS[i];

/** h máximo estable de DP5 en el estado y: el mínimo sobre los autovalores del jacobiano */
function stabilityLimit(mu: number, y: number[]): number {
  const J = vdpJac(mu, y);
  const tr = J[0][0] + J[1][1];
  const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
  const disc = tr * tr - 4 * det;
  const eig: [number, number][] = disc >= 0 ? [[(tr + Math.sqrt(disc)) / 2, 0], [(tr - Math.sqrt(disc)) / 2, 0]] : [[tr / 2, Math.sqrt(-disc) / 2], [tr / 2, -Math.sqrt(-disc) / 2]];
  let h = Infinity;
  for (const [re, im] of eig) {
    const L = Math.hypot(re, im);
    if (L === 0 || re >= 0) continue; // solo los modos que decaen imponen el límite de estabilidad
    h = Math.min(h, dp5Radius(Math.atan2(im, re)) / L);
  }
  return h;
}

export default function StiffVanDerPol({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [mi, setMi] = useState(4);
  const mu = MUS[mi];
  const T = horizon(mi);

  const sim = useMemo(() => {
    const ex = dopri5(vdpRHS(mu), 0, [2, 0], T, RTOL, ATOL, BUDGET);
    const im = bdf2(mu, [2, 0], T, RTOL, ATOL);
    // muestras reducidas para dibujar
    const every = Math.max(1, Math.floor(ex.accepted.length / 1500));
    const exY: [number, number][] = [[0, 2]];
    const exH: [number, number][] = [];
    const lim: [number, number][] = [];
    for (let i = 0; i < ex.accepted.length; i += every) {
      const s = ex.accepted[i];
      exY.push([s.t, s.y[0]]);
      exH.push([s.t, Math.log10(s.h)]);
      const hl = stabilityLimit(mu, s.y);
      if (Number.isFinite(hl)) lim.push([s.t, Math.log10(hl)]);
    }
    const imY: [number, number][] = [[0, 2], ...im.accepted.map((s) => [s.t, s.y[0]] as [number, number])];
    const imH = im.accepted.map((s) => [s.t, Math.log10(s.h)] as [number, number]);
    return { ex, im, exY, exH, imY, imH, lim };
  }, [mu, T]);

  const { ex, im } = sim;
  const exDone = ex.finished;
  const exSteps = ex.accepted.length;
  const exStepsEst = exDone ? exSteps : Math.round((exSteps * T) / ex.tEnd);
  const exEvalsEst = exDone ? ex.nfev : Math.round((ex.nfev * T) / ex.tEnd);
  const ratio = exEvalsEst / im.nfev;

  const lhAll = [...sim.exH, ...sim.imH, ...sim.lim].map((p) => p[1]);
  const lhLo = Math.floor(Math.min(...lhAll) - 0.2);
  const lhMax = Math.ceil(Math.max(...lhAll) + 0.2);
  // el Plot recorta lo que cae fuera del área interior: las etiquetas de los ejes van dentro,
  // en una franja libre a la izquierda (x < 0) y abajo (bajo lhLo)
  const lhMin = lhLo - 0.12 * (lhMax - lhLo);
  const xPad = 0.075 * T;
  const yTicks: number[] = [];
  for (let p = lhLo; p <= lhMax - 0.25; p++) yTicks.push(p);

  return (
    <Widget locale={locale}
      onReset={() => setMi(4)}
      hint={tr("Sube $\\mu$. Mientras la solución avanza despacio por las ramas lentas, el paso del explícito se queda pegado a su límite de estabilidad (discontinua) y el implícito da zancadas.", "Raise $\\mu$. While the solution advances slowly along the slow branches, the explicit step stays near its stability limit (dashed) and the implicit method takes long strides.")}
      controls={
        <>
          <Slider label="$\mu$" value={mi} min={0} max={MUS.length - 1} step={1} onChange={(v) => setMi(Math.round(v))} format={(v) => String(MUS[Math.round(v)])} />
          <Readout label={tr("Dos periodos", "Two periods")} value={`[0, ${num(T, 0)}]`} />
          <Readout label="rtol / atol" value="10⁻⁴ / 10⁻⁶" />
        </>
      }
      readouts={
        <>
          <Readout label={tr("DP5: pasos (rechazos)", "DP5: steps (rejections)")} value={`${exDone ? '' : '≈ '}${exStepsEst.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')} (${ex.rejected.length.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')})`} color="var(--viz-2)" />
          <Readout label={tr("DP5: evaluaciones de f", "DP5: f evaluations")} value={`${exDone ? '' : '≈ '}${exEvalsEst.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')}`} color="var(--viz-2)" />
          <Readout label={tr("BDF2: pasos (rechazos)", "BDF2: steps (rejections)")} value={`${im.accepted.length.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')} (${im.rejected})`} color="var(--viz-1)" />
          <Readout label={tr("BDF2: evaluaciones de f", "BDF2: f evaluations")} value={im.nfev.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')} color="var(--viz-1)" />
          <Readout label={tr("BDF2: sistemas de Newton", "BDF2: Newton systems")} value={im.nlu.toLocaleString(locale === 'en' ? 'en-US' : 'es-ES')} color="var(--viz-1)" />
          <Readout label={tr("Evaluaciones: explícito / implícito", "Evaluations: explicit / implicit")} value={`${num(ratio, ratio < 10 ? 2 : 0)}×`} emphasis />
          <Callout tone={ratio > 3 ? 'warn' : 'info'}>
            <RichText
              text={
                locale === 'en' ? (ratio < 1 ? `With $\\mu = ${mu}$ the problem is not stiff: the fifth-order explicit method wins over the second-order implicit method, which needs more steps and solves a system each time.` : !exDone ? `The explicit method exhausts ${BUDGET.toLocaleString('en-US')} steps at $t = ${num(ex.tEnd, 0)}$; reaching $t = ${num(T, 0)}$ would need about ${exStepsEst.toLocaleString('en-US')}. Stability, not precision, sets its step.` : `With $\\mu = ${mu}$ the explicit method needs ${num(ratio, 0)} times more evaluations. On slow branches its step is set by $h\\abs{\\lambda} \\le 3.31$, not the tolerance.`) : ratio < 1
                  ? `Con $\\mu = ${mu}$ el problema no es rígido: el explícito de orden 5 gana al implícito de orden 2, que necesita más pasos y resuelve un sistema en cada uno.`
                  : !exDone
                    ? `El explícito agota ${BUDGET.toLocaleString('es-ES')} pasos en $t = ${num(ex.tEnd, 0)}$; para llegar a $t = ${num(T, 0)}$ necesitaría unos ${exStepsEst.toLocaleString('es-ES')}. Su paso no lo marca la precisión, sino la estabilidad.`
                    : `Con $\\mu = ${mu}$ el explícito necesita ${num(ratio, 0)} veces más evaluaciones. En las ramas lentas su paso vale lo que permite $h\\abs{\\lambda} \\le 3.31$, no lo que pide la tolerancia.`
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Solución $y_1(t)$", "Solution $y_1(t)$")} />
      </div>
      <Plot x={[-xPad, T]} y={[-2.6, 2.6]} equal={false} height={narrow ? 150 : 170} grid ticks={!narrow} ariaLabel={tr("Solución del oscilador de Van der Pol", "Van der Pol oscillator solution")}>
        <Curve points={sim.exY} color="var(--viz-2)" width={2.2} opacity={0.75} />
        <Curve points={sim.imY} color="var(--viz-1)" width={1.2} opacity={0.9} />
        <Dots points={sim.imY} r={2} color="var(--viz-1)" />
        {!exDone && <Segment from={[ex.tEnd, -2.6]} to={[ex.tEnd, 2.6]} color="var(--viz-2)" width={1.2} dashed />}
      </Plot>
      <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={tr("Tamaño del paso $h$ (escala logarítmica)", "Step size $h$ (log scale)")} />
      </div>
      <Plot x={[-xPad, T]} y={[lhMin, lhMax]} equal={false} height={narrow ? 200 : 230} grid={false} axes={false} ticks={false} ariaLabel={tr("Tamaño del paso de cada integrador", "Step size for each integrator")}>
        {yTicks.map((p) => (
          <g key={p}>
            <Segment from={[0, p]} to={[T, p]} color="var(--viz-grid)" width={1} />
            <PlotText at={[-xPad, p]} anchor="start" offset={[2, 4]} size={11} weight={400}>
              {pow10(10 ** p)}
            </PlotText>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <PlotText key={f} at={[f * T, lhMin]} offset={[0, -4]} size={11} weight={400} anchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>
            {f === 1 ? `t = ${num(T, 0)}` : num(f * T, 0)}
          </PlotText>
        ))}
        <Curve points={sim.exH} color="var(--viz-2)" width={2.4} opacity={0.85} />
        <Curve points={sim.imH} color="var(--viz-1)" width={1.6} />
        <Dots points={sim.imH} r={1.8} color="var(--viz-1)" />
        {/* encima de la curva de DP5, que va pegada a él en las ramas lentas */}
        <Curve points={sim.lim} color="var(--ink)" width={1.2} dashed />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("Dormand-Prince 5(4), explícito", "Dormand–Prince 5(4), explicit"), color: 'var(--viz-2)' },
            { label: tr("BDF2 de paso variable, implícito", "Variable-step BDF2, implicit"), color: 'var(--viz-1)' },
            { label: tr("límite de estabilidad de DP5", "DP5 stability limit"), color: 'var(--ink-2)', kind: 'dash' },
          ]}
        />
      </div>
      <p style={{ font: '400 0.75rem var(--font-sans)', color: 'var(--ink-3)', margin: '0.3rem 0.25rem 0' }}>
        {locale === 'en' ? `μ = ${mu}: ${exDone ? '' : '≈ '}${exStepsEst.toLocaleString('en-US')} explicit steps versus ${im.accepted.length.toLocaleString('en-US')} implicit steps${exDone ? '' : ` (explicit stops at t = ${num(ex.tEnd, 0)} and the rest is extrapolated)`}.` : `μ = ${mu}: ${exDone ? '' : '≈ '}${exStepsEst.toLocaleString('es-ES')} pasos explícitos frente a ${im.accepted.length.toLocaleString('es-ES')} implícitos${exDone ? '' : ` (el explícito se detiene en t = ${num(ex.tEnd, 0)} y el resto se extrapola)`}.`}
      </p>
    </Widget>
  );
}
