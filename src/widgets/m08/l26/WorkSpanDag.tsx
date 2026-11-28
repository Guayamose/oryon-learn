import { useMemo, useState } from 'react';
import { Widget, Segmented, Select, Slider, Readout, Callout, RichText, Legend, LineChart, Player, useStepper, useWidth } from '@/widgets/kit';
import { DAGS, greedySchedule, workSpan, px, txt, type DagKey, type Priority } from './lib';

/*
  Interactivo 2 de m08-l26: «Trabajo, profundidad y procesadores».
  Pregunta: ¿cuánto tarda un DAG de tareas con p procesadores y por qué la ganancia se satura?
  Se elige un DAG generado por un algoritmo conocido; un planificador voraz lo ejecuta en p procesadores simulados.
  Arriba, el DAG con el estado de cada tarea en el paso actual; en medio, el diagrama de Gantt (filas = procesadores,
  huecos = procesadores ociosos); abajo, la aceleración T₁/T_p frente a p entre la garantía voraz T₁/(T₁/p + T∞) y el
  mínimo de p y T₁/T∞. La cadena con tareas sueltas muestra que el orden de la cola importa y que la cota de Brent,
  (T₁ − T∞)/p + T∞, se alcanza con igualdad.
*/

const GCOL = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)'];
const soft = (c: string, p = 30) => `color-mix(in srgb, ${c} ${p}%, var(--viz-surface))`;
const PMAX = 16;

