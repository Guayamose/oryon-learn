import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Widget, Plot, Curve, PointMark, Slider, Segmented, Readout, Callout, RichText, LineChart, Legend, Player, useStepper, useNarrow, num, type Series } from '@/widgets/kit';
import { lorenzRK4, LORENZ_LAMBDA, sci } from './lib';

/*
  Interactivo 5 de m09-l12: caos como mal condicionamiento.
  Pregunta: ¿cuánto tiempo sirve una simulación de un sistema caótico y qué significa que dos simulaciones
  discrepen? Lorenz (σ = 10, ρ = 28, β = 8/3) integrado con RK4 de paso fijo (lorenzRK4 de lib.ts). Modo
  «condición inicial»: dos trayectorias con el mismo paso h = 0.002 que empiezan separadas δ₀ en x. Modo «paso»:
  la misma condición inicial con h = 0.002 y h = 0.001, de modo que solo las separa el error del integrador.
  Abajo, log10 de la distancia entre ambas frente a t y la recta de pendiente λ₁ = 0.9056 (Sprott, 2003).
*/

const H = 0.002;
const TMAX = 50;
const EVERY = 10; // una muestra cada 0.02 unidades de tiempo
const FRAMES = 250;

export default function LorenzDivergence({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const narrow = useNarrow();
  const [mode, setMode] = useState<'ci' | 'paso'>('ci');
  const [logD, setLogD] = useState(-12);
  const stepper = useStepper(FRAMES + 1, { interval: 50 });
  useEffect(() => stepper.setStep(FRAMES), []); // eslint-disable-line react-hooks/exhaustive-deps
  const d0 = 10 ** logD;

  const sim = useMemo(() => {
    const n = Math.round(TMAX / H);
    const A = lorenzRK4([1, 1, 1], H, n, EVERY);
    const B = mode === 'ci' ? lorenzRK4([1 + d0, 1, 1], H, n, EVERY) : lorenzRK4([1, 1, 1], H / 2, 2 * n, 2 * EVERY);
    const sep: [number, number][] = A.map((a, i) => {
      const b = B[i];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      return [i * H * EVERY, Math.max(d, 1e-17)];
    });
    const tHit = sep.find(([, d]) => d >= 1)?.[0] ?? null;
    const meanZ = (P: [number, number, number][]) => {
      const i0 = Math.round(5 / (H * EVERY));
      let s = 0;
      for (let i = i0; i < P.length; i++) s += P[i][2];
      return s / (P.length - i0);
    };
    return { A, B, sep, tHit, zA: meanZ(A), zB: meanZ(B) };
  }, [mode, d0]);

  const k = Math.min(stepper.step, FRAMES);
  const idx = Math.round((k / FRAMES) * (sim.A.length - 1));
  const tNow = idx * H * EVERY;
  const xz = (P: [number, number, number][]) => P.slice(0, idx + 1).map((p) => [p[0], p[2]] as [number, number]);
  const ref0 = mode === 'ci' ? d0 : sim.sep[Math.round(1 / (H * EVERY))][1];
  const refT0 = mode === 'ci' ? 0 : 1;
  const series: Series[] = [
    { name: tr("distancia entre las dos", "distance between the two"), color: 'var(--viz-5)', points: sim.sep.filter((_, i) => i % 2 === 0) },
    {
      name: tr("pendiente λ₁ = 0.9056", "slope λ₁ = 0.9056"),
      color: 'var(--ink-2)',
      dashed: true,
      points: [
        [refT0, ref0],
        [TMAX, Math.min(1e4, ref0 * Math.exp(LORENZ_LAMBDA * (TMAX - refT0)))],
      ],
    },
  ];
  const predicted = Math.log(1 / d0) / LORENZ_LAMBDA;
  const a = sim.A[idx];
  const b = sim.B[idx];

  return (
    <Widget locale={locale}
      onReset={() => {
        setMode('ci');
        setLogD(-12);
        stepper.setPlaying(false);
        stepper.setStep(FRAMES);
      }}
      hint={tr("Reproduce y mira cuándo se separan las dos trayectorias. Cambia $\\delta_0$: cada factor 10 menos solo compra $\\ln 10 / \\lambda_1 \\approx 2.5$ unidades de tiempo.", "Play and see when the two trajectories diverge. Change $\\delta_0$: each factor of 10 reduction buys only $\\ln 10 / \\lambda_1 \\approx 2.5$ time units.")}
      controls={
        <>
          <Segmented
            label={tr("Qué separa a las dos simulaciones", "What separates the two simulations")}
            value={mode}
            options={[
              { value: 'ci', label: tr("condición inicial", "initial condition") },
              { value: 'paso', label: tr("paso h y h/2", "step h and h/2") },
            ]}
            onChange={setMode}
          />
          {mode === 'ci' && <Slider label={tr("Separación inicial $\\delta_0$", "Initial separation $\\delta_0$")} value={logD} min={-15} max={-2} step={0.5} onChange={setLogD} format={(v) => sci(10 ** v, 1)} />}
          <Player stepper={stepper} label={() => `t = ${num(tNow, 1)}`} />
        </>
      }
      readouts={
        <>
          <Readout label={tr("Distancia en este instante", "Distance at this instant")} value={sci(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 2)} emphasis />
          <Readout label={tr("Instante en que la distancia llega a 1", "Time when distance reaches 1")} value={sim.tHit === null ? `${tr('después de', 'after')} t = ${TMAX}` : num(sim.tHit, 1)} />
          {mode === 'ci' && <Readout label={tr("Predicción $\\ln(1/\\delta_0)/\\lambda_1$", "Prediction $\\ln(1/\\delta_0)/\\lambda_1$")} value={num(predicted, 1)} />}
          <Readout label={tr("Media de $z$ en $[5, 50]$: una / otra", "Mean $z$ on $[5, 50]$: first / second")} value={`${num(sim.zA, 2)} / ${num(sim.zB, 2)}`} />
          <Callout tone="info">
            <RichText
              text={
                locale === 'en' ? (mode === 'ci' ? 'Both are correct simulations of nearly identical initial conditions. Ending on opposite sides of the attractor is not an integrator failure: the system amplifies any difference as $e^{\\lambda_1 t}$.' : 'Same initial condition, different step: integrator error (already around $10^{-7}$ at $t = 1$) plays the role of $\\delta_0$. Neither follows the exact trajectory past $t \\approx 25$, but both give nearly the same attractor statistics: compare mean $z$.') : mode === 'ci'
                  ? 'Las dos son simulaciones correctas de condiciones iniciales casi idénticas. Que acaben en lados opuestos del atractor no es un fallo del integrador: es el sistema, que amplifica cualquier diferencia como $e^{\\lambda_1 t}$.'
                  : 'Misma condición inicial, distinto paso: el error del integrador (las dos ya difieren unos $10^{-7}$ en $t = 1$) hace el papel de $\\delta_0$. Ninguna de las dos sigue a la trayectoria exacta más allá de $t \\approx 25$, pero las dos dan casi las mismas estadísticas del atractor: compara la media de $z$.'
              }
            />
          </Callout>
        </>
      }
    >
      <Plot x={[-22, 22]} y={[0, 52]} height={narrow ? 230 : 280} grid={false} axes={false} ticks={false} ariaLabel={tr("Dos trayectorias de Lorenz proyectadas en el plano x-z", "Two Lorenz trajectories projected onto the x-z plane")}>
        <Curve points={xz(sim.A)} color="var(--viz-1)" width={1} opacity={0.75} />
        <Curve points={xz(sim.B)} color="var(--viz-2)" width={1} opacity={0.75} />
        <PointMark at={[a[0], a[2]]} color="var(--viz-1)" r={5} />
        <PointMark at={[b[0], b[2]]} color="var(--viz-2)" r={5} />
      </Plot>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: mode === 'ci' ? tr("desde (1, 1, 1)", "from (1, 1, 1)") : 'h = 0.002', color: 'var(--viz-1)' },
            { label: mode === 'ci' ? tr("desde (1 + δ₀, 1, 1)", "from (1 + δ₀, 1, 1)") : 'h = 0.001', color: 'var(--viz-2)' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <LineChart height={narrow ? 210 : 230} series={series} marker={tNow} x={{ label: 't', domain: [0, TMAX] }} y={{ label: tr("distancia", "distance"), log: true, domain: [1e-16, 1e3] }} />
      </div>
    </Widget>
  );
}
