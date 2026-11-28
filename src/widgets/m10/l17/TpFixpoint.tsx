import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Callout, Legend, Player, RichText, useStepper, useWidth, VIZ, r2 } from '@/widgets/kit';
import { GRAPHS, evalPath, type Rule, type Mode, type Edge } from './lib';

/*
  Interactivo 1 de m10-l17: el punto fijo de T_P.
  Pregunta: ¿qué hace exactamente la evaluación ascendente de un programa Datalog, y qué ahorra la seminaive?
  Datos: evalPath (lib.ts) aplica T_P al programa path(X,Y) :- edge(X,Y). path(X,Z) :- <cuerpo recursivo>.
  sobre los tres grafos de la celda «T_P desde cero»; los recuentos coinciden con lo que imprime esa celda.
  El lector avanza aplicación a aplicación: el grafo muestra en color los hechos path nuevos (como arcos) y la
  matriz path(X, Y) se va llenando, con el número de la aplicación que derivó cada hecho. Con seminaive se
  enmarcan las filas del delta, lo único que se combina. Debajo, los joins de cada aplicación en los dos modos.
*/

const NEW = VIZ(5);
const OLD = VIZ(1);
const DELTA = VIZ(2);

export default function TpFixpoint({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [g, setG] = useState<keyof typeof GRAPHS>('ciclo');
  const [rule, setRule] = useState<Rule>('lineal');
  const [mode, setMode] = useState<Mode>('seminaive');
  const [ref, width] = useWidth<HTMLDivElement>(640, 280);
  const graph = GRAPHS[g];

  const naive = useMemo(() => evalPath(graph.edges, rule, 'ingenua'), [graph, rule]);
  const semi = useMemo(() => evalPath(graph.edges, rule, 'seminaive'), [graph, rule]);
  const iters = mode === 'ingenua' ? naive : semi;
  const stepper = useStepper(iters.length + 1, { interval: 1100 });
  const s = Math.min(stepper.step, iters.length);
  const { setStep } = stepper;
  // estado inicial: la cuarta aplicación, con hechos ya conocidos, un delta y barras que comparar
  useEffect(() => setStep(4), [setStep]);

  const reset = () => {
    setG('ciclo');
    setRule('lineal');
    setMode('seminaive');
    setStep(4);
  };

  // de qué aplicación sale cada hecho
  const born = useMemo(() => {
    const m = new Map<string, number>();
    iters.forEach((it, i) => it.fresh.forEach(([a, b]) => m.set(`${a},${b}`, i + 1)));
    return m;
  }, [iters]);
  const cur = s > 0 ? iters[s - 1] : null;
  const fresh: Edge[] = cur?.fresh ?? [];
  const deltaRows = new Set((cur?.deltaUsed ?? []).map(([a, b]) => `${a},${b}`));
  const total = cur?.total ?? 0;
  const cumNaive = naive.slice(0, s).reduce((acc, it) => acc + it.joins, 0);
  const cumSemi = semi.slice(0, s).reduce((acc, it) => acc + it.joins, 0);
  const allNaive = naive.reduce((acc, it) => acc + it.joins, 0);
  const allSemi = semi.reduce((acc, it) => acc + it.joins, 0);
  const atEnd = s === iters.length;
  const productive = iters.length - 1; // la última aplicación solo confirma el punto fijo

  const narrow = width < 560;
  const panelW = narrow ? width : Math.floor((width - 16) / 2);
  const gh = narrow ? 190 : 230;
  const pad = 18;
  const P = (i: number): [number, number] => [r2(pad + graph.pos[i][0] * (panelW - 2 * pad)), r2(pad + graph.pos[i][1] * (gh - 2 * pad))];
  const R = narrow ? 10 : 12;

  const arc = (a: number, b: number, bend: number) => {
    const [x1, y1] = P(a);
    const [x2, y2] = P(b);
    if (a === b) {
      return `M${r2(x1 - 5)},${r2(y1 - R)} C${r2(x1 - 26)},${r2(y1 - 46)} ${r2(x1 + 26)},${r2(y1 - 46)} ${r2(x1 + 5)},${r2(y1 - R)}`;
    }
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    const cx = mx - (dy / L) * bend;
    const cy = my + (dx / L) * bend;
    // recorta los extremos al borde de los círculos
    const t1x = cx - x1;
    const t1y = cy - y1;
    const l1 = Math.hypot(t1x, t1y) || 1;
    const t2x = cx - x2;
    const t2y = cy - y2;
    const l2 = Math.hypot(t2x, t2y) || 1;
    return `M${r2(x1 + (t1x / l1) * R)},${r2(y1 + (t1y / l1) * R)} Q${r2(cx)},${r2(cy)} ${r2(x2 + (t2x / l2) * (R + 3))},${r2(y2 + (t2y / l2) * (R + 3))}`;
  };

  // matriz path(X, Y)
  const n = graph.n;
  const cell = Math.max(14, Math.min(26, Math.floor((panelW - 30) / n)));
  const G0 = 34; // margen de las etiquetas de fila
  const mw = G0 + n * cell;
  const mh = 20 + n * cell;

  // barras de joins
  const bh = 110;
  const maxJ = Math.max(1, ...naive.map((it) => it.joins), ...semi.map((it) => it.joins));
  const nb = Math.max(naive.length, semi.length);
  const slot = (width - 40) / nb;
  const bw = Math.min(18, slot / 2.6);

  const label = (k: number) => (k === 0 ? (en ? 'empty path' : 'path vacío') : (en ? `application ${k} of ${iters.length}` : `aplicación ${k} de ${iters.length}`));

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Advance step by step. Compare how many joins each mode performs and in which application each path(X, Y) fact appears.' : 'Avanza paso a paso. Compara cuántos joins hace cada modo y en qué aplicación aparece cada hecho path(X, Y).'}
      controls={
        <>
          <Player locale={locale} stepper={stepper} label={label} />
          <Segmented
            label={en ? 'Graph' : 'Grafo'}
            value={g}
            options={Object.entries(GRAPHS).map(([k, v]) => ({ value: k, label: en ? ({ cadena: 'Chain', ciclo: 'Cycle and tail', arbol: 'Tree' } as Record<string, string>)[k] : v.label }))}
            onChange={(v) => {
              setG(v);
              stepper.reset();
            }}
          />
          <Segmented
            label={en ? 'Recursive rule' : 'Regla recursiva'}
            value={rule}
            options={[
              { value: 'lineal', label: 'path(X,Y), edge(Y,Z)' },
              { value: 'nolineal', label: 'path(X,Y), path(Y,Z)' },
            ]}
            onChange={(v) => {
              setRule(v);
              stepper.reset();
            }}
          />
          <Segmented
            label={en ? 'Evaluation' : 'Evaluación'}
            value={mode}
            options={[
              { value: 'ingenua', label: en ? 'Naive' : 'Ingenua' },
              { value: 'seminaive', label: 'Seminaive' },
            ]}
            onChange={setMode}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Path facts' : 'Hechos path'} value={String(total)} />
          <Readout label={en ? 'New in this application' : 'Nuevos en esta aplicación'} value={cur ? String(fresh.length) : (en ? 'not applied' : 'sin aplicar')} color={NEW} emphasis />
          <Readout label={en ? 'Joins in this application' : 'Joins de esta aplicación'} value={cur ? String(cur.joins) : (en ? 'not applied' : 'sin aplicar')} />
          <Readout label={en ? 'Of these, repeats of known facts' : 'De ellos, repiten un hecho conocido'} value={cur ? String(cur.redundant) : (en ? 'not applied' : 'sin aplicar')} />
          <Readout label={en ? 'Cumulative joins: naive · seminaive' : 'Joins acumulados: ingenua · seminaive'} value={`${cumNaive} · ${cumSemi}`} />
          <Callout tone={atEnd ? 'good' : 'info'}>
            {en ? (atEnd
              ? `Fixed point: application ${iters.length} adds nothing. ${productive} productive applications; ${allNaive} naive joins and ${allSemi} seminaive joins in total.`
              : s === 0
                ? 'Start with empty path. The first application can only use the base rule: copy edge into path.'
                : mode === 'ingenua'
                  ? 'Naive evaluation recombines all of path with the recursive rule: joins that repeat known facts are wasted work and increase each application.'
                  : 'Seminaive evaluation combines only the delta (outlined cells): each join uses at least one fact from the preceding application.') : atEnd
              ? `Punto fijo: la aplicación ${iters.length} no añade nada. ${productive} aplicaciones productivas; en total, ${allNaive} joins la ingenua y ${allSemi} la seminaive.`
              : s === 0
                ? 'Empieza con path vacío. La primera aplicación solo puede usar la regla base: copia edge en path.'
                : mode === 'ingenua'
                  ? 'La ingenua recombina todo path con la regla recursiva: los joins que repiten hechos conocidos son trabajo perdido, y crecen en cada aplicación.'
                  : 'La seminaive solo combina el delta (casillas enmarcadas): cada join usa al menos un hecho nuevo de la aplicación anterior.'}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
          <svg width={panelW} height={gh} viewBox={`0 0 ${panelW} ${gh}`} role="img" aria-label={en ? 'Edge graph with new path facts from the current application' : 'Grafo edge con los hechos path nuevos de la aplicación actual'} style={{ display: 'block' }}>
            <defs>
              <marker id="tp-e" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--ink-2)' }} />
              </marker>
              <marker id="tp-n" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L8,4 L0,8 z" style={{ fill: NEW }} />
              </marker>
            </defs>
            {fresh
              .filter(([a, b]) => !graph.edges.some(([x, y]) => x === a && y === b))
              .map(([a, b], i) => (
                <path key={`f${a}-${b}`} d={arc(a, b, 22 + (i % 3) * 9)} fill="none" markerEnd="url(#tp-n)" style={{ stroke: NEW, strokeWidth: 1.8, opacity: 0.85 }} />
              ))}
            {graph.edges.map(([a, b]) => {
              const isNew = fresh.some(([x, y]) => x === a && y === b);
              return <path key={`e${a}-${b}`} d={arc(a, b, 0)} fill="none" markerEnd={`url(#${isNew ? 'tp-n' : 'tp-e'})`} style={{ stroke: isNew ? NEW : 'var(--ink-2)', strokeWidth: isNew ? 2.4 : 1.4 }} />;
            })}
            {Array.from({ length: n }, (_, i) => {
              const [x, y] = P(i);
              return (
                <g key={i}>
                  <circle cx={x} cy={y} r={R} style={{ fill: 'var(--viz-surface)', stroke: 'var(--ink-2)', strokeWidth: 1.5 }} />
                  <text x={x} y={r2(y + 4)} textAnchor="middle" style={{ font: `600 ${narrow ? 10.5 : 12}px var(--font-sans)`, fill: 'var(--ink)' }}>
                    {i}
                  </text>
                </g>
              );
            })}
          </svg>
          <div style={{ minWidth: 0, display: 'flex', justifyContent: 'center' }}>
            <svg width={mw} height={mh} viewBox={`0 0 ${mw} ${mh}`} role="img" aria-label={en ? 'Matrix of path(X, Y) facts and the T_P application that derived each' : 'Matriz de hechos path(X, Y) con la aplicación de T_P que derivó cada uno'} style={{ display: 'block' }}>
              <text x={2} y={14} style={{ font: '10px var(--font-sans)', fill: 'var(--viz-text)' }}>
                X \ Y
              </text>
              {Array.from({ length: n }, (_, j) => (
                <text key={`c${j}`} x={r2(G0 + (j + 0.5) * cell)} y={14} textAnchor="middle" style={{ font: '10.5px var(--font-mono)', fill: 'var(--viz-text)' }}>
                  {j}
                </text>
              ))}
              {Array.from({ length: n }, (_, i) => (
                <g key={`r${i}`}>
                  <text x={r2(G0 - 10)} y={r2(20 + (i + 0.5) * cell + 4)} textAnchor="middle" style={{ font: '10.5px var(--font-mono)', fill: 'var(--viz-text)' }}>
                    {i}
                  </text>
                  {Array.from({ length: n }, (_, j) => {
                    const k = born.get(`${i},${j}`);
                    const known = k !== undefined && k <= s;
                    const isNew = k !== undefined && k === s;
                    const inDelta = deltaRows.has(`${i},${j}`);
                    const x = r2(G0 + j * cell);
                    const y = r2(20 + i * cell);
                    return (
                      <g key={j}>
                        <rect
                          x={r2(x + 1)}
                          y={r2(y + 1)}
                          width={cell - 2}
                          height={cell - 2}
                          rx={3}
                          style={{
                            fill: isNew ? NEW : known ? OLD : 'var(--viz-grid)',
                            opacity: isNew ? 0.9 : known ? 0.32 : 0.35,
                          }}
                        />
                        {inDelta && <rect x={r2(x + 1.5)} y={r2(y + 1.5)} width={cell - 3} height={cell - 3} rx={3} fill="none" style={{ stroke: DELTA, strokeWidth: 2.2 }} />}
                        {known && cell >= 16 && (
                          <text x={r2(x + cell / 2)} y={r2(y + cell / 2 + 3.5)} textAnchor="middle" style={{ font: `600 ${cell >= 22 ? 10.5 : 9}px var(--font-sans)`, fill: isNew ? 'var(--viz-surface)' : 'var(--ink)' }}>
                            {k}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              ))}
            </svg>
          </div>
        </div>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.6rem 0 0.15rem 0.2rem' }}>
          <RichText text={en ? 'Joins in each application of $T_P$ (gray: naive; orange: seminaive)' : 'Joins en cada aplicación de $T_P$ (gris: ingenua; naranja: seminaive)'} />
        </div>
        <svg width={width} height={bh + 22} viewBox={`0 0 ${width} ${bh + 22}`} role="img" aria-label={en ? 'Joins per application in naive and seminaive evaluation' : 'Joins por aplicación en evaluación ingenua y seminaive'} style={{ display: 'block' }}>
          <line x1={30} x2={width - 4} y1={bh} y2={bh} style={{ stroke: 'var(--viz-axis)', strokeWidth: 1 }} />
          {Array.from({ length: nb }, (_, i) => {
            const cx = 34 + (i + 0.5) * slot;
            const a = naive[i]?.joins ?? 0;
            const b = semi[i]?.joins ?? 0;
            const ha = r2((a / maxJ) * (bh - 16));
            const hb = r2((b / maxJ) * (bh - 16));
            const active = i + 1 === s;
            return (
              <g key={i} style={{ opacity: s === 0 || i + 1 <= s ? 1 : 0.35 }}>
                <rect x={r2(cx - bw - 1)} y={r2(bh - ha)} width={r2(bw)} height={ha} style={{ fill: 'var(--ink-3)', opacity: mode === 'ingenua' ? 0.9 : 0.5 }} />
                <rect x={r2(cx + 1)} y={r2(bh - hb)} width={r2(bw)} height={hb} style={{ fill: DELTA, opacity: mode === 'seminaive' ? 0.95 : 0.55 }} />
                {!narrow && a > 0 && (
                  <text x={r2(cx - bw / 2 - 1)} y={r2(bh - ha - 3)} textAnchor="middle" style={{ font: '9.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                    {a}
                  </text>
                )}
                {!narrow && b > 0 && (
                  <text x={r2(cx + bw / 2 + 1)} y={r2(bh - hb - 3)} textAnchor="middle" style={{ font: '9.5px var(--font-sans)', fill: 'var(--viz-text)' }}>
                    {b}
                  </text>
                )}
                <text x={r2(cx)} y={bh + 14} textAnchor="middle" style={{ font: `${active ? 700 : 400} 10.5px var(--font-sans)`, fill: active ? 'var(--ink)' : 'var(--viz-text)' }}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: 4 }}>
          <Legend
            items={[
              { label: en ? 'new path fact in this application' : 'hecho path nuevo en esta aplicación', color: NEW, kind: 'area' },
              { label: en ? 'known fact (number: application that derived it)' : 'hecho ya conocido (número: aplicación que lo derivó)', color: OLD, kind: 'area' },
              { label: en ? 'delta fact, the only input combined by seminaive' : 'hecho del delta, lo único que combina la seminaive', color: DELTA, kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
