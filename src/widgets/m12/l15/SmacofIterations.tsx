import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, Player, useStepper, rng, num, useNarrow, useWidth, r2 } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { WORLD, greatCircle, doubleCenter, descEig, mdsCoords, centerRows, guttman, majorizer, rawStress, procrustes2, fitBox, type Pt } from './lib';

/*
  Interactivo 3 de m12-l15: SMACOF, mayorización del stress.
  Datos: las 14 distancias de círculo máximo entre las ciudades del mundo (lib.ts), en unidades de 1000 km. No son euclídeas
  (la esfera no se aplana sin deformar), así que el stress mínimo en 2D es positivo.
  Cuatro arranques: el MDS clásico y tres configuraciones normales N(0, s^2) con semillas 1, 2 y 3, con s la escala del MDS clásico. 150 iteraciones de la
  transformada de Guttman Z+ = (1/n) B(Z) Z con pesos unitarios, y se sigue iterando sin dibujar hasta 3000 para saber
  si un arranque que va por detrás está en una meseta o en otro punto estacionario. El mayorante es tau(Z, Y) = sum delta^2 + n ||Z||^2 - 2 tr(Z' B(Y) Y).
*/

type Init = 'classic' | 's1' | 's2' | 's3';
const T = 150;
const n = WORLD.length;
const D = greatCircle(WORLD).map((v) => v / 1000);
const SUM2 = (() => {
  let s = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) s += D[i * n + j] ** 2;
  return s;
})();
const SEED: Record<Exclude<Init, 'classic'>, number> = { s1: 1, s2: 2, s3: 3 };

interface Trace {
  Z: number[][][];
  sigma: number[];
  /** stress tras TLONG iteraciones (sin guardar las configuraciones intermedias) */
  long: number;
}
const TLONG = 3000;
const CACHE: Partial<Record<Init, Trace>> = {};
function trace(init: Init): Trace {
  const hit = CACHE[init];
  if (hit) return hit;
  let Z: number[][];
  const e = descEig(doubleCenter(D.map((v) => v * v), n), n);
  const C = centerRows(mdsCoords(e.values, e.vecs, 2));
  if (init === 'classic') Z = C;
  else {
    // normal aleatoria con la escala del MDS clásico (raíz del cuadrado medio de sus coordenadas), para que el mapa inicial sea legible
    const sc = Math.sqrt(C.reduce((s, r) => s + r[0] * r[0] + r[1] * r[1], 0) / (2 * n));
    const g = rng(SEED[init]);
    Z = Array.from({ length: n }, () => [sc * g.normal(), sc * g.normal()]);
  }
  Z = centerRows(Z);
  const Zs = [Z];
  const sigma = [rawStress(D, Z)];
  for (let t = 0; t < T; t++) {
    Z = guttman(D, Z);
    Zs.push(Z);
    sigma.push(rawStress(D, Z));
  }
  let Zl = Z;
  for (let t = T; t < TLONG; t++) Zl = guttman(D, Zl);
  return (CACHE[init] = { Z: Zs, sigma, long: rawStress(D, Zl) });
}

const INIT_NAME: Record<Init, string> = { classic: 'MDS clásico', s1: 'aleatoria (semilla 1)', s2: 'aleatoria (semilla 2)', s3: 'aleatoria (semilla 3)' };

