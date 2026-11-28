import { useMemo, useRef, useState } from 'react';
import { Widget, Button, Readout, Callout, Legend, Toggle, useWidth, VIZ, r2 } from '@/widgets/kit';
import { EXAMPLE, EXAMPLE_DECISIONS, runDecisions, litName, clauseText, SUB } from './lib';

/*
  Interactivo 1 de m10-l12: corta el grafo de implicaciones.
  Pregunta: de todas las cláusulas que se pueden aprender de un conflicto, ¿cuál conviene?
  El grafo sale de propagar las cuatro decisiones del ejemplo (lib.ts, runDecisions, la misma regla que la primera celda).
  Filas: niveles de decisión; columnas: posición en el trail. El lector arrastra un corte vertical por la fila del
  nivel actual (cada posición del corte es un paso de la cadena de resoluciones) o hace clic en los nodos para
  formar cualquier corte. La cláusula aprendida es la negación de los nodos del lado de las decisiones con una arista
  que cruza al lado del conflicto. Lecturas: cláusula, literales del nivel actual, LBD, nivel de salto y tipo de corte.
*/

const G = runDecisions(EXAMPLE, EXAMPLE_DECISIONS);
const TRAIL = G.trail;
const CONFLICT = G.conflict; // índice de C11
const KAPPA = 0; // el nodo de conflicto se identifica con la variable 0
const NCOL = TRAIL.length + 1;
const DL = 4; // nivel del conflicto
const L4 = TRAIL.filter((e) => e.level === DL);
const FIRST_L4 = L4[0].pos;

// aristas u → w: u aparece negado en la razón de w (o en la cláusula de conflicto, si w es κ)
type Edge = { from: number; to: number };
const EDGES: Edge[] = [];
TRAIL.forEach((e) => {
  if (e.reason < 0) return;
  for (const q of EXAMPLE[e.reason]) if (Math.abs(q) !== Math.abs(e.lit)) EDGES.push({ from: Math.abs(q), to: Math.abs(e.lit) });
});
for (const q of EXAMPLE[CONFLICT]) EDGES.push({ from: Math.abs(q), to: KAPPA });

// antepasados de κ: solo ellos pueden estar en el lado del conflicto
const ANCESTORS = (() => {
  const s = new Set<number>([KAPPA]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const e of EDGES) if (s.has(e.to) && !s.has(e.from)) {
      s.add(e.from);
      changed = true;
    }
  }
  return s;
})();
const isDecision = (v: number) => v !== KAPPA && G.byVar.get(v)!.reason < 0;
const levelOf = (v: number) => (v === KAPPA ? DL : G.byVar.get(v)!.level);
const colOf = (v: number) => (v === KAPPA ? NCOL - 1 : G.byVar.get(v)!.pos);

// UIP: nodos del nivel actual por los que pasa todo camino de la decisión a κ
const UIPS = (() => {
  const dec = L4[0].lit;
  const reach = (removed: number) => {
    const seen = new Set<number>([dec]);
    const stack = [dec];
    while (stack.length) {
      const u = stack.pop()!;
      for (const e of EDGES) if (e.from === u && e.to !== removed && !seen.has(e.to)) {
        seen.add(e.to);
        stack.push(e.to);
      }
    }
    return seen.has(KAPPA);
  };
  return L4.map((e) => Math.abs(e.lit)).filter((v) => v === dec || !reach(v));
})(); // en orden del trail: decisión, ..., 1-UIP
const UIP_NAME = new Map<number, string>();
UIPS.slice()
  .reverse()
  .forEach((v, i) => UIP_NAME.set(v, v === UIPS[0] ? 'UIP de la decisión' : i === 0 ? '1-UIP' : `${i + 1}.ª UIP`));

