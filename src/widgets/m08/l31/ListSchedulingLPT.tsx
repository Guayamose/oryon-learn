import { useMemo, useState, type ReactElement } from 'react';
import { Widget, Segmented, Slider, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { listSchedule, optimalMakespan, px, seeded } from './lib';

/*
  Interactivo 5 de m08-l31: la planificación de Graham y LPT.
  Los trabajos se reparten uno a uno a la máquina menos cargada, en el orden de llegada o de mayor a menor (LPT). El diagrama de Gantt
  muestra el reparto, la cota inferior max(suma / m, mayor trabajo) y el óptimo exacto (ramificación y poda). El trabajo que termina
  el último se destaca: la demostración de Graham mira justo ese trabajo.
*/

type Preset = 'graham' | 'lpt' | 'azar';
type Order = 'llegada' | 'lpt';

function makeJobs(p: Preset, m: number, seed: number): number[] {
  if (p === 'graham') return [...Array(m * (m - 1)).fill(1), m];
  if (p === 'lpt') {
    const j: number[] = [];
    for (let s = m + 1; s <= 2 * m - 1; s++) j.push(s, s);
    return [m, m, m, ...j];
  }
  const r = seeded(seed * 97 + m);
  return Array.from({ length: 12 }, () => 1 + Math.floor(r() * 20));
}

const num = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2));

