import { useRef, useState, type CSSProperties } from 'react';
import { Widget, Button, Readout, Callout, Legend, useNarrow, VIZ } from '@/widgets/kit';
import { WatchEngine, type Visit } from './lib';

/*
  Interactivo 3 de m10-l11: literales vigilados.
  Pregunta: ¿cuántas cláusulas hay que mirar al asignar un literal, y cuántas al deshacer?
  Ocho cláusulas sobre x₁..x₆ con dos posiciones vigiladas cada una. El lector decide literales y deshace niveles; el
  motor (lib.ts, WatchEngine) solo visita las cláusulas que vigilan el literal que se acaba de falsificar, mueve sus
  vigilancias y propaga. En paralelo se cuenta lo que costaría el esquema de contadores por cláusula, que visita todas
  las apariciones de cada variable al asignarla y otra vez al desasignarla.
*/

const N = 6;
const FORMULA = [
  [-1, 2, 3, 4],
  [-1, -2, 5],
  [-2, -5, 6],
  [1, 3, 5, 6],
  [-3, -4, -6],
  [-5, -6, 3, 4],
  [2, -4, 5, -6],
  [-2, -3, 4, -6],
];
const SUB = ['₀', '₁', '₂', '₃', '₄', '₅', '₆'];
const litName = (l: number) => `${l < 0 ? '¬' : ''}x${SUB[Math.abs(l)]}`;
const OUT_COLOR: Record<Visit['outcome'], string> = { satisfecha: 'var(--ink-3)', mueve: VIZ(1), unitaria: VIZ(2), conflicto: VIZ(8) };
const OUT_TEXT: Record<Visit['outcome'], string> = {
  satisfecha: 'el otro vigilado es verdadero: no hace nada',
  mueve: 'mueve la vigilancia',
  unitaria: 'no hay sustituto: propaga',
  conflicto: 'no hay sustituto y el otro es falso: conflicto',
};

interface Tally {
  wl: number;
  counters: number;
  moves: number;
  lastUndo: number | null;
}

function fresh() {
  const e = new WatchEngine(N, FORMULA);
  const r = e.decide(1);
  return { e, visits: r.visits, tally: { wl: r.visits.length, counters: r.counterVisits, moves: r.visits.filter((v) => v.outcome === 'mueve').length, lastUndo: null } as Tally, last: 'Decides x₁ = 1.' };
}