/** lado del conflicto para el corte vertical tras la posición g del nivel actual */
const verticalSide = (g: number) => new Set<number>([KAPPA, ...L4.filter((e) => e.pos >= FIRST_L4 + g && ANCESTORS.has(Math.abs(e.lit))).map((e) => Math.abs(e.lit))]);
const DECISION_SIDE = new Set<number>([KAPPA, ...TRAIL.filter((e) => e.reason >= 0 && ANCESTORS.has(Math.abs(e.lit))).map((e) => Math.abs(e.lit))]);

function analyse(side: Set<number>) {
  const frontier = new Set<number>();
  const crossing: Edge[] = [];
  for (const e of EDGES) if (side.has(e.to) && !side.has(e.from)) {
    frontier.add(e.from);
    crossing.push(e);
  }
  // todos los literales del ejemplo son verdaderos: la cláusula lleva sus negaciones
  const lits = [...frontier].sort((a, b) => colOf(b) - colOf(a)).map((v) => -v);
  const levels = lits.map((l) => levelOf(Math.abs(l)));
  const atDL = lits.filter((l) => levelOf(Math.abs(l)) === DL);
  const lbd = new Set(levels).size;
  const asserting = atDL.length === 1;
  const others = levels.filter((x) => x !== DL);
  const jump = asserting ? (others.length ? Math.max(...others) : 0) : null;
  const allDecisions = lits.every((l) => isDecision(Math.abs(l)));
  let kind: string;
  if (allDecisions) kind = 'cláusula de decisiones';
  else if (asserting) kind = UIP_NAME.get(Math.abs(atDL[0])) ?? 'UIP';
  else kind = 'no asertiva';
  return { frontier, crossing, lits, atDL, lbd, asserting, jump, kind, resolutions: side.size - 1 };
}

