import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Button, Readout, Legend, Player, useStepper, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { JOB_SETS, eddOrder, exchangeFrames, inversionCount, prng, px, schedule, type Job } from './lib';

/*
  Interactivo 2 de m08-l14: el argumento de intercambio animado.
  Se parte de un orden cualquiera de las tareas y se intercambia, una a una, cada inversión adyacente (una tarea con plazo
  mayor delante de otra con plazo menor). Cada intercambio muestra los retrasos de las dos tareas antes y después: el
  retraso máximo no sube nunca. Al final queda el orden por plazos. También se puede intercambiar a mano cualquier par.
*/

type Start = 'reverse' | 'shuffle' | 'spt' | 'slack';
const colorOf = (id: number) => VIZ(((id - 1) % 8) + 1);

function startOrder(kind: Start, jobs: Job[], seed: number): number[] {
  const ids = jobs.map((j) => j.id);
  if (kind === 'reverse') return [...eddOrder(jobs)].reverse();
  if (kind === 'spt') return [...jobs].sort((a, b) => a.t - b.t || a.id - b.id).map((j) => j.id);
  if (kind === 'slack') return [...jobs].sort((a, b) => a.d - a.t - (b.d - b.t) || a.id - b.id).map((j) => j.id);
  const r = prng(seed * 104729);
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export default function ExchangeAnimation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [setKey, setSetKey] = useState<string>('base');
  const [start, setStart] = useState<Start>('reverse');
  const [seed, setSeed] = useState(3);
  const jobs = JOB_SETS[setKey].jobs;
  const [base, setBase] = useState<number[]>(() => startOrder('reverse', JOB_SETS.base.jobs, 3));
  const [note, setNote] = useState<string | null>(null);
  const [wrapRef, w] = useWidth<HTMLDivElement>(600, 280);
  const narrow = useNarrow();

  const frames = useMemo(() => exchangeFrames(base, jobs), [base, jobs]);
  const stepper = useStepper(frames.length, { interval: 1250 });
  const s = Math.min(stepper.step, frames.length - 1);
  const frame = frames[s];
  const order = frame.order;
  const sch = schedule(order, jobs);
  const L0 = schedule(frames[0].order, jobs).L;
  const Lend = schedule(frames[frames.length - 1].order, jobs).L;
  const inv = inversionCount(order, jobs);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const Ls = frames.map((f) => schedule(f.order, jobs).L);

  const load = (nextJobs: Job[], kind: Start, sd: number) => {
    setBase(startOrder(kind, nextJobs, sd));
    setNote(null);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const changeSet = (key: string) => {
    setSetKey(key);
    load(JOB_SETS[key].jobs, start, seed);
  };
  const changeStart = (kind: Start) => {
    setStart(kind);
    load(jobs, kind, seed);
  };
  const reshuffle = () => {
    setStart('shuffle');
    setSeed((x) => x + 1);
    load(jobs, 'shuffle', seed + 1);
  };
  const swapAt = (i: number) => {
    const next = [...order];
    [next[i], next[i + 1]] = [next[i + 1], next[i]];
    const a = byId.get(order[i])!;
    const b = byId.get(order[i + 1])!;
    const before = schedule(order, jobs).L;
    const after = schedule(next, jobs).L;
    setNote(
      a.d > b.d
        ? (en ? `Manual swap of ${order[i]} and ${order[i + 1]}: this was an inversion (deadlines ${a.d} > ${b.d}) and maximum lateness changes from ${before} to ${after}.` : `Intercambio manual de ${order[i]} y ${order[i + 1]}: era una inversión (plazos ${a.d} > ${b.d}) y el retraso máximo pasa de ${before} a ${after}.`)
        : a.d === b.d
          ? (en ? `Manual swap of ${order[i]} and ${order[i + 1]}: they have the same deadline (${a.d}), so maximum lateness does not change (${before} to ${after}).` : `Intercambio manual de ${order[i]} y ${order[i + 1]}: tienen el mismo plazo (${a.d}), así que el retraso máximo no cambia (${before} a ${after}).`)
          : (en ? `Manual swap of ${order[i]} and ${order[i + 1]}: this was not an inversion (deadlines ${a.d} < ${b.d}), and here maximum lateness changes from ${before} to ${after}${after > before ? ': it worsens' : ''}.` : `Intercambio manual de ${order[i]} y ${order[i + 1]}: no era una inversión (plazos ${a.d} < ${b.d}), y aquí el retraso máximo pasa de ${before} a ${after}${after > before ? ': empeora' : ''}.`),
    );
    setBase(next);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };
  const reset = () => {
    setSetKey('base');
    setStart('reverse');
    setSeed(3);
    setBase(startOrder('reverse', JOB_SETS.base.jobs, 3));
    setNote(null);
    stepper.reset();
  };

  // ---------- geometría ----------
  const H = jobs.reduce((a, j) => a + j.t, 0);
  const axisMax = Math.max(H, ...jobs.map((j) => j.d)) + 1;
  const x0 = narrow ? 24 : 34;
  const plotW = w - x0 - 14;
  const sx = plotW / axisMax;
  const X = (t: number) => px(x0 + t * sx);
  const blockY = 22;
  const blockH = narrow ? 36 : 42;
  const axisY = blockY + blockH + 26;
  const rowsTop = axisY + 60;
  const rowH = narrow ? 17 : 19;
  const chartTop = rowsTop + jobs.length * rowH + 30;
  const chartH = 54;
  const Hsvg = chartTop + chartH + 24;
  const tr = 'transform 0.7s cubic-bezier(0.4, 0, 0.2, 1)';

  // explicación del último intercambio
  let explain: string;
  if (note && s === 0) explain = note;
  else if (frame.pair && s > 0) {
    const prev = schedule(frames[s - 1].order, jobs);
    const [i, j] = frame.pair;
    const di = byId.get(i)!.d;
    const dj = byId.get(j)!.d;
    const after = Math.max(sch.late[i], sch.late[j]);
    explain = (en ? `Step ${s}: job ${i} (deadline ${di}) preceded job ${j} (deadline ${dj}), an inversion. Before: lateness values ${prev.late[i]} and ${prev.late[j]}. After: ${sch.late[i]} and ${sch.late[j]}. The larger of the two changes from ${Math.max(prev.late[i], prev.late[j])} to ${after} (never increases); the other jobs are untouched, so maximum lateness cannot increase. It is now ${sch.L}.` : `Paso ${s}: la tarea ${i} (plazo ${di}) iba delante de la ${j} (plazo ${dj}), una inversión. Antes: retrasos ${prev.late[i]} y ${prev.late[j]}. Después: ${sch.late[i]} y ${sch.late[j]}. El mayor de los dos pasa de ${Math.max(prev.late[i], prev.late[j])} a ${after} (nunca sube) y las demás tareas no se tocan, así que el retraso máximo no puede subir. Ahora vale ${sch.L}.`);
  } else if (s === 0 && frames.length === 1) explain = en ? 'This order has no inversions: it is sorted by deadlines. Earliest-deadline-first has the smallest possible maximum lateness.' : 'Este orden no tiene inversiones: está ordenado por plazos. Es el orden de plazos más cercanos primero, y su retraso máximo es el menor posible.';
  else explain = en ? 'Initial state. Press play: each step swaps the first adjacent inversion (a job with a later deadline immediately before one with an earlier deadline).' : 'Estado inicial. Pulsa reproducir: cada paso intercambia la primera inversión adyacente (una tarea con plazo mayor justo delante de otra con plazo menor).';

  const maxL = Math.max(1, ...Ls);
  const chX = (k: number) => px(x0 + (frames.length === 1 ? plotW / 2 : (k / (frames.length - 1)) * plotW));
  const chY = (v: number) => px(chartTop + chartH - (v / maxL) * chartH);

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Play the exchanges or advance step by step. To see why the argument requires inversions, press a ⇄ button between two jobs and manually swap a pair that is NOT an inversion." : "Reproduce los intercambios o avanza paso a paso. Para ver por qué solo valen las inversiones, pulsa un botón ⇄ entre dos tareas e intercambia a mano un par que NO sea una inversión."}
      controls={
        <>
          <Select
            label={en ? "Jobs" : "Tareas"}
            value={setKey}
            onChange={changeSet}
            options={[
              { value: 'base', label: en ? 'Rules disagree' : JOB_SETS.base.label },
              { value: 'spt', label: en ? 'Shortest first fails' : JOB_SETS.spt.label },
              { value: 'slack', label: en ? 'Slack first fails' : JOB_SETS.slack.label },
            ]}
          />
          <Segmented<Start>
            label={en ? "Starting order" : "Orden de partida"}
            value={start}
            onChange={changeStart}
            options={[
              { value: 'reverse', label: en ? 'Worst' : 'Peor' },
              { value: 'shuffle', label: en ? 'Random' : 'Al azar' },
              { value: 'spt', label: en ? 'Shortest' : 'Más corto' },
              { value: 'slack', label: en ? 'Slack' : 'Holgura' },
            ]}
          />
          <Button onClick={reshuffle}>{en ? 'Shuffle again' : 'Barajar otra vez'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Current maximum lateness $L$" : "Retraso máximo $L$ ahora"} value={String(sch.L)} color={VIZ(8)} emphasis />
          <Readout label={en ? "Initial $L$" : "$L$ de partida"} value={String(L0)} />
          <Readout label={en ? "$L$ in deadline order" : "$L$ por plazos"} value={String(Lend)} color={VIZ(3)} />
          <Readout label={en ? "Inversions" : "Inversiones"} value={String(inv)} color={VIZ(2)} />
          <Readout label={en ? "Exchange" : "Intercambio"} value={`${s} ${en ? 'of' : 'de'} ${frames.length - 1}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={w} height={Hsvg} role="img" aria-label={en ? "Gantt chart of jobs, deadlines, lateness and maximum lateness over exchanges" : "Diagrama de Gantt de las tareas, sus plazos, sus retrasos y la evolución del retraso máximo en los intercambios"} style={{ display: 'block', maxWidth: '100%' }}>
          <text x={x0} y={13} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Execution order' : 'Orden de ejecución'}
          </text>
          {/* eje de tiempo */}
          <line x1={X(0)} x2={X(axisMax)} y1={axisY} y2={axisY} stroke="var(--viz-axis)" strokeWidth={1.2} />
          {Array.from({ length: axisMax + 1 }, (_, t) => t).map((t) => (
            <g key={`t${t}`}>
              <line x1={X(t)} x2={X(t)} y1={axisY} y2={axisY + (t % 5 === 0 ? 6 : 3)} stroke="var(--viz-axis)" />
              {t % 5 === 0 && (
                <text x={X(t)} y={axisY + 22} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  {t}
                </text>
              )}
            </g>
          ))}
          {/* plazos: banderas sobre el eje */}
          {jobs.map((j) => (
            <g key={`d${j.id}`}>
              <line x1={X(j.d)} x2={X(j.d)} y1={blockY} y2={axisY} stroke={colorOf(j.id)} strokeWidth={1.4} strokeDasharray="3 3" opacity={0.55} />
              <path d={`M ${X(j.d)} ${axisY} l -5 9 h 10 z`} fill={colorOf(j.id)} stroke="var(--viz-surface)" strokeWidth={0.8} />
            </g>
          ))}
          {/* bloques */}
          {order.map((id) => {
            const j = byId.get(id)!;
            const late = sch.late[id];
            const bw = Math.max(6, j.t * sx - 2);
            return (
              <g key={`b${id}`} style={{ transform: `translate(${X(sch.start[id])}px, ${blockY}px)`, transition: tr }}>
                <rect x={1} width={px(bw)} height={blockH} rx={6} fill={`color-mix(in srgb, ${colorOf(id)} 50%, var(--viz-surface))`} stroke={colorOf(id)} strokeWidth={id === sch.worst && sch.L > 0 ? 3 : 1.6} />
                <text x={1 + bw / 2} y={blockH / 2 - (bw > 30 ? 5 : 0)} textAnchor="middle" dominantBaseline="central" style={{ font: '700 14px var(--font-sans)', fill: 'var(--ink)' }}>
                  {id}
                </text>
                {bw > 30 && (
                  <text x={1 + bw / 2} y={blockH / 2 + 10} textAnchor="middle" dominantBaseline="central" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
                    {`t = ${j.t}`}
                  </text>
                )}
                {late > 0 && <rect x={1} y={blockH - 4} width={px(bw)} height={4} rx={2} fill={VIZ(8)} />}
                <title>{en ? `Job ${id}: duration ${j.t}, deadline ${j.d}, finishes at ${sch.fin[id]}, lateness ${late}` : `Tarea ${id}: duración ${j.t}, plazo ${j.d}, termina en ${sch.fin[id]}, retraso ${late}`}</title>
              </g>
            );
          })}
          {/* botones de intercambio manual */}
          {order.slice(0, -1).map((id, i) => (
            <g key={`s${id}`} style={{ transform: `translate(${X(sch.fin[id])}px, ${blockY + blockH + 8}px)`, transition: tr, cursor: 'pointer' }} onClick={() => swapAt(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); swapAt(i); } }} tabIndex={0} role="button" aria-label={en ? `Swap jobs ${order[i]} and ${order[i + 1]}` : `Intercambiar las tareas ${order[i]} y ${order[i + 1]}`}>
              <circle r={narrow ? 7 : 8} fill="var(--viz-surface)" stroke="var(--ink-3)" strokeWidth={1.2} />
              <text textAnchor="middle" dominantBaseline="central" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)', pointerEvents: 'none' }}>
                ⇄
              </text>
            </g>
          ))}

          {/* retraso de cada tarea */}
          <text x={x0} y={rowsTop - 10} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Deadline (diamond), finish (circle) and lateness (red)' : 'Plazo (rombo), fin (círculo) y retraso (rojo)'}
          </text>
          {jobs.map((j, r) => {
            const y = rowsTop + r * rowH + rowH / 2;
            const late = sch.late[j.id];
            const isWorst = j.id === sch.worst && sch.L > 0;
            return (
              <g key={`l${j.id}`}>
                <text x={x0 - 8} y={y} textAnchor="end" dominantBaseline="central" style={{ font: '700 11.5px var(--font-sans)', fill: colorOf(j.id) }}>
                  {j.id}
                </text>
                <line x1={X(0)} x2={X(axisMax)} y1={y} y2={y} stroke="var(--viz-grid)" strokeWidth={1} />
                <rect x={X(j.d)} y={y - 3.5} width={px(Math.max(0, (sch.fin[j.id] - j.d) * sx))} height={7} rx={3} fill={VIZ(8)} opacity={late > 0 ? 1 : 0} style={{ transition: 'width 0.7s, opacity 0.4s' }} />
                <path d={`M ${X(j.d)} ${y - 6} l 5.5 6 l -5.5 6 l -5.5 -6 z`} fill="var(--viz-surface)" stroke={colorOf(j.id)} strokeWidth={2} />
                <g style={{ transform: `translate(${X(sch.fin[j.id])}px, ${y}px)`, transition: tr }}>
                  <circle r={isWorst ? 6.5 : 5} fill={colorOf(j.id)} stroke={isWorst ? 'var(--ink)' : 'var(--viz-surface)'} strokeWidth={isWorst ? 2 : 1.2} />
                </g>
                {late > 0 && (
                  <text x={X(sch.fin[j.id]) + 10} y={y + 0.5} dominantBaseline="central" style={{ font: `${isWorst ? 700 : 500} 10.5px var(--font-sans)`, fill: VIZ(8) }}>
                    {isWorst ? `ℓ = ${late}  (L)` : `ℓ = ${late}`}
                  </text>
                )}
              </g>
            );
          })}

          {/* retraso máximo a lo largo de los intercambios */}
          <text x={x0} y={chartTop - 10} style={{ font: '600 0.76rem var(--font-sans)', fill: 'var(--ink-2)' }}>
            {en ? 'Maximum lateness after each exchange (never increases)' : 'Retraso máximo tras cada intercambio (nunca sube)'}
          </text>
          <line x1={x0} x2={x0 + plotW} y1={chY(0)} y2={chY(0)} stroke="var(--viz-axis)" />
          <line x1={x0} x2={x0 + plotW} y1={chY(Lend)} y2={chY(Lend)} stroke={VIZ(3)} strokeDasharray="5 3" strokeWidth={1.2} />
          <text x={x0 + 4} y={chY(Lend) - 5} textAnchor="start" style={{ font: '500 10px var(--font-sans)', fill: VIZ(3) }}>
            {`${en ? 'deadline order' : 'orden por plazos'}: ${Lend}`}
          </text>
          {frames.length > 1 && (
            <polyline
              points={Ls.map((v, k) => `${chX(k)},${chY(v)}`).join(' ')}
              fill="none"
              stroke="var(--ink-3)"
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          )}
          {Ls.map((v, k) => (
            <circle key={k} cx={chX(k)} cy={chY(v)} r={k === s ? 5.5 : 3.2} fill={k === s ? VIZ(8) : k < s ? 'var(--ink-3)' : 'var(--viz-surface)'} stroke={k === s ? 'var(--viz-surface)' : 'var(--ink-3)'} strokeWidth={1.4} />
          ))}
          <text x={x0 - 8} y={chY(maxL)} textAnchor="end" dominantBaseline="central" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            {maxL}
          </text>
          <text x={x0 - 8} y={chY(0)} textAnchor="end" dominantBaseline="central" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
            0
          </text>
        </svg>
        <Legend
          items={[
            { label: en ? 'duration $t_j$ (block width)' : 'duración $t_j$ (anchura del bloque)', color: VIZ(1), kind: 'area' },
            { label: en ? 'deadline $d_j$ (flag and diamond)' : 'plazo $d_j$ (bandera y rombo)', color: 'var(--ink-3)', kind: 'dot' },
            { label: en ? 'lateness $\\ell_j$' : 'retraso $\\ell_j$', color: VIZ(8), kind: 'area' },
          ]}
        />
        {frames.length > 1 && (
          <div style={{ marginTop: '0.5rem' }}>
            <Player locale={locale} stepper={stepper} label={(k) => `${en ? 'exchange' : 'intercambio'} ${Math.min(k, frames.length - 1)} / ${frames.length - 1}`} />
          </div>
        )}
        <div style={{ marginTop: '0.45rem', minHeight: '4.2em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={explain} />
        </div>
      </div>
    </Widget>
  );
}
