import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Select, Toggle, Button, Readout, Legend, Callout, RichText, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { type Formula, HAM_PRESETS, hamGraph, hamCycle, hamCycleCount, hamV, hamC, satAssignments, formulaTex, litLabel, sub, px } from './lib';

/*
  Interactivo 4 de m08-l28: la escalera de la reducción de 3-SAT a ciclo hamiltoniano dirigido.
  Pregunta: ¿cómo se traduce «variable» a una elección de camino y «cláusula» a un vértice que hay que visitar?
  Cada variable es una fila de vértices que el ciclo recorre de izquierda a derecha (verdadera) o de derecha a izquierda
  (falsa). Cada cláusula es un vértice fuera de las filas, que solo se alcanza con un desvío desde una fila recorrida en
  el sentido que hace verdadero uno de sus literales. El lector fija la asignación y el interactivo dibuja el ciclo.
*/

type Pre = 'tres' | 'dos' | 'unsat';

export default function HamiltonianLadder({ locale = 'es' }: { locale?: Locale }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const [pre, setPre] = useState<Pre>('tres');
  const [a, setA] = useState<boolean[]>([true, true, false]);
  const [showAll, setShowAll] = useState(true);
  const [wrapRef, W] = useWidth<HTMLDivElement>(620, 280);
  const narrow = useNarrow();

  const f: Formula = HAM_PRESETS[pre].f;
  const g = useMemo(() => hamGraph(f), [pre]);
  const asg = a.slice(0, f.n);
  const cyc = useMemo(() => hamCycle(f, asg), [pre, asg.join('')]);
  const sols = useMemo(() => satAssignments(f), [pre]);
  const total = useMemo(() => hamCycleCount(f), [pre]);

  const load = (p: Pre) => {
    setPre(p);
    setA([true, true, false]);
  };

  // ---------- geometría ----------
  const xl = 26;
  const xr = W - 26;
  const dxk = (xr - xl) / (g.L - 1);
  const r = Math.max(3.2, Math.min(7.5, dxk * 0.3));
  const top = 58;
  const rowGap = narrow ? 42 : 50;
  const yRow = (i: number) => top + (i - 1) * rowGap;
  const yC = top + (g.n - 1) * rowGap + 58;
  const yT = yC + 46;
  const H = yT + 24;
  const pos = (v: number): [number, number] => {
    if (v === 0) return [px(W / 2), 18];
    if (v === 1) return [px(W / 2), yT];
    const base = v - 2;
    if (base < g.n * g.L) {
      const i = Math.floor(base / g.L) + 1;
      const k = base % g.L;
      return [px(xl + k * dxk), yRow(i)];
    }
    const j = base - g.n * g.L;
    return [px(xl + (3 * (j + 1) - 0.5) * dxk), yC];
  };

  // arcos del grafo para dibujar el fondo
  const bg: { u: number; v: number; kind: 'row' | 'cl' | 'link'; i: number }[] = [];
  for (let i = 1; i <= g.n; i++) for (let k = 0; k < g.L - 1; k++) bg.push({ u: hamV(g, i, k), v: hamV(g, i, k + 1), kind: 'row', i });
  f.clauses.forEach((c, j) => {
    for (const l of c) {
      const i = Math.abs(l);
      bg.push({ u: hamV(g, i, 3 * (j + 1) - 1), v: hamC(g, j), kind: 'cl', i });
      bg.push({ u: hamC(g, j), v: hamV(g, i, 3 * (j + 1)), kind: 'cl', i });
    }
  });
  const ends = (i: number) => [hamV(g, i, 0), hamV(g, i, g.L - 1)];
  for (const e of ends(1)) bg.push({ u: 0, v: e, kind: 'link', i: 0 });
  for (let i = 1; i < g.n; i++) for (const p of ends(i)) for (const q of ends(i + 1)) bg.push({ u: p, v: q, kind: 'link', i: 0 });
  for (const e of ends(g.n)) bg.push({ u: e, v: 1, kind: 'link', i: 0 });

  // aristas del ciclo
  const path: [number, number][] = [];
  if (cyc.order) for (let k = 0; k < cyc.order.length; k++) path.push([cyc.order[k], cyc.order[(k + 1) % cyc.order.length]]);
  const inPath = new Set(path.map(([u, v]) => `${u}-${v}`));
  const visited = (v: number) => (cyc.order ? true : !(v >= 2 + g.n * g.L && cyc.missed.includes(v - 2 - g.n * g.L)));

  const rowColor = (i: number) => VIZ(i === 1 ? 1 : i === 2 ? 3 : 7);
  const closing = (() => {
    const [tx, ty] = pos(1);
    const [sx, sy] = pos(0);
    // por fuera de las filas: a la derecha, arriba y de vuelta a s
    const xo = px(W - 8);
    return `M ${tx} ${ty} H ${xo} V ${sy} H ${sx}`;
  })();

  // ---------- texto ----------
  let tone: 'info' | 'good' | 'warn' = 'info';
  let text = '';
  const nameOf = (i: number) => `x${sub(i)}`;
  if (cyc.order) {
    tone = 'good';
    const parts = cyc.via.map((i, j) => {
      const val = asg[i - 1];
      return `$C_${j + 1}$ ${tr('por', 'via')} ${val ? nameOf(i) : '¬' + nameOf(i)}`;
    });
    text = locale === 'en' ? `Complete Hamiltonian cycle: it visits all ${g.V} vertices exactly once. Each row is traversed in the direction of its variable and clauses are visited by detours (${parts.join(', ')}).` : `Ciclo hamiltoniano completo: pasa por los ${g.V} vértices una sola vez. Cada fila se recorre en el sentido de su variable y las cláusulas se visitan con desvíos (${parts.join(', ')}).`;
  } else {
    tone = 'warn';
    const ms = cyc.missed.map((j) => `$C_${j + 1}$`).join(tr(' y ', ' and '));
    text = locale === 'en' ? `${ms} ${cyc.missed.length > 1 ? 'remain' : 'remains'} unvisited: no literal in ${cyc.missed.length > 1 ? 'those clauses is' : 'that clause is'} true under this assignment, and every detour to ${cyc.missed.length > 1 ? 'them requires' : 'it requires'} traversing its row in the opposite direction. No cycle uses these directions.` : `${ms} ${cyc.missed.length > 1 ? 'quedan' : 'queda'} sin visitar: ningún literal de ${cyc.missed.length > 1 ? 'esas cláusulas' : 'esa cláusula'} es verdadero con esta asignación, y cada desvío que llega a ${cyc.missed.length > 1 ? 'ellas' : 'ella'} exige recorrer su fila en el sentido contrario. No hay ciclo con estos sentidos.`;
  }

  return (
    <Widget locale={locale}
      layout="bottom"
      onReset={() => {
        load('tres');
        setShowAll(true);
      }}
      hint={tr("Pulsa el nombre de una fila (o el interruptor) para cambiar el sentido en que se recorre: izquierda a derecha es «verdadera». Un ciclo hamiltoniano existe cuando cada cláusula tiene un desvío disponible.", "Select a row name (or its switch) to reverse its traversal direction: left to right is “true”. A Hamiltonian cycle exists when each clause has an available detour.")}
      controls={
        <>
          <Select<Pre>
            label={tr("Fórmula", "Formula")}
            value={pre}
            onChange={load}
            options={(Object.keys(HAM_PRESETS) as Pre[]).map((k) => ({ value: k, label: locale === 'en' ? ({ tres: 'Three variables, three clauses', dos: 'Two variables, two clauses', unsat: 'Unsatisfiable (two variables)' })[k] : HAM_PRESETS[k].label }))}
          />
          <div style={{ display: 'grid', gap: '0.15rem' }}>
            {Array.from({ length: f.n }, (_, i) => (
              <Toggle key={i} label={`x${sub(i + 1)} ${tr('verdadera (fila hacia la derecha)', 'true (row points right)')}`} checked={!!a[i]} onChange={(v) => setA(a.map((x, k) => (k === i ? v : x)))} color={rowColor(i + 1)} />
            ))}
          </div>
          <Toggle label={tr("Mostrar todos los arcos", "Show all arcs")} checked={showAll} onChange={setShowAll} />
          <Button
            variant="primary"
            disabled={!sols.length}
            onClick={() => sols.length && setA([...sols[0], ...a.slice(f.n)])}
          >
            {tr('Poner una asignación que satisface', 'Load a satisfying assignment')}
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Fórmula", "Formula")} value={formulaTex(f)} tex />
          <Readout label={tr("Vértices", "Vertices")} value={`n(3m + 3) + m + 2 = ${g.V}`} />
          <Readout label={tr("Arcos", "Arcs")} value={`${g.arcs}`} />
          <Readout label={tr("Ciclo con esta asignación", "Cycle with this assignment")} value={cyc.order ? tr('sí', 'yes') : locale === 'en' ? `no (${cyc.missed.length} missing)` : `no (faltan ${cyc.missed.length})`} color={cyc.order ? VIZ(3) : VIZ(8)} emphasis />
          <Readout label={tr("Asignaciones que satisfacen", "Satisfying assignments")} value={`${sols.length} ${tr('de', 'of')} ${1 << f.n}`} color={VIZ(3)} />
          <Readout label={tr("Ciclos hamiltonianos en total", "Total Hamiltonian cycles")} value={`${total}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={tr("Escalera de la reducción de 3-SAT a ciclo hamiltoniano: una fila por variable, un vértice por cláusula, origen s y destino t", "Ladder for the reduction from 3-SAT to Hamiltonian cycle: one row per variable, one vertex per clause, source s and destination t")} style={{ display: 'block', maxWidth: '100%' }}>
          {/* fondo: todos los arcos */}
          {showAll &&
            bg.map((e, idx) => {
              const [x1, y1] = pos(e.u);
              const [x2, y2] = pos(e.v);
              const on = inPath.has(`${e.u}-${e.v}`) || inPath.has(`${e.v}-${e.u}`);
              if (on) return null;
              return <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke={e.kind === 'cl' ? rowColor(e.i) : 'var(--ink-3)'} strokeWidth={e.kind === 'row' ? 1.2 : 1} opacity={e.kind === 'row' ? 0.5 : e.kind === 'cl' ? 0.32 : 0.14} />;
            })}
          {showAll && <path d={closing} fill="none" stroke="var(--ink-3)" strokeWidth={1} opacity={0.2} />}
          {/* ciclo */}
          {path.map(([u, v], idx) => {
            const [x1, y1] = pos(u);
            const [x2, y2] = pos(v);
            const isClose = u === 1 && v === 0;
            const rowI = u >= 2 && u < 2 + g.n * g.L ? Math.floor((u - 2) / g.L) + 1 : 0;
            const col = rowI ? rowColor(rowI) : 'var(--ink-2)';
            return isClose ? (
              <path key={idx} d={closing} fill="none" stroke="var(--ink-2)" strokeWidth={2.6} />
            ) : (
              <line key={idx} x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={3} strokeLinecap="round" />
            );
          })}
          {/* flechas de sentido de cada fila */}
          {Array.from({ length: g.n }, (_, i0) => {
            const i = i0 + 1;
            const ltr = !!asg[i0];
            const y = yRow(i);
            return (
              <g key={`dir${i}`}>
                {[0.22, 0.5, 0.78].map((fr, q) => {
                  const x = xl + fr * (xr - xl);
                  const s = ltr ? 1 : -1;
                  return <path key={q} d={`M ${px(x - 5 * s)} ${y - 6} L ${px(x + 4 * s)} ${y} L ${px(x - 5 * s)} ${y + 6}`} fill="none" stroke={rowColor(i)} strokeWidth={2} opacity={0.0 + 0.9} />;
                })}
              </g>
            );
          })}
          {/* vértices de las filas */}
          {Array.from({ length: g.n }, (_, i0) =>
            Array.from({ length: g.L }, (_, k) => {
              const [x, y] = pos(hamV(g, i0 + 1, k));
              const paired = k >= 2 && (k - 2) % 3 <= 1 && k <= 3 * g.m;
              return <circle key={`v${i0}-${k}`} cx={x} cy={y} r={r} fill={paired ? `color-mix(in srgb, ${rowColor(i0 + 1)} 30%, var(--viz-surface))` : 'var(--viz-surface)'} stroke={rowColor(i0 + 1)} strokeWidth={1.4} />;
            }),
          )}
          {/* etiquetas de fila, pulsables */}
          {Array.from({ length: g.n }, (_, i0) => {
            const i = i0 + 1;
            const y = yRow(i);
            return (
              <g
                key={`lab${i}`}
                onClick={() => setA(a.map((x, k) => (k === i0 ? !x : x)))}
                role="button"
                tabIndex={0}
                aria-label={`${tr('Fila de', 'Row of')} ${nameOf(i)}: ${asg[i0] ? tr('verdadera', 'true') : tr('falsa', 'false')}. ${tr('Pulsa para cambiar el sentido', 'Select to reverse direction')}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setA(a.map((x, k) => (k === i0 ? !x : x)));
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                <rect x={xl - 4} y={y - 28} width={narrow ? 58 : 70} height={20} rx={6} fill="var(--viz-surface)" stroke={rowColor(i)} strokeWidth={1.4} />
                <text x={xl + (narrow ? 25 : 31)} y={y - 18} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 10.5 : 11.5}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {`${nameOf(i)} = ${asg[i0] ? tr('V →', 'T →') : 'F ←'}`}
                </text>
              </g>
            );
          })}
          {/* s y t */}
          {[0, 1].map((v) => {
            const [x, y] = pos(v);
            return (
              <g key={`st${v}`}>
                <circle cx={x} cy={y} r={11} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={2} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: '700 12px var(--font-sans)', fill: 'var(--ink)' }}>
                  {v === 0 ? 's' : 't'}
                </text>
              </g>
            );
          })}
          {/* vértices de cláusula */}
          {f.clauses.map((c, j) => {
            const [x, y] = pos(hamC(g, j));
            const ok = visited(hamC(g, j));
            const i = cyc.via[j];
            return (
              <g key={`c${j}`}>
                <circle cx={x} cy={y} r={narrow ? 10 : 12} fill={ok ? 'var(--viz-surface)' : `color-mix(in srgb, ${VIZ(8)} 22%, var(--viz-surface))`} stroke={ok ? 'var(--ink-2)' : VIZ(8)} strokeWidth={ok ? 2 : 2.8} />
                <text x={x} y={y} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 9.5 : 11}px var(--font-sans)`, fill: 'var(--ink)' }}>
                  {`C${sub(j + 1)}`}
                </text>
                <text x={x} y={px(y + (narrow ? 22 : 24))} textAnchor="middle" style={{ font: `600 ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: ok ? 'var(--ink-3)' : 'var(--danger-ink)' }}>
                  {ok && i > 0 ? `${tr('por', 'via')} ${litLabel(asg[i - 1] ? i : -i)}` : tr('sin visitar', 'unvisited')}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: tr("ciclo inducido (trazo grueso, del color de cada fila)", "induced cycle (thick line, colored by row)"), color: VIZ(1), kind: 'line' },
            { label: tr("arcos no usados (trazo fino)", "unused arcs (thin line)"), color: 'var(--ink-3)', kind: 'line' },
            { label: tr("cláusula sin visitar", "unvisited clause"), color: VIZ(8), kind: 'dot' },
          ]}
        />
      </div>
      <div style={{ marginTop: '0.4rem' }}>
        <Callout tone={tone}>
          <RichText text={text} />
        </Callout>
      </div>
    </Widget>
  );
}