export default function WorkSpanDag({ locale = 'es' }: { locale?: 'es' | 'en' } = {}) {
  const en = locale === 'en';
  const [key, setKey] = useState<DagKey>('tree');
  const [p, setP] = useState(4);
  const [prio, setPrio] = useState<Priority>('fifo');
  const dag = useMemo(() => DAGS[key].make(), [key]);
  const { work: T1, span: Tinf } = useMemo(() => workSpan(dag), [dag]);
  const sched = useMemo(() => greedySchedule(dag, p, prio), [dag, p, prio]);
  const curve = useMemo(() => Array.from({ length: PMAX }, (_, i) => greedySchedule(dag, i + 1, prio).T), [dag, prio]);
  const stepper = useStepper(sched.T + 1, { interval: 380, startAtEnd: true });
  const t = Math.min(stepper.step, sched.T);

  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = W < 470;

  // DAG
  const mx = 12;
  const dx = (W - 2 * mx) / (dag.cols - 1);
  const dy = narrow ? 24 : 30;
  const R = Math.max(3.2, Math.min(7.5, dx * 0.3, dy * 0.28));
  const P = dag.pos.map(([c, r]) => [px(mx + c * dx), px(R + 6 + r * dy)] as [number, number]);
  const dagH = R * 2 + 12 + (dag.rows - 1) * dy;
  const predsDone = (v: number) => dag.preds[v].every((u) => sched.step[u] <= t);

  // Gantt
  const gLab = 26;
  const gTop = dagH + 22;
  const cellW = (W - gLab - 2) / sched.T;
  const rowH = Math.max(7, Math.min(15, 150 / p));
  const ganttH = p * rowH;
  const H = gTop + ganttH + 22;

  const parallelism = T1 / Tinf;
  const lower = Math.max(T1 / p, Tinf);
  const brent = T1 / p + Tinf;
  const sharp = (T1 - Tinf) / p + Tinf;
  const sharpTxt = Number.isInteger(sharp) ? String(sharp) : sharp.toFixed(1);
  const util = T1 / (p * sched.T);

  const speedMeasured: [number, number][] = curve.map((T, i) => [i + 1, T1 / T]);
  const speedUpper: [number, number][] = Array.from({ length: PMAX }, (_, i) => [i + 1, Math.min(i + 1, parallelism)]);
  const speedBrent: [number, number][] = Array.from({ length: PMAX }, (_, i) => [i + 1, T1 / (T1 / (i + 1) + Tinf)]);

  let msg: { tone: 'info' | 'good' | 'warn'; text: string };
  if (key === 'seq') msg = { tone: 'warn', text: 'Una cadena: $T_\\infty = T_1$ y el paralelismo es 1. Ningún número de procesadores la acelera; hay que cambiar de algoritmo, no de máquina.' };
  else if (key === 'chain' && prio === 'fifo' && p > 1)
    msg = {
      tone: 'warn',
      text: `La cola por orden de llegada atiende primero las sueltas y deja la cadena para el final: $T_p = ${sched.T}$, frente a la cota de Brent $(T_1 - T_\\infty)/p + T_\\infty = ${sharpTxt}$. Prueba la prioridad por camino crítico.`,
    };
  else if (p >= parallelism)
    msg = {
      tone: 'info',
      text: `Con $p \\ge T_1/T_\\infty \\approx ${parallelism.toFixed(1)}$ sobran procesadores: la ley de la profundidad, $T_p \\ge T_\\infty = ${Tinf}$, es la que manda, y la aceleración ya no crece.`,
    };
  else if (2 * p > parallelism)
    msg = {
      tone: 'info',
      text: `$p$ se acerca al paralelismo ($\\approx ${parallelism.toFixed(1)}$): aparecen pasos incompletos, los huecos del Gantt, y la aceleración $T_1/T_p = ${(T1 / sched.T).toFixed(2)}$ se queda por debajo de $p$.`,
    };
  else
    msg = {
      tone: 'good',
      text: `Con $p$ bastante menor que el paralelismo ($\\approx ${parallelism.toFixed(1)}$) casi todos los pasos están completos y la aceleración es casi lineal: $T_1/T_p = ${(T1 / sched.T).toFixed(2)}$.`,
    };
  const msgEn = key === 'seq' ? 'A chain: $T_\\infty = T_1$ and parallelism is 1. No number of processors speeds it up; the algorithm must change.'
    : key === 'chain' && prio === 'fifo' && p > 1 ? `The arrival-order queue handles loose tasks first and leaves the chain until last: $T_p = ${sched.T}$, versus Brent's bound $(T_1 - T_\\infty)/p + T_\\infty = ${sharpTxt}$. Try critical-path priority.`
      : p >= parallelism ? `With $p \\ge T_1/T_\\infty \\approx ${parallelism.toFixed(1)}$, there are excess processors: the span law $T_p \\ge T_\\infty = ${Tinf}$ dominates and speedup no longer grows.`
        : 2 * p > parallelism ? `$p$ approaches parallelism ($\\approx ${parallelism.toFixed(1)}$): incomplete steps appear as gaps in the Gantt chart, and speedup $T_1/T_p = ${(T1 / sched.T).toFixed(2)}$ stays below $p$.`
          : `With $p$ much smaller than parallelism ($\\approx ${parallelism.toFixed(1)}$), almost all steps are full and speedup is almost linear: $T_1/T_p = ${(T1 / sched.T).toFixed(2)}$.`;
  const groupEn = (g: string) => g.replace('suma', 'sum').replace('nivel', 'level').replace('ronda', 'round').replace('subida', 'upsweep').replace('bajada', 'downsweep').replace('hojas', 'leaves').replace('mezclas de', 'merges of').replace('mezcla de', 'merge of').replace('cadena', 'chain').replace('sueltas', 'loose tasks');

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setKey('tree');
        setP(4);
        setPrio('fifo');
        stepper.setPlaying(false);
        stepper.setStep(1000);
      }}
      hint={en ? 'Move $p$ and observe gaps in the Gantt chart. Press play to see the greedy scheduler step by step.' : 'Mueve $p$ y observa los huecos del diagrama de Gantt. Reproduce para ver el planificador voraz paso a paso.'}
      controls={
        <>
          <Select<DagKey>
            label={en ? 'Algorithm' : 'Algoritmo'}
            value={key}
            options={(Object.keys(DAGS) as DagKey[]).map((k) => ({ value: k, label: en ? ({ seq: 'Sequential sum (n = 32)', tree: 'Tree reduction (n = 32)', hs: 'Hillis–Steele scan (n = 16)', blelloch: 'Blelloch scan (n = 16)', msort: 'Mergesort, sequential merge (n = 16)', chain: 'Chain plus loose tasks' } as Record<DagKey, string>)[k] : DAGS[k].label }))}
            onChange={(k) => {
              setKey(k);
              stepper.setPlaying(false);
              stepper.setStep(1000);
            }}
          />
          <Slider
            label={en ? 'Processors $p$' : 'Procesadores $p$'}
            value={p}
            min={1}
            max={PMAX}
            step={1}
            format={(v) => String(v)}
            onChange={(v) => {
              setP(v);
              stepper.setPlaying(false);
              stepper.setStep(1000);
            }}
          />
          <Segmented<Priority>
            label={en ? 'Ready queue' : 'Cola de listos'}
            value={prio}
            options={[
              { value: 'fifo', label: en ? 'Arrival order' : 'Por llegada' },
              { value: 'cp', label: en ? 'Critical path' : 'Camino crítico' },
            ]}
            onChange={setPrio}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Work $T_1$' : 'Trabajo $T_1$'} value={String(T1)} />
          <Readout label={en ? 'Span $T_\\infty$' : 'Profundidad $T_\\infty$'} value={String(Tinf)} />
          <Readout label={en ? 'Parallelism $T_1/T_\\infty$' : 'Paralelismo $T_1/T_\\infty$'} value={parallelism.toFixed(2)} />
          <Readout label={en ? 'Greedy time $T_p$' : 'Tiempo voraz $T_p$'} value={String(sched.T)} emphasis />
          <Readout label={en ? 'Bounds: $\\max(T_1/p, T_\\infty)$ and $T_1/p + T_\\infty$' : 'Cotas: $\\max(T_1/p, T_\\infty)$ y $T_1/p + T_\\infty$'} value={`${lower.toFixed(1)} ≤ ${sched.T} ≤ ${brent.toFixed(1)}`} />
          <Readout label={en ? 'Utilization $T_1/(p\\,T_p)$' : 'Utilización $T_1/(p\\,T_p)$'} value={`${Math.round(100 * util)} %`} />
          <Callout tone={msg.tone}>
            <RichText text={en ? msgEn : msg.text} />
          </Callout>
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <Player locale={locale} stepper={stepper} label={(s) => en ? `step ${s} of ${sched.T}` : `paso ${s} de ${sched.T}`} />
        <svg width={W} height={H} role="img" aria-label={en ? 'Task DAG and Gantt chart of greedy scheduling' : 'DAG de tareas y diagrama de Gantt de la planificación voraz'} style={{ display: 'block', maxWidth: '100%', marginTop: 6 }}>
          {dag.preds.flatMap((ps, v) =>
            ps.map((u) => (
              <line
                key={`e${u}-${v}`}
                x1={P[u][0]}
                y1={P[u][1]}
                x2={P[v][0]}
                y2={P[v][1]}
                stroke={sched.step[u] <= t ? 'var(--ink-3)' : 'var(--line)'}
                strokeWidth={1}
                opacity={sched.step[u] <= t ? 0.75 : 0.9}
              />
            )),
          )}
          {dag.preds.map((_, v) => {
            const c = GCOL[dag.grp[v] % GCOL.length];
            const done = sched.step[v] < t;
            const now = sched.step[v] === t;
            const ready = !done && !now && predsDone(v);
            return (
              <circle
                key={`n${v}`}
                cx={P[v][0]}
                cy={P[v][1]}
                r={px(now ? R + 1.2 : R)}
                fill={done ? c : now ? c : ready ? soft(c, 22) : 'var(--viz-surface)'}
                stroke={now ? 'var(--ink)' : ready ? c : done ? c : 'var(--line-strong)'}
                strokeWidth={now ? 2 : ready ? 1.6 : 1}
                opacity={done ? 0.8 : 1}
              />
            );
          })}

          {/* Gantt */}
          <text x={0} y={gTop - 7} style={{ ...txt, fontSize: 10.5, fontWeight: 600 }}>
            {en ? `processors × steps (${sched.T} steps, ${p * sched.T - T1} idle slots)` : `procesadores × pasos (${sched.T} pasos, ${p * sched.T - T1} huecos ociosos)`}
          </text>
          {Array.from({ length: p }, (_, q) => (
            <text key={`pl${q}`} x={gLab - 5} y={px(gTop + q * rowH + rowH / 2 + 3.5)} textAnchor="end" style={{ ...txt, fontSize: rowH >= 11 ? 9.5 : 0, fill: 'var(--ink-3)' }}>
              {q + 1}
            </text>
          ))}
          <rect x={gLab} y={gTop} width={px(cellW * sched.T)} height={px(ganttH)} fill="var(--surface-2)" stroke="var(--line)" />
          {sched.byStep.map((run, si) =>
            run.map((v) => (
              <rect
                key={`g${v}`}
                x={px(gLab + si * cellW + (cellW > 4 ? 0.5 : 0))}
                y={px(gTop + sched.proc[v] * rowH + 0.5)}
                width={px(Math.max(0.8, cellW - (cellW > 4 ? 1 : 0)))}
                height={px(rowH - 1)}
                fill={GCOL[dag.grp[v] % GCOL.length]}
                opacity={si + 1 <= t ? 0.85 : 0.22}
              />
            )),
          )}
          {t > 0 && <rect x={px(gLab + (t - 1) * cellW)} y={gTop - 2} width={px(cellW)} height={px(ganttH + 4)} fill="none" stroke="var(--ink)" strokeWidth={1.5} rx={2} />}
          <text x={gLab} y={px(gTop + ganttH + 14)} style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
            {en ? 'step 1' : 'paso 1'}
          </text>
          <text x={W - 2} y={px(gTop + ganttH + 14)} textAnchor="end" style={{ ...txt, fontSize: 10, fill: 'var(--ink-3)' }}>
            {`${en ? 'step' : 'paso'} ${sched.T}`}
          </text>
        </svg>
        <Legend items={dag.groups.map((g, i) => ({ label: en ? groupEn(g) : g, color: GCOL[i % GCOL.length], kind: 'dot' as const }))} />
        <div style={{ marginTop: '0.5rem' }}>
          <LineChart
            height={narrow ? 200 : 220}
            marker={p}
            series={[
              { name: en ? 'measured greedy T₁/Tₚ' : 'voraz medido T₁/Tₚ', points: speedMeasured, color: 'var(--viz-5)' },
              { name: en ? 'ceiling min(p, T₁/T∞)' : 'techo min(p, T₁/T∞)', points: speedUpper, color: 'var(--ink-2)', dashed: true },
              { name: en ? 'greedy guarantee T₁/(T₁/p + T∞)' : 'garantía voraz T₁/(T₁/p + T∞)', points: speedBrent, color: 'var(--viz-3)', dashed: true },
            ]}
            x={{ label: en ? 'processors p' : 'procesadores p', domain: [1, PMAX] }}
            y={{ label: en ? 'speedup' : 'aceleración', domain: [0, Math.max(2, Math.ceil(Math.min(PMAX, parallelism) + 0.5))] }}
          />
        </div>
      </div>
    </Widget>
  );
}
