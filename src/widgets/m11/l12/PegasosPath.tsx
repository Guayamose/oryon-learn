import { useMemo, useState } from 'react';
import { Widget, Plot, InfiniteLine, Slider, Toggle, Button, Readout, Callout, RichText, Legend, LineChart, Player, useStepper, useNarrow, num } from '@/widgets/kit';
import { SOFT_X, SOFT_Y, pegasosRun, dualCoordinateSvm, levelLine, type Pt, type V3 } from './lib';
import { DataPoint } from './ui';

/*
  Interactivo 5 de m11-l12: Pegasos, subgradiente estocástico en el primal.
  Pregunta: ¿cómo se acerca Pegasos al óptimo y qué controla su velocidad?
  Datos: los 40 puntos de SOFT_X con el sesgo como tercera característica constante (la primera opción de la
  sección 6 del artículo), objetivo f(v) = λ/2 ‖v‖² + (1/n) Σ max(0, 1 − y_i vᵀz_i). El óptimo exacto f* se calcula por
  descenso por coordenadas en el dual (LIBLINEAR). Se ejecutan 20 000 pasos con un ejemplo cada uno y se muestran en
  instantes espaciados logarítmicamente: la frontera del último iterado y la de la media de los iterados frente a la
  óptima, y el exceso relativo (f − f*)/f* en escala log-log. La recta discontinua tiene pendiente −1 (ritmo 1/t) y
  pasa por el valor de la media en t = 100: es solo una guía de pendiente.
*/

const T = 20000;
const CKPTS: number[] = (() => {
  const s = new Set<number>();
  for (let k = 0; k <= 64; k++) s.add(Math.round(10 ** (k / 16 + 0.3)));
  s.add(T);
  return [...s].filter((t) => t <= T).sort((a, b) => a - b);
})();
const XR: [number, number] = [-3.0, 3.0];
const YR: [number, number] = [-2.6, 3.0];

/** Entero con separador de miles fino (no se confunde con el punto decimal). */
const fmtInt = (t: number) => String(t).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const line = (v: V3) => levelLine([v[0], v[1]] as Pt, v[2], 0);