export default function ImplicationCut({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [side, setSide] = useState<Set<number>>(() => verticalSide(L4.length));
  const [gap, setGap] = useState<number | null>(L4.length);
  const [showUip, setShowUip] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(640, 300);
  const dragging = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const A = useMemo(() => analyse(side), [side]);
  const narrow = width < 520;
  const padL = narrow ? 30 : 58;
  const padR = 12;
  const colW = (width - padL - padR) / NCOL;
  const rowH = narrow ? 58 : 66;
  const top = 30;
  const H = top + DL * rowH - 6;
  const R = Math.min(narrow ? 11 : 15, colW * 0.42);
  const cx = (v: number) => r2(padL + (colOf(v) + 0.5) * colW);
  const cy = (v: number) => r2(top + (levelOf(v) - 0.5) * rowH);

  const setVertical = (g: number) => {
    const gg = Math.max(1, Math.min(L4.length, g));
    setGap(gg);
    setSide(verticalSide(gg));
    setMsg(null);
  };
  const gapFromX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return gap ?? L4.length;
    const x = clientX - svg.getBoundingClientRect().left;
    return Math.round((x - padL) / colW - FIRST_L4);
  };
  const toggle = (v: number) => {
    if (v === KAPPA) return;
    if (isDecision(v)) {
      setMsg(en ? `${litName(v)} is a decision, not implied by anything, so it cannot be on the conflict side.` : `${litName(v)} es una decisión: no está implicada por nada, así que no puede estar en el lado del conflicto.`);
      return;
    }
    if (!ANCESTORS.has(v)) {
      setMsg(en ? `${litName(v)} does not lead to the conflict: no cut needs it.` : `${litName(v)} no lleva al conflicto: ningún corte la necesita.`);
      return;
    }
    const s = new Set(side);
    if (s.has(v)) s.delete(v);
    else s.add(v);
    setSide(s);
    setGap(null);
    setMsg(null);
  };
  const reset = () => {
    setVertical(L4.length);
    setShowUip(false);
  };

  // trazado de aristas
  const edgePath = (e: Edge) => {
    const x1 = cx(e.from);
    const y1 = cy(e.from);
    const x2 = cx(e.to);
    const y2 = cy(e.to);
    const lf = levelOf(e.from);
    const lt = levelOf(e.to);
    if (lf === lt) {
      const span = colOf(e.to) - colOf(e.from);
      if (span <= 1) return `M${r2(x1 + R)},${y1} L${r2(x2 - R - 3)},${y2}`;
      const h = Math.min(rowH * 0.42, 10 + span * 6);
      const up = e.to !== KAPPA && span % 2 === 0 ? -1 : 1;
      const yb = r2(y1 + up * h);
      return `M${r2(x1 + R * 0.5)},${r2(y1 + up * R * 0.85)} C${r2(x1 + colW * 0.4)},${yb} ${r2(x2 - colW * 0.4)},${yb} ${r2(x2 - R * 0.5)},${r2(y2 + up * (R + 3))}`;
    }
    // de un nivel anterior: baja a un carril bajo su fila, va a la derecha y baja hasta el nodo
    const lane = r2(y1 + rowH * 0.36 + (colOf(e.from) % 2) * 4);
    return `M${x1},${r2(y1 + R)} L${x1},${r2(lane - 6)} Q${x1},${lane} ${r2(x1 + 6)},${lane} L${r2(x2 - 6)},${lane} Q${x2},${lane} ${x2},${r2(lane + 6)} L${x2},${r2(y2 - R - 3)}`;
  };

  const tone = A.asserting ? 'good' : 'warn';
  const cutX = gap !== null ? r2(padL + (FIRST_L4 + gap) * colW) : null;
  const red = VIZ(8);
  const res = VIZ(1);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Drag the cut along the level-4 row or click nodes to move them between sides.' : 'Arrastra el corte por la fila del nivel 4 o haz clic en los nodos para pasarlos de un lado a otro.'}
      controls={
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <Button onClick={() => setVertical(L4.length)}>{en ? 'Conflict clause' : 'La cláusula del conflicto'}</Button>
            <Button onClick={() => setVertical(gap === null ? L4.length - 1 : gap - 1)} disabled={gap !== null && gap <= 1}>
              {en ? 'One more node (one resolution)' : 'Un nodo más (una resolución)'}
            </Button>
            <Button
              onClick={() => {
                setSide(new Set(DECISION_SIDE));
                setGap(null);
                setMsg(null);
              }}
            >
              {en ? 'All decisions' : 'Todas las decisiones'}
            </Button>
          </div>
          <Toggle label={en ? 'Mark level-4 UIPs' : 'Marcar las UIP del nivel 4'} checked={showUip} onChange={setShowUip} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Learned clause' : 'Cláusula aprendida'} value={`(${clauseText(A.lits)})`} color={res} emphasis />
          <Readout label={en ? 'Literals · at level 4' : 'Literales · del nivel 4'} value={`${A.lits.length} · ${A.atDL.length}`} />
          <Readout label={en ? 'LBD (distinct levels)' : 'LBD (niveles distintos)'} value={String(A.lbd)} />
          <Readout label={en ? 'Backjump level' : 'Nivel de salto'} value={A.jump === null ? (en ? 'not asserting' : 'no es asertiva') : String(A.jump)} />
          <Readout label={en ? 'Resolutions from the conflict clause' : 'Resoluciones desde la del conflicto'} value={String(A.resolutions)} />
          <Callout tone={msg ? 'info' : tone}>
            {msg ??
              (A.asserting
                ? (en ? `Asserting, ${A.kind === 'UIP de la decisión' ? 'decision UIP' : A.kind === 'cláusula de decisiones' ? 'decision clause' : A.kind.replace('.ª UIP', '-UIP')}: after backjumping to level ${A.jump}, only ${litName(A.atDL[0])} remains unassigned, so the clause forces ${litName(-Math.abs(A.atDL[0]))}.` : `Asertiva, ${A.kind}: tras saltar al nivel ${A.jump} solo queda libre ${litName(A.atDL[0])}, así que la cláusula fuerza ${litName(-Math.abs(A.atDL[0]))}.`)
                : A.kind === 'cláusula de decisiones'
                  ? (en ? `Decision clause with ${A.atDL.length} level-4 literals.` : `Cláusula de decisiones con ${A.atDL.length} literales del nivel 4.`)
                  : (en ? `Not asserting: it has ${A.atDL.length} level-4 literals and would force nothing after backtracking.` : `No asertiva: tiene ${A.atDL.length} literales del nivel 4, y al volver atrás no forzaría nada.`))}
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          role="img"
          aria-label={en ? 'Example implication graph with a cut between decisions and conflict' : 'Grafo de implicaciones del ejemplo con un corte entre las decisiones y el conflicto'}
          style={{ display: 'block', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={(ev) => {
            if ((ev.target as Element).closest?.('[data-node]')) return;
            const y = ev.clientY - (svgRef.current?.getBoundingClientRect().top ?? 0);
            if (y > top + (DL - 1) * rowH - 4) {
              dragging.current = true;
              (ev.target as Element).setPointerCapture?.(ev.pointerId);
              if (gap !== null) setVertical(gapFromX(ev.clientX));
            }
          }}
          onPointerMove={(ev) => {
            if (dragging.current) setVertical(gapFromX(ev.clientX));
          }}
          onPointerUp={() => {
            dragging.current = false;
          }}
        >
          <defs>
            <marker id="ic-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--ink-3)' }} />
            </marker>
            <marker id="ic-arrow-x" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" style={{ fill: res }} />
            </marker>
          </defs>
          {/* filas de niveles */}
          {Array.from({ length: DL }, (_, i) => (
            <g key={i}>
              <rect x={0} y={r2(top + i * rowH)} width={width} height={rowH} style={{ fill: i % 2 ? 'transparent' : 'var(--viz-grid)', opacity: 0.35 }} />
              <text x={4} y={r2(top + (i + 0.5) * rowH + 4)} style={{ font: `600 ${narrow ? 10 : 11.5}px var(--font-sans)`, fill: 'var(--viz-text)' }}>
                {narrow ? `${en ? 'L' : 'N'}${i + 1}` : `${en ? 'level' : 'nivel'} ${i + 1}`}
              </text>
            </g>
          ))}
          {/* posiciones del trail */}
          <text x={padL} y={12} style={{ font: `${narrow ? 9.5 : 11}px var(--font-sans)`, fill: 'var(--viz-text)' }}>
            {en ? 'position in trail →' : 'posición en el trail →'}
          </text>
          {TRAIL.map((e) => (
            <text key={e.pos} x={r2(padL + (e.pos + 0.5) * colW)} y={25} textAnchor="middle" style={{ font: `${narrow ? 9 : 10.5}px var(--font-mono)`, fill: 'var(--ink-3)' }}>
              {e.pos}
            </text>
          ))}
          {/* lado del conflicto */}
          {[...side].map((v) => (
            <circle key={`s${v}`} cx={cx(v)} cy={cy(v)} r={r2(R + 5)} style={{ fill: red, opacity: 0.16 }} />
          ))}
          {/* aristas */}
          {EDGES.map((e, i) => {
            const cross = side.has(e.to) && !side.has(e.from);
            const dim = !ANCESTORS.has(e.to);
            return (
              <path
                key={i}
                d={edgePath(e)}
                fill="none"
                markerEnd={`url(#${cross ? 'ic-arrow-x' : 'ic-arrow'})`}
                style={{ stroke: cross ? res : 'var(--ink-3)', strokeWidth: cross ? 2.4 : 1.2, opacity: dim ? 0.35 : cross ? 1 : 0.75 }}
              />
            );
          })}
          {/* corte vertical */}
          {cutX !== null && (
            <g>
              <line x1={cutX} x2={cutX} y1={r2(top + (DL - 1) * rowH + 2)} y2={r2(H - 2)} style={{ stroke: red, strokeWidth: 2.5, strokeDasharray: '6 4' }} />
              <rect x={r2(cutX - 7)} y={r2(H - 18)} width={14} height={14} rx={3} style={{ fill: red, cursor: 'ew-resize' }} />
              <text x={r2(cutX - 5)} y={r2(H - 7)} textAnchor="end" display={narrow ? 'none' : undefined} style={{ font: `600 ${narrow ? 9.5 : 11}px var(--font-sans)`, fill: red }}>
                {en ? 'cut' : 'corte'}
              </text>
            </g>
          )}
          {/* nodos */}
          {TRAIL.map((e) => {
            const v = Math.abs(e.lit);
            const inSide = side.has(v);
            const front = A.frontier.has(v);
            const dec = e.reason < 0;
            const dim = !ANCESTORS.has(v);
            const uip = showUip && UIPS.includes(v);
            return (
              <g key={v} data-node="1" role="button" tabIndex={0} aria-label={en ? `Toggle ${litName(e.lit)} at level ${e.level}` : `Cambiar ${litName(e.lit)} en el nivel ${e.level}`} aria-pressed={inSide} onClick={() => toggle(v)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(v); } }} style={{ cursor: dec || dim ? 'not-allowed' : 'pointer', opacity: dim ? 0.45 : 1 }}>
                <circle
                  cx={cx(v)}
                  cy={cy(v)}
                  r={R}
                  style={{
                    fill: front ? `color-mix(in srgb, ${res} 22%, var(--viz-surface))` : 'var(--viz-surface)',
                    stroke: front ? res : inSide ? red : 'var(--ink-2)',
                    strokeWidth: front ? 2.6 : dec ? 2.2 : 1.3,
                  }}
                />
                {dec && <circle cx={cx(v)} cy={cy(v)} r={r2(R - 3)} style={{ fill: 'none', stroke: 'var(--ink-2)', strokeWidth: 1 }} />}
                <text x={cx(v)} y={r2(cy(v) + (narrow ? 3.5 : 4))} textAnchor="middle" style={{ font: `600 ${narrow ? 9.5 : 11.5}px var(--font-sans)`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {narrow ? `${v}` : `x${SUB(v)}`}
                </text>
                {uip && (
                  <text x={cx(v)} y={r2(cy(v) + R + (narrow ? 11 : 13))} textAnchor="middle" style={{ font: `700 ${narrow ? 8.5 : 10}px var(--font-sans)`, fill: VIZ(2), pointerEvents: 'none' }}>
                    {UIP_NAME.get(v) === '1-UIP' ? '1-UIP' : UIP_NAME.get(v) === 'UIP de la decisión' ? 'UIP' : en ? '2nd UIP' : '2.ª UIP'}
                  </text>
                )}
              </g>
            );
          })}
          {/* κ */}
          <g>
            <circle cx={cx(KAPPA)} cy={cy(KAPPA)} r={R} style={{ fill: `color-mix(in srgb, ${red} 30%, var(--viz-surface))`, stroke: red, strokeWidth: 2 }} />
            <text x={cx(KAPPA)} y={r2(cy(KAPPA) + 4.5)} textAnchor="middle" style={{ font: `700 ${narrow ? 11 : 13}px var(--font-sans)`, fill: 'var(--ink)' }}>
              κ
            </text>
          </g>
        </svg>
        <div style={{ marginTop: 6 }}>
          <Legend
            items={[
              { label: en ? 'conflict side' : 'lado del conflicto', color: red, kind: 'area' },
              { label: en ? 'clause literals and edges crossing the cut' : 'literales de la cláusula y aristas que cruzan el corte', color: res, kind: 'line' },
              { label: en ? 'decision (double outline)' : 'decisión (doble borde)', color: 'var(--ink-2)', kind: 'dot' },
              { label: en ? 'does not lead to conflict' : 'no lleva al conflicto', color: 'var(--ink-3)', kind: 'dash' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