export default function SmacofIterations({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [init, setInit] = useState<Init>('s2');
  const st = useStepper(T + 1, { interval: 110 });
  const narrow = useNarrow();
  const [mRef, mW] = useWidth<HTMLDivElement>(420, 240);
  const t = st.step;

  const tr = trace(init);
  const allMin = useMemo(() => Math.min(...(['classic', 's1', 's2', 's3'] as Init[]).map((k) => trace(k).sigma[T])), []);
  const classic0 = trace('classic').sigma[0];
  const bestLong = useMemo(() => Math.min(...(['classic', 's1', 's2', 's3'] as Init[]).map((k) => trace(k).long)), []);
  const plateau = tr.long <= bestLong * 1.001;

  const view = useMemo(() => {
    const fin = tr.Z[T].map((p) => [p[0], p[1]] as Pt);
    return tr.Z.map((Z) => procrustes2(Z.map((p) => [p[0], p[1]] as Pt), fin));
  }, [tr]);
  const H = r2(Math.min(narrow ? 290 : 340, Math.max(220, mW * 0.78)));
  const fb = useMemo(() => fitBox(view.flatMap((v, i) => (i % 15 === 0 || i === T ? v : [])), mW, H, 28), [view, mW, H]);

  // mayorante en el paso actual: de Z_t hacia Z_{t+1}
  const Zt = tr.Z[t];
  const Zn = t < T ? tr.Z[t + 1] : guttman(D, Zt);
  const line = useMemo(() => {
    const pts: { a: number; s: number; tau: number }[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = -0.5 + (2 * i) / 40;
      const Z = Zt.map((r, k) => r.map((v, c) => v + a * (Zn[k][c] - v)));
      pts.push({ a, s: rawStress(D, Z), tau: majorizer(D, Z, Zt) });
    }
    return pts;
  }, [Zt, Zn]);
  const sNext = rawStress(D, Zn);
  const tauNext = majorizer(D, Zn, Zt);
  const sCur = tr.sigma[t];

  const cLog = useChart([0, T], [Math.log10(Math.max(200, allMin * 0.8)), Math.log10(Math.max(...tr.sigma) * 1.2)], 190, { l: 46, r: 10, t: 8, b: 24 });
  const lo = Math.min(...line.map((p) => Math.min(p.s, p.tau)));
  const hi = Math.max(...line.map((p) => Math.max(p.s, p.tau)));
  const cMaj = useChart([-0.5, 1.5], [lo - 0.06 * (hi - lo), hi + 0.06 * (hi - lo)], 190, { l: 52, r: 10, t: 8, b: 24 });

  const stuck = t === T && tr.sigma[T] > allMin * 1.02;
  const msg = stuck
    ? `Tras ${T} iteraciones el stress, ${num(sCur, 1)}, sigue por encima del mejor de los cuatro arranques (${num(allMin, 1)}). ${
        plateau
          ? `No es un mínimo distinto sino una meseta: si se sigue iterando, este arranque llega a ${num(tr.long, 1)} tras ${TLONG} iteraciones, como los demás.`
          : `Tras ${TLONG} iteraciones sigue en ${num(tr.long, 1)}: es otro punto estacionario.`
      } SMACOF solo garantiza que el stress no sube, no que llegue pronto ni al mínimo global: por eso se prueban varios arranques y se parte del MDS clásico.`
    : t === 0
      ? `Punto de partida: stress ${num(sCur, 1)}. Pulsa ▶ y observa cómo el mayorante (curva magenta de la derecha) toca a $\\sigma$ en $\\alpha = 0$ y se minimiza en $\\alpha = 1$.`
      : `El stress baja de ${num(tr.sigma[t - 1], 2)} a ${num(sCur, 2)}. El nuevo punto minimiza el mayorante, que está siempre por encima de $\\sigma$.`;

  const msgEn = stuck
    ? 'After ' + T + ' iterations, stress ' + num(sCur, 1) + ' remains above the best of four starts (' + num(allMin, 1) + '). ' + (plateau ? 'This is a plateau, not another minimum: after ' + TLONG + ' iterations it reaches ' + num(tr.long, 1) + ', like the others. ' : 'After ' + TLONG + ' iterations it remains at ' + num(tr.long, 1) + ': another stationary point. ') + 'SMACOF guarantees non-increasing stress, not rapid convergence or the global minimum; hence multiple starts and classical MDS.'
    : t === 0 ? 'Starting stress: ' + num(sCur, 1) + '. Press play and see the majorizer touch stress at α = 0 and reach its minimum at α = 1.' : 'Stress decreases from ' + num(tr.sigma[t - 1], 2) + ' to ' + num(sCur, 2) + '. The new point minimizes the majorizer, which always lies above stress.';

  const labelFor = (i: number) => WORLD[i].short;

  return (
    <Widget
      onReset={() => {
        st.reset();
        setInit('s2');
      }}
      hint={en ? "Play the iterations and change the start. On the right: stress per iteration and, at the current step, stress and its majorizer along the line from $\\mat{Z}_t$ to $\\mat{Z}_{t+1}$." : "Reproduce las iteraciones y cambia el arranque. A la derecha: el stress por iteración y, en el paso actual, el stress y su mayorante a lo largo de la recta de $\\mat{Z}_t$ a $\\mat{Z}_{t+1}$."}
      controls={
        <>
          <Segmented
            label={en ? "Initial configuration" : "Configuración inicial"}
            value={init}
            onChange={(v: Init) => {
              setInit(v);
              st.reset();
            }}
            options={[
              { value: 'classic', label: en ? 'Classical MDS' : 'MDS clásico' },
              { value: 's1', label: (en ? 'Random 1' : 'Azar 1') },
              { value: 's2', label: (en ? 'Random 2' : 'Azar 2') },
              { value: 's3', label: (en ? 'Random 3' : 'Azar 3') },
            ]}
          />
          <Player stepper={st} label={(s) => `${en ? "Iteration" : "Iteración"} ${s} ${en ? "of" : "de"} ${T}`} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Raw stress $\\sigma(\\mat{Z}_t)$ (10⁶ km²)" : "Stress bruto $\\sigma(\\mat{Z}_t)$ (10⁶ km²)"} value={num(sCur, 2)} emphasis />
          <Readout label={en ? "Normalized stress $\\sqrt{\\sigma/\\sum\\delta^2}$" : "Stress normalizado $\\sqrt{\\sigma/\\sum\\delta^2}$"} value={num(Math.sqrt(sCur / SUM2), 4)} />
          <Readout label={en ? "Majorizer at next step, $\\tau(\\mat{Z}_{t+1}, \\mat{Z}_t)$" : "Mayorante en el paso siguiente, $\\tau(\\mat{Z}_{t+1}, \\mat{Z}_t)$"} value={num(tauNext, 2)} />
          <Readout label={en ? "Stress at next step, $\\sigma(\\mat{Z}_{t+1})$" : "Stress en el paso siguiente, $\\sigma(\\mat{Z}_{t+1})$"} value={num(sNext, 2)} />
          <Readout label={`${en ? "After" : "Tras"} ${TLONG} ${en ? "iterations: this start · best" : "iteraciones: este arranque · el mejor"}`} value={`${num(tr.long, 2)} · ${num(bestLong, 2)}`} />
          <Callout tone={stuck ? 'warn' : 'info'}>
            <RichText text={en ? msgEn : msg} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.05fr) minmax(0, 0.95fr)', gap: '0.8rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panel}>{`${en ? "Configuration at iteration" : "Configuración en la iteración"} ${t} (${en ? "start" : "arranque"}: ${en ? (init === "classic" ? "classical MDS" : "random " + init.slice(1)) : INIT_NAME[init]}); ${en ? "trail of each city" : "rastro de cada ciudad"}`}</div>
          <div ref={mRef} style={{ minWidth: 0 }}>
            <svg viewBox={`0 0 ${mW} ${H}`} width={mW} height={H} role="img" aria-label={en ? "SMACOF configuration" : "Configuración de SMACOF"} style={{ display: 'block', maxWidth: '100%' }}>
              {WORLD.map((_, i) => (
                <path key={`p${i}`} d={pathOf(view.slice(0, t + 1).map((v) => [v[i][0], v[i][1]] as [number, number]), fb.sx, fb.sy)} fill="none" stroke="var(--viz-1)" strokeOpacity={0.3} strokeWidth={1.2} />
              ))}
              {view[t].map((p, i) => (
                <g key={i}>
                  <circle cx={fb.sx(p[0])} cy={fb.sy(p[1])} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.3} />
                  <text x={r2(fb.sx(p[0]) + 6)} y={r2(fb.sy(p[1]) - 6)} style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fill: 'var(--viz-text)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 }}>
                    {labelFor(i)}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panel}>
            <RichText text={en ? "Stress per iteration (log scale)" : "Stress por iteración (escala logarítmica)"} />
          </div>
          <ChartFrame c={cLog} xTicks={[0, 50, 100, 150]} yTicks={[300, 1000, 3000, 10000].filter((v) => Math.log10(v) > cLog.yd[0] && Math.log10(v) < cLog.yd[1]).map(Math.log10)} fmtY={(v) => String(Math.round(10 ** v))} ariaLabel={en ? "Stress versus iteration" : "Stress frente a la iteración"}>
            <line x1={cLog.sx(0)} x2={cLog.sx(T)} y1={cLog.sy(Math.log10(allMin))} y2={cLog.sy(Math.log10(allMin))} stroke="var(--ink-2)" strokeWidth={1.4} strokeDasharray="5 3" />
            <line x1={cLog.sx(0)} x2={cLog.sx(T)} y1={cLog.sy(Math.log10(classic0))} y2={cLog.sy(Math.log10(classic0))} stroke="var(--viz-3)" strokeWidth={1.4} strokeDasharray="2 3" />
            <path d={pathOf(tr.sigma.map((s, i) => [i, Math.log10(s)] as [number, number]), cLog.sx, cLog.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={1.2} strokeOpacity={0.35} />
            <path d={pathOf(tr.sigma.slice(0, t + 1).map((s, i) => [i, Math.log10(s)] as [number, number]), cLog.sx, cLog.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            <circle cx={cLog.sx(t)} cy={cLog.sy(Math.log10(sCur))} r={5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: (en ? 'SMACOF stress' : 'stress de SMACOF'), color: 'var(--viz-1)', kind: 'line' },
              { label: (en ? 'best of 4 starts' : 'mejor de los 4 arranques'), color: 'var(--ink-2)', kind: 'dash' },
              { label: (en ? 'classical MDS (iteration 0)' : 'MDS clásico (iteración 0)'), color: 'var(--viz-3)', kind: 'dash' },
            ]}
          />
          <div style={{ ...panel, marginTop: '0.6rem' }}>
            <RichText text={en ? "Majorizer at the current step: $\\alpha = 0$ is $\\mat{Z}_t$ and $\\alpha = 1$ is $\\mat{Z}_{t+1}$" : "Mayorante en el paso actual: $\\alpha = 0$ es $\\mat{Z}_t$ y $\\alpha = 1$, $\\mat{Z}_{t+1}$"} />
          </div>
          <ChartFrame c={cMaj} xTicks={[-0.5, 0, 0.5, 1, 1.5]} xLabel="α" ariaLabel={en ? "Stress and majorizer along the line from Z_t to Z_t+1" : "Stress y mayorante a lo largo de la recta de Z_t a Z_t+1"}>
            <path d={pathOf(line.map((p) => [p.a, p.s] as [number, number]), cMaj.sx, cMaj.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.4} />
            <path d={pathOf(line.map((p) => [p.a, p.tau] as [number, number]), cMaj.sx, cMaj.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.4} />
            <circle cx={cMaj.sx(0)} cy={cMaj.sy(sCur)} r={4.5} fill="var(--viz-surface)" stroke="var(--ink)" strokeWidth={1.8} />
            <circle cx={cMaj.sx(1)} cy={cMaj.sy(tauNext)} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <Legend
            items={[
              { label: 'stress σ', color: 'var(--viz-1)', kind: 'line' },
              { label: (en ? 'majorizer τ(·, Zₜ)' : 'mayorante τ(·, Zₜ)'), color: 'var(--viz-5)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

const panel = { fontFamily: 'var(--font-sans)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-2)', margin: '0.1rem 0 0.25rem 0.25rem', lineHeight: 1.35 } as const;