export default function ListSchedulingLPT({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [preset, setPreset] = useState<Preset>('graham');
  const [m, setM] = useState(4);
  const [seed, setSeed] = useState(1);
  const [order, setOrder] = useState<Order>('llegada');
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const arrival = useMemo(() => makeJobs(preset, m, seed), [preset, m, seed]);
  const jobs = useMemo(() => (order === 'lpt' ? arrival.slice().sort((a, b) => b - a) : arrival), [arrival, order]);
  const n = jobs.length;
  // empieza con el reparto completo y el trabajo crítico destacado; «reproducir» lo rehace trabajo a trabajo
  const stepper = useStepper(n + 1, { interval: 420, startAtEnd: true });
  const toEnd = () => {
    stepper.setPlaying(false);
    stepper.setStep(1e6); // el stepper lo recorta al último paso de la instancia nueva
  };
  const s = Math.min(stepper.step, n);

  const total = jobs.reduce((a, b) => a + b, 0);
  const lb = Math.max(total / m, Math.max(...jobs));
  const opt = useMemo(() => optimalMakespan(arrival, m), [arrival, m]);
  const full = useMemo(() => listSchedule(jobs, m), [jobs, m]);
  const cur = useMemo(() => listSchedule(jobs, m, s), [jobs, m, s]);
  const xmax = useMemo(() => Math.max(listSchedule(arrival, m).makespan, listSchedule(arrival.slice().sort((a, b) => b - a), m).makespan, opt) * 1.04, [arrival, m, opt]);

  const bound = order === 'lpt' ? 4 / 3 - 1 / (3 * m) : 2 - 1 / m;
  const done = s === n;

  const reset = () => {
    setPreset('graham');
    setM(4);
    setSeed(1);
    setOrder('llegada');
    toEnd();
  };
  const load = (p: Preset, mm = m, sd = seed) => {
    setPreset(p);
    setM(mm);
    setSeed(sd);
    toEnd();
  };

  // ---------- geometría ----------
  const ml = narrow ? 30 : 38;
  const mr = 10;
  const rowH = narrow ? 26 : 30;
  const mt = 22;
  const mb = 22;
  const H = mt + m * rowH + mb;
  const sx = (v: number) => px(ml + (v / xmax) * (W - ml - mr));
  const rects: ReactElement[] = [];
  cur.machine.forEach((mc, j) => {
    const x0 = sx(cur.start[j]);
    const x1 = sx(cur.start[j] + jobs[j]);
    const crit = done && j === full.critical;
    const y = mt + mc * rowH + 2;
    rects.push(
      <g key={`j${j}`}>
        <rect x={x0 + 0.5} y={y} width={Math.max(1, px(x1 - x0 - 1))} height={rowH - 4} rx={3} fill={crit ? VIZ(2) : `color-mix(in srgb, ${VIZ(1)} ${40 + (jobs[j] % 4) * 12}%, var(--viz-surface))`} stroke={crit ? VIZ(2) : VIZ(1)} strokeWidth={crit ? 2 : 1} />
        {x1 - x0 > 13 && (
          <text x={px((x0 + x1) / 2)} y={y + (rowH - 4) / 2} textAnchor="middle" dominantBaseline="central" style={{ font: `600 ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: crit ? 'var(--viz-surface)' : 'var(--ink)', pointerEvents: 'none' }}>
            {jobs[j]}
          </text>
        )}
      </g>,
    );
  });
  const rows = Array.from({ length: m }, (_, i) => (
    <g key={`r${i}`}>
      <line x1={ml} x2={W - mr} y1={mt + (i + 1) * rowH - 0.5} y2={mt + (i + 1) * rowH - 0.5} stroke="var(--viz-grid)" strokeWidth={1} />
      <text x={ml - 7} y={mt + i * rowH + rowH / 2} textAnchor="end" dominantBaseline="central" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-3)' }}>
        M{i + 1}
      </text>
    </g>
  ));

  const nextJob = s < n ? jobs[s] : null;
  const minLoad = Math.min(...cur.loads);
  const explain = (() => {
    if (!done)
      return en ? `Step ${s} of ${n}. ${nextJob !== null ? `A job of size ${nextJob} arrives: assign it to the least-loaded machine (load ${num(minLoad)}).` : ''} ${order === 'lpt' ? 'Jobs are processed in descending size (LPT).' : 'Jobs are processed in arrival order.'}` : `Paso ${s} de ${n}. ${nextJob !== null ? `Llega un trabajo de tamaño ${nextJob}: va a la máquina menos cargada (carga ${num(minLoad)}).` : ''} ${order === 'lpt' ? 'Los trabajos se atienden de mayor a menor (LPT).' : 'Los trabajos se atienden en el orden de llegada.'}`;
    const p = jobs[full.critical];
    const S = full.start[full.critical];
    const rhs = (total - p) / m;
    return en ? `Makespan ${num(full.makespan)}, optimum ${num(opt)}: ratio $${(full.makespan / opt).toFixed(3)}$, with bound $${bound.toFixed(3)}$. The job finishing last (orange, size ${p}) started at $S = ${num(S)}$, and until then all machines were busy, so $S \\le (\\sum p - ${p})/m = ${num(rhs)}$. Then $C_{\\max} = S + p \\le \\sum p / m + (1 - 1/m)\\,p \\le \\mathrm{OPT} + (1 - 1/m)\\,p$.` : `Makespan ${num(full.makespan)}, óptimo ${num(opt)}: cociente $${(full.makespan / opt).toFixed(3)}$, con cota $${bound.toFixed(3)}$. El trabajo que termina el último (en naranja, tamaño ${p}) empezó en $S = ${num(S)}$, y hasta ese instante todas las máquinas estaban ocupadas, así que $S \\le (\\sum p - ${p})/m = ${num(rhs)}$. Entonces $C_{\\max} = S + p \\le \\sum p / m + (1 - 1/m)\\,p \\le \\mathrm{OPT} + (1 - 1/m)\\,p$.`;
  })();

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play the schedule and change its order. “Hard for list” makes list scheduling approach a ratio of 2; “Hard for LPT” makes LPT approach 4/3." : "Reproduce el reparto y cambia el orden. «Dura para la lista» hace que la lista pierda casi 2; «Dura para LPT», que LPT pierda casi 4/3."}
      controls={
        <>
          <Segmented<Preset>
            label={en ? "Instance" : "Instancia"}
            value={preset}
            onChange={(p) => load(p)}
            options={[
              { value: 'graham', label: en ? 'Hard for list' : 'Dura para la lista' },
              { value: 'lpt', label: en ? 'Hard for LPT' : 'Dura para LPT' },
              { value: 'azar', label: en ? 'Random' : 'Al azar' },
            ]}
          />
          <Slider label={en ? "Machines $m$" : "Máquinas $m$"} value={m} min={2} max={6} step={1} onChange={(v) => load(preset, v)} format={(v) => String(v)} />
          <Segmented<Order>
            label={en ? "Order" : "Orden"}
            value={order}
            onChange={(o) => {
              setOrder(o);
              toEnd();
            }}
            options={[
              { value: 'llegada', label: en ? 'Arrival (list)' : 'De llegada (lista)' },
              { value: 'lpt', label: en ? 'Descending size (LPT)' : 'De mayor a menor (LPT)' },
            ]}
          />
          {preset === 'azar' && <Button onClick={() => load('azar', m, seed + 1)}>{en ? 'Another instance' : 'Otra instancia'}</Button>}
        </>
      }
      readouts={
        <>
          <Readout label="Makespan" value={num(cur.makespan)} emphasis color={VIZ(1)} />
          <Readout label={en ? "Optimum" : "Óptimo"} value={num(opt)} color={VIZ(3)} />
          <Readout label={en ? "Lower bound $\\max(\\sum p/m,\\ p_{\\max})$" : "Cota inferior $\\max(\\sum p/m,\\ p_{\\max})$"} value={num(lb)} />
          <Readout label={en ? "Final ratio" : "Cociente final"} value={(full.makespan / opt).toFixed(3)} />
          <Readout label={order === 'lpt' ? (en ? 'Guarantee $4/3 - 1/(3m)$' : 'Garantía $4/3 - 1/(3m)$') : (en ? 'Guarantee $2 - 1/m$' : 'Garantía $2 - 1/m$')} value={bound.toFixed(3)} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Gantt chart of jobs assigned to machines" : "Diagrama de Gantt del reparto de trabajos entre máquinas"} style={{ display: 'block', maxWidth: '100%' }}>
          {rows}
          {rects}
          <line x1={sx(lb)} x2={sx(lb)} y1={mt - 6} y2={mt + m * rowH} stroke="var(--ink-2)" strokeWidth={1.6} strokeDasharray="5 3" />
          <line x1={sx(opt)} x2={sx(opt)} y1={mt - 6} y2={mt + m * rowH} stroke={VIZ(3)} strokeWidth={2.2} />
          <text x={sx(lb)} y={mt - 9} textAnchor={sx(lb) > sx(opt) ? 'start' : 'end'} style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {sx(lb) > sx(opt) ? ` ${en ? 'bound' : 'cota'} ${num(lb)}` : `${en ? 'bound' : 'cota'} ${num(lb)} `}
          </text>
          {opt !== lb && (
            <text x={sx(opt)} y={mt - 9} textAnchor={sx(opt) >= sx(lb) ? 'start' : 'end'} style={{ font: '600 10px var(--font-sans)', fill: VIZ(3) }}>
              {sx(opt) >= sx(lb) ? ` ${en ? 'optimum' : 'óptimo'} ${num(opt)}` : `${en ? 'optimum' : 'óptimo'} ${num(opt)} `}
            </text>
          )}
          <line x1={sx(cur.makespan)} x2={sx(cur.makespan)} y1={mt + m * rowH} y2={mt + m * rowH + 7} stroke={VIZ(1)} strokeWidth={2} />
          <text x={sx(cur.makespan)} y={mt + m * rowH + 17} textAnchor="middle" style={{ font: '700 10.5px var(--font-sans)', fill: VIZ(1) }}>
            {num(cur.makespan)}
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'job (number is its size)' : 'trabajo (el número es su tamaño)', color: VIZ(1), kind: 'dot' },
            { label: en ? 'job finishing last' : 'trabajo que termina el último', color: VIZ(2), kind: 'dot' },
            { label: en ? 'lower bound' : 'cota inferior', color: 'var(--ink-2)', kind: 'dash' },
            { label: en ? 'optimum' : 'óptimo', color: VIZ(3), kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.45rem' }}>
          <Player locale={locale} stepper={stepper} label={(q) => (q === 0 ? (en ? 'start' : 'inicio') : q === n ? (en ? 'end' : 'fin') : `${en ? 'job' : 'trabajo'} ${q}`)} />
        </div>
        <div style={{ marginTop: '0.45rem', minHeight: '6.4em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
