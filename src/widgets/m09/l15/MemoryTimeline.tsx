import { useEffect, useMemo, useState } from 'react';
import { Widget, Player, useStepper, Slider, Button, Readout, Callout, RichText, Legend, LineChart, ControlGroup, useWidth, useNarrow, r2, num, pct } from '@/widgets/kit';
import { memoryTimeline, type Phase } from './lib';

/*
  Interactivo 4 de m09-l15: memoria a lo largo de una iteración.
  Pregunta: ¿por qué el modo reverse necesita tanta memoria y qué se gana recomputando?
  Modelo explícito (lib.ts, memoryTimeline): L capas, coste 1 hacia delante y 2 hacia atrás por capa, una unidad de
  memoria por activación. Con k = 1 se guardan todas las activaciones: la memoria sube hasta L + 1 y baja en la
  pasada hacia atrás. Guardando solo cada k capas, cada tramo se recomputa desde su checkpoint justo antes de
  retropropagar por él: el pico baja a unos L/k + k y el coste sube en las capas recomputadas.
*/

const COL: Record<Phase, string> = { forward: 'var(--viz-1)', recompute: 'var(--viz-2)', backward: 'var(--viz-7)' };
const NAME: Record<Phase, string> = { forward: 'hacia delante', recompute: 'recomputación', backward: 'hacia atrás' };