export default function WatchedLiterals() {
  const init = useRef<ReturnType<typeof fresh> | null>(null);
  if (!init.current) init.current = fresh();
  const [eng, setEng] = useState(init.current.e);
  const [visits, setVisits] = useState<Visit[]>(init.current.visits);
  const [tally, setTally] = useState<Tally>(init.current.tally);
  const [last, setLast] = useState(init.current.last);
  const [, setTick] = useState(0);
  const narrow = useNarrow();
  const s = eng.s;

  const decide = (l: number) => {
    if (s.conflict >= 0 || s.val[Math.abs(l)] !== 0) return;
    const r = eng.decide(l);
    setVisits(r.visits);
    setTally((t) => ({ wl: t.wl + r.visits.length, counters: t.counters + r.counterVisits, moves: t.moves + r.visits.filter((v) => v.outcome === 'mueve').length, lastUndo: t.lastUndo }));
    setLast(`Decides ${litName(l)}.`);
    setTick((x) => x + 1);
  };
  const undo = () => {
    if (!s.lim.length) return;
    const before = JSON.stringify(s.watch);
    const c = eng.undo();
    const same = before === JSON.stringify(eng.s.watch);
    setVisits([]);
    setTally((t) => ({ ...t, counters: t.counters + c, lastUndo: c }));
    setLast(`Deshaces el último nivel: ${same ? 'ninguna vigilancia cambia' : 'cambian vigilancias'} y no se visita ninguna cláusula; con contadores habría que actualizar ${c} apariciones.`);
    setTick((x) => x + 1);
  };
  const reset = () => {
    const f = fresh();
    setEng(f.e);
    setVisits(f.visits);
    setTally(f.tally);
    setLast(f.last);
  };

  const visitedBy = new Map<number, Visit[]>();
  visits.forEach((v) => visitedBy.set(v.clause, [...(visitedBy.get(v.clause) ?? []), v]));
  const value = (l: number) => eng.value(l);

  // trail agrupado por niveles
  const levels: { lits: number[] }[] = [];
  s.trail.forEach((l, i) => {
    const lvl = s.lim.filter((st) => st <= i).length - 1;
    while (levels.length <= lvl) levels.push({ lits: [] });
    levels[lvl].lits.push(l);
  });

  const box = narrow ? 34 : 40;
  const litStyle = (l: number, watched: boolean): CSSProperties => {
    const v = value(l);
    return {
      position: 'relative',
      minWidth: box,
      height: narrow ? 26 : 28,
      padding: '0 4px',
      borderRadius: 6,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      font: `600 ${narrow ? 12 : 13}px var(--font-sans)`,
      border: watched ? '2.6px solid var(--ink)' : '1px solid var(--ink-3)',
      background: v === 1 ? `color-mix(in srgb, ${VIZ(3)} 35%, var(--viz-surface))` : v === -1 ? 'color-mix(in srgb, var(--ink-3) 22%, var(--viz-surface))' : 'var(--viz-surface)',
      color: v === -1 ? 'var(--ink-3)' : 'var(--ink)',
      textDecoration: v === -1 ? 'line-through' : undefined,
    };
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint="Decide literales con los botones y deshaz niveles. Solo se visitan las cláusulas marcadas a la izquierda."
      controls={
        <>
          <div style={{ font: '600 13px var(--font-sans)', color: 'var(--ink-2)' }}>Decide un literal</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 12px' }}>
            {Array.from({ length: N }, (_, i) => i + 1).map((v) => (
              <div key={v} style={{ display: 'inline-flex', gap: 4 }}>
                <Button onClick={() => decide(v)} disabled={s.val[v] !== 0 || s.conflict >= 0} title={`decide x${v} = 1`}>
                  {`x${SUB[v]}`}
                </Button>
                <Button onClick={() => decide(-v)} disabled={s.val[v] !== 0 || s.conflict >= 0} title={`decide x${v} = 0`}>
                  {`¬x${SUB[v]}`}
                </Button>
              </div>
            ))}
          </div>
          <Button variant="primary" onClick={undo} disabled={!s.lim.length}>
            Deshacer el último nivel
          </Button>
        </>
      }
      readouts={
        <>
          <Readout label="Visitas a cláusulas: vigilados" value={String(tally.wl)} color={VIZ(1)} emphasis />
          <Readout label="Visitas: contadores por cláusula" value={String(tally.counters)} color={VIZ(8)} />
          <Readout label="Vigilancias movidas" value={String(tally.moves)} />
          <Readout label="Último deshacer: vigilados · contadores" value={tally.lastUndo === null ? 'sin deshacer aún' : `0 · ${tally.lastUndo}`} />
          <Callout tone={s.conflict >= 0 ? 'warn' : 'info'}>{s.conflict >= 0 ? `Conflicto en C${s.conflict + 1}: deshaz el nivel para seguir.` : last}</Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 8, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }}>Trail:</span>
          {levels.length === 0 && <span>vacío</span>}
          {levels.map((lv, i) => (
            <span key={i} style={{ border: '1px solid var(--ink-3)', borderRadius: 6, padding: '1px 6px', whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--ink-3)' }}>nivel {i + 1}: </span>
              {lv.lits.map((l, j) => (
                <span key={j} style={{ fontWeight: j === 0 ? 700 : 400, color: j === 0 ? 'var(--ink)' : VIZ(2) }}>
                  {j > 0 ? ', ' : ''}
                  {litName(l)}
                  {j > 0 && s.reason[Math.abs(l)] >= 0 ? <sub style={{ color: 'var(--ink-3)' }}>C{s.reason[Math.abs(l)] + 1}</sub> : null}
                </span>
              ))}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {FORMULA.map((c, ci) => {
            const vs = visitedBy.get(ci);
            const lastV = vs?.[vs.length - 1];
            const w = s.watch[ci];
            const sat = c.some((l) => value(l) === 1);
            return (
              <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: narrow ? 4 : 6, minWidth: 0, flexWrap: 'wrap' }}>
                <span
                  style={{
                    width: narrow ? 30 : 36,
                    font: `600 12px var(--font-sans)`,
                    color: lastV ? OUT_COLOR[lastV.outcome] : 'var(--ink-3)',
                    borderLeft: `4px solid ${lastV ? OUT_COLOR[lastV.outcome] : 'transparent'}`,
                    paddingLeft: 4,
                  }}
                >
                  C{ci + 1}
                </span>
                {c.map((l, k) => (
                  <span key={k} style={litStyle(l, k === w[0] || k === w[1])}>
                    {litName(l)}
                  </span>
                ))}
                {!narrow && (
                  <span style={{ font: '12px var(--font-sans)', color: lastV ? OUT_COLOR[lastV.outcome] : 'var(--ink-3)', marginLeft: 4 }}>
                    {lastV ? vs!.map((v) => OUT_TEXT[v.outcome]).join('; ') : sat ? 'satisfecha' : ''}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 10 }}>
          <Legend
            items={[
              { label: 'literal vigilado (borde grueso)', color: 'var(--ink)', kind: 'line' },
              { label: 'verdadero', color: VIZ(3), kind: 'area' },
              { label: 'visitada: mueve la vigilancia', color: VIZ(1), kind: 'area' },
              { label: 'visitada: propaga', color: VIZ(2), kind: 'area' },
              { label: 'visitada: conflicto', color: VIZ(8), kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
