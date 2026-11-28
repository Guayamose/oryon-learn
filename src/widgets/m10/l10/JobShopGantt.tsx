import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, RichText, Legend, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { FT06, FT06_OPT_STARTS, gifflerThompson, makespan, criticalOps, feasibleSchedule, type Rule } from './lib';

/*
  Interactivo 5 de m10-l10: el taller ft06.
  Pregunta: ¿cuánto se aleja una regla de despacho del óptimo y qué fija el makespan?
  Diagrama de Gantt del job-shop ft06 de Fisher y Thompson (6 trabajos × 6 máquinas). El calendario óptimo
  (makespan 55) es la salida de la celda local de CP-SAT de la lección; los demás son calendarios activos de
  Giffler y Thompson con una regla de prioridad, calculados en vivo. Las operaciones con borde grueso forman
  el camino crítico: la cadena de precedencias de trabajo y de máquina sin holgura cuya longitud es el makespan.
  La cota inferior es el máximo entre la carga de cada máquina y la duración de cada trabajo.
*/

type Sched = 'opt' | Rule;
const LABEL: Record<Sched, string> = { opt: 'Óptimo (CP-SAT)', mwkr: 'MWKR', fifo: 'FIFO', spt: 'SPT', lpt: 'LPT', lwkr: 'LWKR' };
const RULE_TEXT: Record<Sched, string> = {
  opt: 'calendario de la celda de CP-SAT, demostrado óptimo',
  mwkr: 'más trabajo restante primero',
  fifo: 'la que está lista antes',
  spt: 'operación más corta primero',
  lpt: 'operación más larga primero',
  lwkr: 'menos trabajo restante primero',
};
type View = 'machines' | 'jobs';

const jobLen = FT06.map((o) => o.reduce((s, [, p]) => s + p, 0));
const machLoad = Array.from({ length: 6 }, (_, m) => FT06.flat().filter(([mm]) => mm === m).reduce((s, [, p]) => s + p, 0));
const LB = Math.max(...jobLen, ...machLoad);