export default function PegasosPath({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [logLam, setLogLam] = useState(Math.log10(1 / 40));
  const [project, setProject] = useState(false);
  const [seed, setSeed] = useState(1);
  const lam = 10 ** logLam;
  const opt = useMemo(() => dualCoordinateSvm(SOFT_X, SOFT_Y, lam), [lam]);
  const snaps = useMemo(() => pegasosRun(SOFT_X, SOFT_Y, lam, T, CKPTS, { seed, project }), [lam, seed, project]);
  const stepper = useStepper(snaps.length, { interval: 140, startAtEnd: true });
  const k = Math.min(stepper.step, snaps.length - 1);
  const s = snaps[k];
  const rel = (f: number) => Math.max(1e-6, (f - opt.f) / opt.f);
  const lastSeries: [number, number][] = snaps.map((q) => [q.t, rel(q.fLast)]);
  const avgSeries: [number, number][] = snaps.map((q) => [q.t, rel(q.fAvg)]);
  const at100 = snaps.find((q) => q.t >= 100) ?? snaps[0];
  const guide: [number, number][] = [
    [at100.t, rel(at100.fAvg)],
    [T, (rel(at100.fAvg) * at100.t) / T],
  ];
  const C = 1 / (SOFT_X.length * lam);
  const nv = Math.hypot(...s.last);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setLogLam(Math.log10(1 / 40));
        setProject(false);
        setSeed(1);
        stepper.setPlaying(false);
        stepper.setStep(snaps.length - 1);
      }}
      hint={en ? "Play: time advances logarithmically to 20,000 steps. Then change λ or the seed." : "Reproduce: el tiempo avanza en escala logarítmica hasta 20 000 pasos. Después cambia λ o la semilla."}
      controls={
        <>
          <Player stepper={stepper} label={(q) => `t = ${fmtInt(snaps[Math.min(q, snaps.length - 1)].t)}`} />
          <Slider label="$\log_{10}\lambda$" value={logLam} min={-3} max={0} step={0.05} onChange={setLogLam} format={(v) => num(v, 2)} />
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <Toggle label={en ? "Project onto the ball of radius $1/\\sqrt{\\lambda}$" : "Proyectar sobre la bola de radio $1/\\sqrt{\\lambda}$"} checked={project} onChange={setProject} />
            <Button onClick={() => setSeed(seed + 1)}>{en ? 'Another seed' : 'Otra semilla'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Step $t$ and $\\eta_t = 1/(\\lambda t)$" : "Paso $t$ y $\\eta_t = 1/(\\lambda t)$"} value={`${fmtInt(s.t)},  ${num(1 / (lam * s.t), 4)}`} />
          <Readout label={en ? "$(F - F^\\star)/F^\\star$: last and average" : "$(F - F^\\star)/F^\\star$: último y media"} value={`${num(rel(s.fLast), 4)} ${en ? 'and' : 'y'} ${num(rel(s.fAvg), 4)}`} emphasis />
          <Readout label={en ? "$\\lambda$, $C$ and $F^\\star$" : "$\\lambda$, $C$ y $F^\\star$"} value={`${num(lam, 4)},  ${num(C, 2)},  ${num(opt.f, 5)}`} />
          <Readout label={en ? "$\\norm{\\vb{v}_t}$ and radius $1/\\sqrt{\\lambda}$" : "$\\norm{\\vb{v}_t}$ y radio $1/\\sqrt{\\lambda}$"} value={`${num(nv, 3)} ${en ? 'and' : 'y'} ${num(1 / Math.sqrt(lam), 3)}`} />
          <Callout tone="info">
            <RichText
              text={en ? `With $\\lambda = ${num(lam, 4)}$ (equivalent to $C = ${num(C, 2)}$ with $n = 40$), the initial step $\\eta_1 = ${num(1 / lam, 1)}$ is enormous and decreases as $1/t$. Smaller $\\lambda$ takes longer: theory gives $\\tilde O(1/(\\lambda\\varepsilon))$ steps.` : `Con $\\lambda = ${num(lam, 4)}$ (equivale a $C = ${num(C, 2)}$ con $n = 40$) el paso inicial es enorme, $\\eta_1 = ${num(1 / lam, 1)}$, y decrece como $1/t$. Cuanto menor es $\\lambda$, más tarda: la teoría da $\\tilde O(1/(\\lambda\\varepsilon))$ pasos.`}
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <Plot x={XR} y={YR} height={narrow ? 300 : 360} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Pegasos and exact optimum boundaries" : "Fronteras de Pegasos y óptimo exacto"}>
            <InfiniteLine {...line(opt.v)} color="var(--ink-2)" width={2} dashed />
            <InfiniteLine {...line(s.avg)} color="var(--viz-3)" width={2.25} />
            <InfiniteLine {...line(s.last)} color="var(--viz-7)" width={2.25} />
            {SOFT_X.map((p, t) => (
              <DataPoint key={t} at={p} yy={SOFT_Y[t]} r={4} />
            ))}
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <LineChart
            height={narrow ? 220 : 300}
            marker={s.t}
            endDots={false}
            series={[
              { name: (en ? "last iterate" : 'último iterado'), color: 'var(--viz-7)', points: lastSeries },
              { name: (en ? "average iterate" : 'media de los iterados'), color: 'var(--viz-3)', points: avgSeries },
              { name: (en ? "slope −1" : 'pendiente −1'), color: 'var(--ink-3)', dashed: true, points: guide },
            ]}
            x={{ label: (en ? "step t" : 'paso t'), log: true, domain: [CKPTS[0], T] }}
            y={{ label: '(F − F*)/F*', log: true, domain: [1e-4, 1e3] }}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: (en ? "exact optimum" : 'óptimo exacto'), color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'last iterate $\\vb{v}_t$' : 'último iterado $\\vb{v}_t$', color: 'var(--viz-7)', kind: 'line' },
            { label: en ? 'average $\\bar{\\vb{v}}_t$' : 'media $\\bar{\\vb{v}}_t$', color: 'var(--viz-3)', kind: 'line' },
            { label: (en ? "class $+1$" : 'clase $+1$'), color: 'var(--viz-2)', kind: 'dot' },
            { label: (en ? "class $-1$" : 'clase $-1$'), color: 'var(--viz-1)', kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}
