import { useMemo } from 'react';
import { useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, ControlGroup, Legend, Player, useStepper, useWidth, useNarrow, VIZ, ROLE } from '@/widgets/kit';
import { revolveSchedule, revolveTable, equispaced, binom, type Act } from './lib';

/*
  Interactivo 5 de m09-l16: el esquema de checkpointing.
  Pregunta: con s puntos de control, ¿cómo se invierte una cadena de n pasos y cuánto se recomputa?
  Eje horizontal: el tiempo, en pasos ejecutados. Eje vertical: el índice del estado. Un avance sin grabar es un trazo
  que sube un nivel; invertir un paso (grabarlo y retropropagarlo) es un trazo grueso que baja. Las barras horizontales
  son los puntos de control vivos: dónde y durante cuánto tiempo ocupan memoria. A la derecha, cuántas veces se avanzó
  cada paso: el máximo es la repetición r del teorema de Griewank. El esquema sale de la programación dinámica de la
  lección (el mismo coste mínimo que Revolve), calculado en vivo.
*/

const C_ADV = ROLE.u;
const C_REV = ROLE.w;
const C_CP = ROLE.e1;

interface Seg {
  t: number;
  kind: 'adv' | 'rev';
  y0: number;
  y1: number;
}

export default function CheckpointSchedule() {
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);
  const [n, setN] = useState(20);
  const [s, setS] = useState(3);

  const acts = useMemo(() => revolveSchedule(n, s), [n, s]);
  const Tmin = useMemo(() => revolveTable(n, s).T[n][s], [n, s]);
  const stepper = useStepper(acts.length, { interval: Math.max(15, Math.round(6000 / acts.length)), startAtEnd: true });
  const shown = Math.min(stepper.step + 1, acts.length);

  // simulación de las acciones mostradas
  const sim = useMemo(() => {
    const segs: Seg[] = [];
    const life: { at: number; t0: number; t1: number | null }[] = [];
    const advCount = new Array(n + 1).fill(0);
    let t = 0, live = 0, peak = 0, adv = 0, rev = 0, pos = 0;
    for (let a = 0; a < shown; a++) {
      const act: Act = acts[a];
      if (act.kind === 'adv') {
        segs.push({ t, kind: 'adv', y0: act.from, y1: act.to });
        advCount[act.to] += 1;
        t += 1;
        adv += 1;
        pos = act.to;
      } else if (act.kind === 'rev') {
        segs.push({ t, kind: 'rev', y0: act.step, y1: act.step - 1 });
        t += 1;
        rev += 1;
        pos = act.step - 1;
      } else if (act.kind === 'store') {
        life.push({ at: act.at, t0: t, t1: null });
        live += 1;
        peak = Math.max(peak, live);
      } else {
        const L = [...life].reverse().find((x) => x.at === act.at && x.t1 === null);
        if (L) L.t1 = t;
        live -= 1;
      }
    }
    return { segs, life, advCount, t, live, peak, adv, rev, pos };
  }, [acts, shown, n]);

  const totalT = useMemo(() => acts.filter((a) => a.kind === 'adv' || a.kind === 'rev').length, [acts]);
  // repetición r: el menor r con C(s + r, s) >= n
  let r = 0;
  while (binom(s + r, s) < n) r++;
  const eq = equispaced(n, s);
  const maxRep = Math.max(...sim.advCount);

  const barW = narrow ? 34 : 48;
  const W = Math.max(280, width);
  const H = narrow ? 230 : 280;
  const padL = 26, padB = 18, padT = 18;
  const plotW = W - padL - barW - 10;
  const plotH = H - padB - padT;
  const X = (t: number) => Math.round((padL + (t / Math.max(1, totalT)) * plotW) * 100) / 100;
  const Y = (i: number) => Math.round((padT + plotH - (i / n) * plotH) * 100) / 100;
  const finalCounts = useMemo(() => {
    const c = new Array(n + 1).fill(0);
    for (const a of acts) if (a.kind === 'adv') c[a.to] += 1;
    return c;
  }, [acts, n]);
  const repMax = Math.max(1, ...finalCounts);

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setN(20);
        setS(3);
      }}
      hint="Cambia $n$ y $s$ y reproduce el esquema. Fíjate en la forma de escalera: cada punto de control se reutiliza en cuanto queda libre."
      controls={
        <>
          <ControlGroup title="Problema">
            <Slider label="pasos $n$" value={n} min={2} max={40} step={1} onChange={setN} format={(x) => String(x)} />
            <Slider label="puntos de control $s$" value={s} min={1} max={8} step={1} onChange={setS} format={(x) => String(x)} />
          </ControlGroup>
          <Player stepper={stepper} label={(k) => `acción ${k + 1} de ${acts.length}`} />
        </>
      }
      readouts={
        <>
          <Readout label="Puntos de control vivos ahora / pico" value={`${sim.live} / ${sim.peak}`} color={C_CP} />
          <Readout label="Avances hechos" value={`${sim.adv} de ${Tmin}`} color={C_ADV} />
          <Readout label="Pasos invertidos" value={`${sim.rev} de ${n}`} color={C_REV} />
          <Readout label="Máximo de avances de un paso" value={`${maxRep}  (r = ${r})`} emphasis />
          <Readout label="Guardarlo todo" value={`${n} estados, ${n - 1} avances`} />
          <Readout label={`Equiespaciado, ${eq.segments} tramos`} value={`${eq.memory} estados, ${eq.advances} avances`} />
          <Readout label="Binomial" value={`${s} estados, ${Tmin} avances`} emphasis />
          <Callout tone="info">
            <RichText text={`Con $s = ${s}$ y repetición $r = ${r}$ se pueden invertir hasta $\\binom{s + r}{s} = ${binom(s + r, s)}$ pasos. Coste mínimo: $r\\,n - \\binom{s + r}{s + 1} = ${r * n - binom(s + r, s + 1)}$ avances.`} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label="Esquema de checkpointing: avances, inversiones y puntos de control a lo largo del tiempo" style={{ display: 'block', maxWidth: '100%' }}>
          {/* rejilla de índices */}
          {Array.from({ length: n + 1 }, (_, i) => i)
            .filter((i) => i % Math.max(1, Math.ceil(n / 10)) === 0 || i === n)
            .map((i) => (
              <g key={`g${i}`}>
                <line x1={padL} x2={padL + plotW} y1={Y(i)} y2={Y(i)} stroke="var(--viz-grid)" strokeWidth={1} />
                <text x={padL - 5} y={Y(i) + 3.5} textAnchor="end" style={{ font: '500 9px var(--font-sans)', fill: 'var(--viz-text)' }}>
                  {i}
                </text>
              </g>
            ))}
          <text x={padL + plotW / 2} y={H - 3} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            tiempo (pasos ejecutados) →
          </text>
          {/* vidas de los puntos de control */}
          {sim.life.map((L, i) => (
            <line key={`l${i}`} x1={X(L.t0)} x2={X(L.t1 ?? sim.t)} y1={Y(L.at)} y2={Y(L.at)} stroke={C_CP} strokeWidth={5} strokeOpacity={0.55} strokeLinecap="round" />
          ))}
          {/* avances e inversiones */}
          {sim.segs.map((g, i) => (
            <line key={`s${i}`} x1={X(g.t)} y1={Y(g.y0)} x2={X(g.t + 1)} y2={Y(g.y1)} stroke={g.kind === 'adv' ? C_ADV : C_REV} strokeWidth={g.kind === 'adv' ? 1.4 : 2.6} />
          ))}
          <circle cx={X(sim.t)} cy={Y(sim.pos)} r={4} fill="var(--ink)" />
          {/* avances por paso */}
          {finalCounts.map((c, i) =>
            i === 0 ? null : (
              <rect key={`c${i}`} x={padL + plotW + 10} y={Y(i) - (plotH / n) * 0.4} width={((barW - 4) * sim.advCount[i]) / repMax} height={Math.max(1.5, (plotH / n) * 0.8)} fill={sim.advCount[i] === maxRep && maxRep > 0 ? C_REV : 'var(--ink-3)'} opacity={0.75} />
            ),
          )}
          <text x={padL + plotW + 10} y={11} style={{ font: '500 9px var(--font-sans)', fill: 'var(--ink-3)' }}>
            avances
          </text>
        </svg>
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Legend
          items={[
            { label: 'avance sin grabar', color: C_ADV, kind: 'line' },
            { label: 'invertir un paso (grabar y retropropagar)', color: C_REV, kind: 'line' },
            { label: 'punto de control vivo', color: C_CP, kind: 'area' },
            { label: 'avances de cada paso, a la derecha (en magenta, los que llegan a r)', color: VIZ(5), kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