export default function JobShopGantt({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Óptimo (CP-SAT)":"Optimum (CP-SAT)","calendario de la celda de CP-SAT, demostrado óptimo":"schedule from the CP-SAT cell, proven optimal","más trabajo restante primero":"most work remaining first","la que está lista antes":"earliest ready first","operación más corta primero":"shortest operation first","operación más larga primero":"longest operation first","menos trabajo restante primero":"least work remaining first"};
  const [sched, setSched] = useState<Sched>('opt');
  const [view, setView] = useState<View>('machines');
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const starts = useMemo(() => (sched === 'opt' ? FT06_OPT_STARTS : gifflerThompson(FT06, sched)), [sched]);
  const mk = useMemo(() => makespan(FT06, starts), [starts]);
  const ok = useMemo(() => feasibleSchedule(FT06, starts), [starts]);
  const crit = useMemo(() => criticalOps(FT06, starts), [starts]);
  const all = useMemo(() => (['opt', 'mwkr', 'fifo', 'spt', 'lpt', 'lwkr'] as Sched[]).map((s) => [s, makespan(FT06, s === 'opt' ? FT06_OPT_STARTS : gifflerThompson(FT06, s))] as const), []);

  const W = Math.max(280, width);
  const left = narrow ? 30 : 40;
  const right = 10;
  const rowH = narrow ? 24 : 28;
  const top = 8;
  const H = top + 6 * rowH + 30;
  const T = 100;
  const X = (t: number) => r2(left + (t / T) * (W - left - right));

  const rects = FT06.flatMap((ops, j) =>
    ops.map(([m, p], k) => {
      const row = view === 'machines' ? m : j;
      const s = starts[j][k];
      const isSel = sel && sel[0] === j && sel[1] === k;
      const c = crit[j][k];
      return (
        <g key={`${j}-${k}`} onClick={() => setSel([j, k])} style={{ cursor: 'pointer' }}>
          <rect
            x={X(s)}
            y={r2(top + row * rowH + 3)}
            width={r2(X(s + p) - X(s))}
            height={rowH - 6}
            rx={2}
            fill={`color-mix(in srgb, ${VIZ(j + 1)} ${c ? 75 : 45}%, var(--viz-surface))`}
            stroke={isSel ? 'var(--accent)' : c ? 'var(--ink)' : 'var(--viz-surface)'}
            strokeWidth={isSel ? 2.6 : c ? 1.8 : 1}
          />
          {X(s + p) - X(s) > 18 && (
            <text x={r2((X(s) + X(s + p)) / 2)} y={r2(top + row * rowH + rowH / 2 + 4)} textAnchor="middle" style={{ font: `600 ${narrow ? 8 : 9.5}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
              {view === 'machines' ? `J${j + 1}` : `M${m + 1}`}
            </text>
          )}
        </g>
      );
    }),
  );
  const ticks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  const selText = sel
    ? (() => {
        const [j, k] = sel;
        const [m, p] = FT06[j][k];
        const s = starts[j][k];
        return (locale === 'en' ? `Operation ${k + 1} of job J${j + 1}: machine M${m + 1}, duration ${p}, from $t = ${s}$ to $t = ${s + p}$${crit[j][k] ? ', on the critical path' : ''}.` : `Operación ${k + 1} del trabajo J${j + 1}: máquina M${m + 1}, duración ${p}, de $t = ${s}$ a $t = ${s + p}$${crit[j][k] ? ', en el camino crítico' : ''}.`);
      })()
    : null;

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        setSched('opt');
        setView('machines');
        setSel(null);
      }}
      hint={tr("Cambia de calendario y compara los makespans. Pulsa una operación para ver sus datos.", "Change schedule and compare makespans. Select an operation to see its details.")}
      controls={
        <>
          <Segmented<Sched> label={tr("Calendario", "Schedule")} value={sched} onChange={setSched} options={(Object.keys(LABEL) as Sched[]).map((k) => ({ value: k, label: tr(LABEL[k], globalsEn[LABEL[k]] ?? LABEL[k]) }))} />
          <Segmented<View>
            label={tr("Filas", "Rows")}
            value={view}
            onChange={setView}
            options={[
              { value: 'machines', label: tr("Máquinas", "Machines") },
              { value: 'jobs', label: tr("Trabajos", "Jobs") },
            ]}
          />
        </>
      }
      readouts={
        <>
          <Readout label="Makespan" value={String(mk)} emphasis />
          <Readout label={tr("Óptimo · cota max(carga, trabajo)", "Optimum · bound max(load, job)")} value={`55 · ${LB}`} />
          <Readout label={tr("Exceso sobre el óptimo", "Excess over optimum")} value={`${Math.round((100 * (mk - 55)) / 55)} %`} />
          <Callout tone={sched === 'opt' ? 'good' : 'info'}>
            <RichText text={(locale === 'en' ? `${tr(LABEL[sched], globalsEn[LABEL[sched]] ?? LABEL[sched])}: ${tr(RULE_TEXT[sched], globalsEn[RULE_TEXT[sched]] ?? RULE_TEXT[sched])}.${ok ? '' : ' (infeasible schedule)'} ${selText ?? 'Operations with thick borders form the critical path: delaying any delays completion.'}` : `${tr(LABEL[sched], globalsEn[LABEL[sched]] ?? LABEL[sched])}: ${tr(RULE_TEXT[sched], globalsEn[RULE_TEXT[sched]] ?? RULE_TEXT[sched])}.${ok ? '' : ' (calendario no factible)'} ${selText ?? 'Las operaciones con borde grueso forman el camino crítico: retrasar cualquiera de ellas retrasa el final.'}`)} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }} role="img" aria-label={tr("Diagrama de Gantt del taller ft06", "Gantt chart for ft06 workshop")}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={top} y2={top + 6 * rowH} stroke="var(--viz-grid)" strokeWidth={1} />
              {(!narrow || t % 20 === 0) && (
                <text x={X(t)} y={top + 6 * rowH + 14} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                  {t}
                </text>
              )}
            </g>
          ))}
          {Array.from({ length: 6 }, (_, r) => (
            <text key={r} x={left - 6} y={r2(top + r * rowH + rowH / 2 + 4)} textAnchor="end" style={{ font: '600 10.5px var(--font-sans)', fill: 'var(--ink-2)' }}>
              {view === 'machines' ? `M${r + 1}` : `J${r + 1}`}
            </text>
          ))}
          {rects}
          <line x1={X(55)} x2={X(55)} y1={top - 4} y2={top + 6 * rowH + 2} stroke="var(--accent)" strokeWidth={1.6} strokeDasharray="4 3" />
          <line x1={X(LB)} x2={X(LB)} y1={top - 4} y2={top + 6 * rowH + 2} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="2 3" />
          <line x1={X(mk)} x2={X(mk)} y1={top - 4} y2={top + 6 * rowH + 2} stroke="var(--ink)" strokeWidth={2} />
          <text x={X(T)} y={top + 6 * rowH + 26} textAnchor="end" style={{ font: '600 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {tr(" tiempo ", " time ")}</text>
        </svg>
        <p style={{ font: "500 12px var(--font-sans)", color: "var(--ink-2)", margin: "0.2rem 0 0.3rem" }}>
          {tr(" Makespan de cada calendario: ", " Makespan for each schedule: ")}{all.map(([s, v]) => `${tr(LABEL[s], globalsEn[LABEL[s]] ?? LABEL[s]).split(" ")[0]} ${v}`).join(" · ")}
        </p>
        <Legend
          items={[
            ...Array.from({ length: 6 }, (_, j) => ({ label: `J${j + 1}`, color: VIZ(j + 1), kind: 'area' as const })),
            { label: 'makespan', color: 'var(--ink)', kind: 'line' },
            { label: tr("óptimo, 55", "optimum, 55"), color: "var(--accent)", kind: "dash" },
            { label: (locale === 'en' ? `lower bound, ${LB}` : `cota inferior, ${LB}`), color: 'var(--ink-3)', kind: 'dash' },
          ]}
        />
      </div>
    </Widget>
  );
}
