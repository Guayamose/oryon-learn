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

export default function WatchedLiterals({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"el otro vigilado es verdadero: no hace nada":"the other watched literal is true: no action","mueve la vigilancia":"moves the watch","no hay sustituto: propaga":"no replacement: propagates","no hay sustituto y el otro es falso: conflicto":"no replacement and the other is false: conflict"};
  const init = useRef<ReturnType<typeof fresh> | null>(null);
  if (!init.current) init.current = fresh();
  const [eng, setEng] = useState(init.current.e);
  const [visits, setVisits] = useState<Visit[]>(init.current.visits);
  const [tally, setTally] = useState<Tally>(init.current.tally);
  const [last, setLast] = useState(tr(init.current.last, 'You decide x₁ = 1.'));
  const [, setTick] = useState(0);
  const narrow = useNarrow();
  const s = eng.s;

  const decide = (l: number) => {
    if (s.conflict >= 0 || s.val[Math.abs(l)] !== 0) return;
    const r = eng.decide(l);
    setVisits(r.visits);
    setTally((t) => ({ wl: t.wl + r.visits.length, counters: t.counters + r.counterVisits, moves: t.moves + r.visits.filter((v) => v.outcome === 'mueve').length, lastUndo: t.lastUndo }));
    setLast((locale === 'en' ? `You decide ${litName(l)}.` : `Decides ${litName(l)}.`));
    setTick((x) => x + 1);
  };
  const undo = () => {
    if (!s.lim.length) return;
    const before = JSON.stringify(s.watch);
    const c = eng.undo();
    const same = before === JSON.stringify(eng.s.watch);
    setVisits([]);
    setTally((t) => ({ ...t, counters: t.counters + c, lastUndo: c }));
    setLast((locale === 'en' ? `You undo the last level: ${same ? 'no watch changes' : 'watches change'} and no clause is visited; counters would update ${c} occurrences.` : `Deshaces el último nivel: ${same ? 'ninguna vigilancia cambia' : 'cambian vigilancias'} y no se visita ninguna cláusula; con contadores habría que actualizar ${c} apariciones.`));
    setTick((x) => x + 1);
  };
  const reset = () => {
    const f = fresh();
    setEng(f.e);
    setVisits(f.visits);
    setTally(f.tally);
    setLast(tr(f.last, 'You decide x₁ = 1.'));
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
    <Widget locale={locale}
      layout="bottom"
      onReset={reset}
      hint={tr("Decide literales con los botones y deshaz niveles. Solo se visitan las cláusulas marcadas a la izquierda.", "Decide literals with the buttons and undo levels. Only clauses marked on the left are visited.")}
      controls={
        <>
          <div style={{ font: '600 13px var(--font-sans)', color: 'var(--ink-2)' }}>{tr("Decide un literal", "Decide a literal")}</div>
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
            {tr(" Deshacer el último nivel ", " Undo last level ")}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={tr("Visitas a cláusulas: vigilados", "Clause visits: watched literals")} value={String(tally.wl)} color={VIZ(1)} emphasis />
          <Readout label={tr("Visitas: contadores por cláusula", "Visits: per-clause counters")} value={String(tally.counters)} color={VIZ(8)} />
          <Readout label={tr("Vigilancias movidas", "Watches moved")} value={String(tally.moves)} />
          <Readout label={tr("Último deshacer: vigilados · contadores", "Last undo: watched · counters")} value={tally.lastUndo === null ? tr("sin deshacer aún", "no undo yet") : `0 · ${tally.lastUndo}`} />
          <Callout tone={s.conflict >= 0 ? 'warn' : 'info'}>{s.conflict >= 0 ? (locale === 'en' ? `Conflict in C${s.conflict + 1}: undo the level to continue.` : `Conflicto en C${s.conflict + 1}: deshaz el nivel para seguir.`) : last}</Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 8, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontWeight: 600 }}>Trail:</span>
          {levels.length === 0 && <span>{tr("vacío", "empty")}</span>}
          {levels.map((lv, i) => (
            <span key={i} style={{ border: '1px solid var(--ink-3)', borderRadius: 6, padding: '1px 6px', whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--ink-3)' }}>{tr("nivel ", "level ")}{i + 1}: </span>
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
                    {lastV ? vs!.map((v) => tr(OUT_TEXT[v.outcome], globalsEn[OUT_TEXT[v.outcome]] ?? OUT_TEXT[v.outcome])).join('; ') : sat ? tr("satisfecha", "satisfied") : ''}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 10 }}>
          <Legend
            items={[
              { label: tr("literal vigilado (borde grueso)", "watched literal (thick border)"), color: 'var(--ink)', kind: 'line' },
              { label: tr("verdadero", "true"), color: VIZ(3), kind: 'area' },
              { label: tr("visitada: mueve la vigilancia", "visited: moves watch"), color: VIZ(1), kind: 'area' },
              { label: tr("visitada: propaga", "visited: propagates"), color: VIZ(2), kind: 'area' },
              { label: tr("visitada: conflicto", "visited: conflict"), color: VIZ(8), kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