export default function MemoryTimeline() {
  const narrow = useNarrow();
  const [L, setL] = useState(16);
  const [k, setK] = useState(4);
  const kk = Math.min(k, L);
  const tl = useMemo(() => memoryTimeline(L, kk), [L, kk]);
  const base = useMemo(() => memoryTimeline(L, 1), [L]);
  const st = useStepper(tl.events.length + 1, { interval: 120 });
  useEffect(() => {
    st.setStep(tl.events.length);
  }, [tl.events.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = Math.min(st.step, tl.events.length);
  const tNow = shown > 0 ? tl.events[shown - 1].t1 : 0;
  const curPhase = shown > 0 ? tl.events[shown - 1].phase : null;

  const sweep = useMemo(() => {
    const pk: [number, number][] = [];
    const cs: [number, number][] = [];
    for (let j = 1; j <= L; j++) {
      const r = memoryTimeline(L, j);
      pk.push([j, r.peak / base.peak]);
      cs.push([j, r.cost / base.cost]);
    }
    return { pk, cs };
  }, [L, base]);
  const pMin = Math.min(...sweep.pk.map((p) => p[1]));
  const ties = sweep.pk.filter((p) => Math.abs(p[1] - pMin) < 1e-12).map((p) => p[0]);
  // entre los k con el pico mínimo, el que menos recomputa (el mayor coste es con k grande)
  const kOpt = ties.reduce((b, j) => (sweep.cs[j - 1][1] < sweep.cs[b - 1][1] ? j : b), ties[0]);
  const kRange = ties.length > 1 ? `entre $k = ${ties[0]}$ y $k = ${ties[ties.length - 1]}$` : `en $k = ${ties[0]}$`;

  const reset = () => {
    setL(16);
    setK(4);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Reproduce la iteración y mira la memoria: sube al guardar activaciones y baja al retropropagar. Sube k para guardar menos y recomputar más."
      controls={
        <>
          <ControlGroup title="Red y checkpoints">
            <Slider label="capas $L$" value={L} min={4} max={64} step={1} onChange={(v) => setL(v)} format={(v) => String(v)} />
            <Slider label="guardar cada $k$ capas" value={kk} min={1} max={L} step={1} onChange={(v) => setK(v)} format={(v) => String(v)} />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button onClick={() => setK(1)}>Guardar todo (k = 1)</Button>
              <Button onClick={() => setK(kOpt)}>{`Mejor k para L = ${L}`}</Button>
            </div>
          </ControlGroup>
          <Player stepper={st} label={(s) => (s === 0 ? 'inicio' : `t = ${num(tl.events[Math.min(s, tl.events.length) - 1].t1, 0)} de ${tl.cost}`)} />
        </>
      }
      readouts={
        <>
          <Readout label="Pico de memoria (activaciones)" value={`${tl.peak}  (guardando todo: ${base.peak})`} emphasis />
          <Readout label="Capas recomputadas" value={`${tl.recompute} de ${L}`} />
          <Readout label="Coste de la iteración" value={`${tl.cost} = ${L} + ${tl.recompute} + ${2 * L}  (+${pct(tl.cost / base.cost - 1, 0)})`} />
          <Readout label="Fase" value={curPhase ? NAME[curPhase] : '·'} color={curPhase ? COL[curPhase] : undefined} />
          <Callout tone={kk === 1 ? 'warn' : 'good'}>
            <RichText
              text={
                kk === 1
                  ? `Guardando todas las activaciones, la memoria crece linealmente con la profundidad: el pico, ${base.peak}, llega justo al final de la pasada hacia delante.`
                  : `Con checkpoints cada ${kk} capas el pico baja de ${base.peak} a ${tl.peak} (${pct(tl.peak / base.peak, 0)}) a cambio de recomputar ${tl.recompute} capas (${pct(tl.recompute / base.cost, 0)} más de cómputo). El pico mínimo, ${Math.round(pMin * base.peak)}, se alcanza ${kRange}, alrededor de $\\sqrt{L} = ${num(Math.sqrt(L), 1)}$.`
              }
            />
          </Callout>
        </>
      }
    >
      <Timeline tl={tl} base={base} shown={shown} tNow={tNow} narrow={narrow} />
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: NAME.forward, color: COL.forward, kind: 'area' },
            { label: NAME.recompute, color: COL.recompute, kind: 'area' },
            { label: NAME.backward, color: COL.backward, kind: 'area' },
            { label: 'guardando todo (k = 1)', color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
          <RichText text={`El compromiso para $L = ${L}$: pico de memoria y coste relativos a guardar todo, según $k$`} />
        </div>
        <LineChart
          height={narrow ? 190 : 210}
          marker={kk}
          series={[
            { name: 'pico de memoria / pico con k = 1', points: sweep.pk, color: 'var(--viz-1)' },
            { name: 'coste / coste con k = 1', points: sweep.cs, color: 'var(--viz-2)' },
          ]}
          x={{ label: 'k (guardar cada k capas)', domain: [1, L] }}
          y={{ domain: [0, Math.max(1.4, ...sweep.cs.map((p) => p[1])) ] }}
        />
      </div>
    </Widget>
  );
}

function Timeline({ tl, base, shown, tNow, narrow }: { tl: ReturnType<typeof memoryTimeline>; base: ReturnType<typeof memoryTimeline>; shown: number; tNow: number; narrow: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const H = narrow ? 200 : 240;
  const padL = 40;
  const padB = 26;
  const padT = 10;
  const W = Math.max(120, width - padL - 10);
  const tMax = Math.max(tl.cost, base.cost);
  const mMax = base.peak + 1;
  const xs = (t: number) => r2(padL + (t / tMax) * W);
  const ys = (m: number) => r2(padT + (1 - m / mMax) * (H - padT - padB));
  // contorno de k = 1 como escalera
  const basePath = base.events.map((e, i) => `${i === 0 ? 'M' : 'L'}${xs(e.t0)},${ys(e.mem)} L${xs(e.t1)},${ys(e.mem)}`).join(' ');
  const yTicks = [0, Math.round(mMax / 2), base.peak];
  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <svg width={width} height={H} role="img" aria-label="Memoria a lo largo de una iteración" style={{ display: 'block' }}>
        {yTicks.map((m) => (
          <g key={m}>
            <line x1={padL} x2={padL + W} y1={ys(m)} y2={ys(m)} stroke="var(--viz-grid)" />
            <text x={padL - 6} y={r2(ys(m) + 4)} textAnchor="end" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
              {m}
            </text>
          </g>
        ))}
        {tl.events.slice(0, shown).map((e, i) => (
          <rect key={i} x={xs(e.t0)} y={ys(e.mem)} width={Math.max(0.5, r2(xs(e.t1) - xs(e.t0)))} height={r2(ys(0) - ys(e.mem))} fill={COL[e.phase]} fillOpacity={0.55} />
        ))}
        <path d={basePath} fill="none" stroke="var(--ink-3)" strokeWidth={1.4} strokeDasharray="4 3" />
        {shown > 0 && shown < tl.events.length && <line x1={xs(tNow)} x2={xs(tNow)} y1={padT} y2={ys(0)} stroke="var(--ink)" strokeWidth={1.2} />}
        <line x1={padL} x2={padL + W} y1={ys(0)} y2={ys(0)} stroke="var(--viz-axis)" />
        <text x={padL + W} y={H - 6} textAnchor="end" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
          tiempo (1 = una capa hacia delante) →
        </text>
        <text x={padL} y={H - 6} style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
          0
        </text>
        <text x={padL + W} y={padT + 10} textAnchor="end" style={{ font: '10.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
          activaciones en memoria
        </text>
      </svg>
    </div>
  );
}
