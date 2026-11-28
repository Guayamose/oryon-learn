import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { Widget, Select, Segmented, Button, Readout, Callout, RichText, Legend, Player, useStepper, useWidth, useNarrow, r2, VIZ } from '@/widgets/kit';
import { sudokuCSP, parseGrid, propagateRoot, solve, popcount, bitsOf, SUDOKU_UNITS, type Removal } from './lib';

/*
  Interactivo 1 de m10-l09: propagación en un sudoku.
  Pregunta: ¿cuánto trabajo hace la propagación antes de buscar, y cuánto ahorra durante la búsqueda?
  El lector elige un sudoku (o añade cifras) y una forma de propagar: comprobación hacia delante desde las pistas,
  AC-3 sobre las 810 restricciones ≠ o GAC de las 27 restricciones «todos distintos». La animación recorre cada
  borrado con el arco (o la unidad) que lo causa. Las lecturas comparan los candidatos que quedan y lo que cuesta
  terminar con backtracking + MRV usando cada propagación durante la búsqueda.
  Datos: todo se calcula en vivo con el solver de lib.ts, que sigue las mismas reglas que las celdas de la lección
  (mismos nodos y retrocesos).
*/

const PUZZLES = {
  wiki: { label: 'Fácil (el de Wikipedia)', grid: '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79' },
  escargot: { label: 'AI Escargot (Inkala, 2006)', grid: '1....7.9..3..2...8..96..5....53..9...1..8...26....4...3......1..4......7..7...3..' },
  inkala: { label: 'Inkala (2012)', grid: '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..' },
};
type PKey = keyof typeof PUZZLES;
type Mode = 'fc' | 'ac3' | 'gac';
const MODE_LABEL: Record<Mode, string> = { fc: 'hacia delante', ac3: 'AC-3', gac: 'GAC' };

const cellName = (x: number) => `f${Math.floor(x / 9) + 1}c${(x % 9) + 1}`;
const unitName = (u: number) => (u < 9 ? `la fila ${u + 1}` : u < 18 ? `la columna ${u - 8}` : `la caja ${u - 17}`);
const COL = { removed: VIZ(8), support: VIZ(3), derived: VIZ(7) };

function describe(e: Removal | undefined, mode: Mode, D: number[]): string {
  if (!e) return mode === 'fc' ? 'Estado inicial: solo las pistas. Avanza para ver cómo cada pista tacha su cifra en sus 20 vecinas.' : 'Estado inicial: todas las celdas vacías tienen los nueve candidatos. Avanza para ver la cola de arcos en acción.';
  if (e.from < 0) return `**GAC** en ${unitName(e.unit!)}: si ${cellName(e.x)} fuera ${e.v}, las demás celdas de la unidad no podrían repartirse cifras distintas (no hay emparejamiento). Se tacha ${e.v}.`;
  if (mode === 'fc') return `La pista ${cellName(e.from)} = ${e.v} tacha el ${e.v} de su vecina ${cellName(e.x)}.`;
  const dj = bitsOf(D[e.from]);
  const sup = dj.length === 1 ? `$D(\\text{${cellName(e.from)}}) = \\{${dj[0]}\\}$` : `${cellName(e.from)} ya solo podía ser ${e.v}`;
  return `**Revisión ${e.rev}**, arco ${cellName(e.x)} → ${cellName(e.from)}: ${sup}, así que el ${e.v} de ${cellName(e.x)} no tiene soporte y se tacha.`;
}

function describeEn(e: Removal | undefined, mode: Mode, D: number[]): string {
  if (!e) return mode === 'fc' ? 'Initial state: clues only. Advance to see each clue remove its digit from its 20 neighbors.' : 'Initial state: every empty cell has all nine candidates. Advance to see the arc queue in action.';
  if (e.from < 0) { const u = e.unit!; const unit = u < 9 ? 'row ' + (u + 1) : u < 18 ? 'column ' + (u - 8) : 'box ' + (u - 17); return '**GAC** in ' + unit + ': if ' + cellName(e.x) + ' were ' + e.v + ', the other cells in the unit could not be assigned distinct digits (no matching). Remove ' + e.v + '.'; }
  if (mode === 'fc') return 'Clue ' + cellName(e.from) + ' = ' + e.v + ' removes ' + e.v + ' from neighbor ' + cellName(e.x) + '.';
  const dj = bitsOf(D[e.from]);
  const sup = dj.length === 1 ? cellName(e.from) + ' has only ' + dj[0] + ' left' : cellName(e.from) + ' could only be ' + e.v;
  return '**Revision ' + e.rev + '**, arc ' + cellName(e.x) + ' → ' + cellName(e.from) + ': ' + sup + ', so ' + e.v + ' in ' + cellName(e.x) + ' has no support and is removed.';
}

export default function SudokuPropagation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {"Fácil (el de Wikipedia)":"Easy (Wikipedia example)","AI Escargot (Inkala, 2006)":"AI Escargot (Inkala, 2006)","Inkala (2012)":"Inkala (2012)","hacia delante":"forward checking","AC-3":"AC-3","GAC":"GAC"};
  const [pk, setPk] = useState<PKey>('inkala');
  const [mode, setMode] = useState<Mode>('ac3');
  const [entries, setEntries] = useState<Record<number, number>>({});
  const [sel, setSel] = useState<number | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(420, 300);
  const narrow = useNarrow();

  const givens = useMemo(() => parseGrid(PUZZLES[pk].grid), [pk]);
  const grid = useMemo(() => givens.map((d, i) => d || entries[i] || 0), [givens, entries]);
  const csp = useMemo(() => sudokuCSP(grid), [grid]);
  const props = useMemo(() => ({ fc: propagateRoot(csp, 'fc'), ac3: propagateRoot(csp, 'ac3'), gac: propagateRoot(csp, 'gac') }), [csp]);
  const prop = props[mode];
  const search = useMemo(
    () => ({
      fc: solve(csp, { select: 'mrv', lcv: false, inf: 'fc' }),
      ac3: solve(csp, { select: 'mrv', lcv: false, inf: 'mac' }),
      gac: solve(csp, { select: 'mrv', lcv: false, inf: 'macgac' }),
    }),
    [csp],
  );

  const total = prop.events.length + 1;
  const st = useStepper(total, { interval: 260, startAtEnd: true });
  useEffect(() => {
    st.setPlaying(false);
    st.setStep(total - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prop]);
  const step = Math.min(st.step, total - 1);

  // dominios tras los primeros `step` borrados
  const D = useMemo(() => {
    const d = csp.dom.slice();
    for (let s = 0; s < step; s++) d[prop.events[s].x] &= ~(1 << prop.events[s].v);
    return d;
  }, [csp, prop, step]);
  const cur = step > 0 ? prop.events[step - 1] : undefined;
  const done = step === total - 1;

  const cand = (dd: number[]) => dd.reduce((s, m) => s + popcount(m), 0);
  const decided = D.filter((m) => popcount(m) === 1).length;
  const revNow = cur ? cur.rev : 0;

  // geometría
  const W = Math.max(270, Math.min(width, 470));
  const cs = r2((W - 4) / 9);
  const S = r2(cs * 9 + 4);
  const X0 = 2;
  const cx = (x: number) => r2(X0 + (x % 9) * cs + cs / 2);
  const cy = (x: number) => r2(X0 + Math.floor(x / 9) * cs + cs / 2);
  const unitCells = cur && cur.from < 0 ? new Set(SUDOKU_UNITS[cur.unit!]) : null;
  const wipe = done && prop.wipeout >= 0 ? prop.wipeout : -1;

  const cells: ReactElement[] = [];
  for (let x = 0; x < 81; x++) {
    const r = Math.floor(x / 9);
    const c = x % 9;
    const x0 = r2(X0 + c * cs);
    const y0 = r2(X0 + r * cs);
    const isGiven = givens[x] > 0;
    const isEntry = !isGiven && grid[x] > 0;
    let fill = 'var(--viz-surface)';
    if (unitCells?.has(x)) fill = `color-mix(in srgb, ${COL.support} 12%, var(--viz-surface))`;
    if (cur && cur.from === x) fill = `color-mix(in srgb, ${COL.support} 32%, var(--viz-surface))`;
    if (cur && cur.x === x) fill = `color-mix(in srgb, ${COL.removed} 22%, var(--viz-surface))`;
    if (x === wipe) fill = `color-mix(in srgb, ${COL.removed} 40%, var(--viz-surface))`;
    const m = D[x];
    const pc = popcount(m);
    const content: ReactElement[] = [];
    if (pc === 1) {
      const v = bitsOf(m)[0];
      const color = isGiven ? 'var(--ink)' : isEntry ? 'var(--accent)' : COL.derived;
      content.push(
        <text key="v" x={r2(x0 + cs / 2)} y={r2(y0 + cs / 2 + cs * 0.17)} textAnchor="middle" style={{ font: `${isGiven ? 700 : 600} ${r2(cs * 0.5)}px var(--font-sans)`, fill: color }}>
          {v}
        </text>,
      );
    } else {
      for (let v = 1; v <= 9; v++) {
        const has = (m >> v) & 1;
        const justGone = cur && cur.x === x && cur.v === v;
        if (!has && !justGone) continue;
        const sx = r2(x0 + ((v - 1) % 3 + 0.5) * (cs / 3));
        const sy = r2(y0 + (Math.floor((v - 1) / 3) + 0.5) * (cs / 3) + cs * 0.08);
        content.push(
          <text key={v} x={sx} y={sy} textAnchor="middle" style={{ font: `${justGone ? 700 : 500} ${r2(cs * 0.24)}px var(--font-sans)`, fill: justGone ? COL.removed : 'var(--ink-2)' }}>
            {v}
          </text>,
        );
        if (justGone) content.push(<line key={`s${v}`} x1={r2(sx - cs * 0.12)} x2={r2(sx + cs * 0.12)} y1={r2(sy - cs * 0.02)} y2={r2(sy - cs * 0.12)} stroke={COL.removed} strokeWidth={1.6} />);
      }
    }
    cells.push(
      <g key={x} onClick={() => !isGiven && setSel(sel === x ? null : x)} style={{ cursor: isGiven ? 'default' : 'pointer' }} role={isGiven ? undefined : 'button'} aria-label={isGiven ? undefined : (locale === 'en' ? `cell ${cellName(x)}` : `celda ${cellName(x)}`)}>
        <rect x={x0} y={y0} width={cs} height={cs} fill={fill} stroke="var(--viz-grid)" strokeWidth={0.8} />
        {content}
      </g>,
    );
  }
  const boxLines: ReactElement[] = [];
  for (let k = 0; k <= 3; k++) {
    const p = r2(X0 + k * 3 * cs);
    boxLines.push(<line key={`h${k}`} x1={X0} x2={r2(X0 + 9 * cs)} y1={p} y2={p} stroke="var(--ink-2)" strokeWidth={1.8} />);
    boxLines.push(<line key={`v${k}`} y1={X0} y2={r2(X0 + 9 * cs)} x1={p} x2={p} stroke="var(--ink-2)" strokeWidth={1.8} />);
  }
  const arc =
    cur && cur.from >= 0 ? (
      <g pointerEvents="none">
        <line x1={cx(cur.from)} y1={cy(cur.from)} x2={cx(cur.x)} y2={cy(cur.x)} stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" opacity={0.85} />
        <circle cx={cx(cur.from)} cy={cy(cur.from)} r={3.5} fill="var(--accent)" />
      </g>
    ) : null;
  const selRect = sel !== null ? <rect x={r2(X0 + (sel % 9) * cs + 1)} y={r2(X0 + Math.floor(sel / 9) * cs + 1)} width={r2(cs - 2)} height={r2(cs - 2)} fill="none" stroke="var(--accent)" strokeWidth={2.4} pointerEvents="none" /> : null;

  const setDigit = (d: number | null) => {
    if (sel === null) return;
    const next = { ...entries };
    if (d === null) delete next[sel];
    else next[sel] = d;
    setEntries(next);
  };

  const fmtSearch = (k: Mode) => {
    const r = search[k];
    if (r.status === 'unsat') return tr("sin solución", "no solution");
    if (r.status === 'cap') return tr("límite", "limit");
    return String(r.backtracks);
  };

  return (
    <Widget locale={locale}
      onReset={() => {
        setPk('inkala');
        setMode('ac3');
        setEntries({});
        setSel(null);
      }}
      hint={tr("Reproduce la propagación paso a paso. Pulsa una celda vacía y elige una cifra para añadirla como pista.", "Play propagation step by step. Select an empty cell and choose a digit to add as a clue.")}
      controls={
        <>
          <Select
            label="Sudoku"
            value={pk}
            options={(Object.keys(PUZZLES) as PKey[]).map((k) => ({ value: k, label: tr(PUZZLES[k].label, globalsEn[PUZZLES[k].label] ?? PUZZLES[k].label) }))}
            onChange={(k) => {
              setPk(k);
              setEntries({});
              setSel(null);
            }}
          />
          <Segmented<Mode>
            label={tr("Propagación", "Propagation")}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'fc', label: tr("Hacia delante", "Forward checking") },
              { value: 'ac3', label: 'AC-3' },
              { value: 'gac', label: 'GAC' },
            ]}
          />
          {sel !== null && (
            <div>
              <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{tr("Cifra para ", "Digit for ")}{cellName(sel)}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '0.3rem' }}>
                {Array.from({ length: 9 }, (_, i) => i + 1).map((d) => (
                  <Button key={d} variant={entries[sel] === d ? 'primary' : 'default'} onClick={() => setDigit(d)}>
                    {String(d)}
                  </Button>
                ))}
                <Button onClick={() => setDigit(null)}>{tr("Borrar", "Clear")}</Button>
              </div>
            </div>
          )}
        </>
      }
      readouts={
        <>
          <Readout label={tr("Candidatos en este paso", "Candidates at this step")} value={String(cand(D))} emphasis />
          <Readout label={tr("Al final: hacia delante · AC-3 · GAC", "At end: forward checking · AC-3 · GAC")} value={`${cand(props.fc.D)} · ${cand(props.ac3.D)} · ${cand(props.gac.D)}`} />
          <Readout label={tr("Celdas decididas", "Determined cells")} value={(locale === 'en' ? `${decided} of 81` : `${decided} de 81`)} />
          {mode !== 'fc' && <Readout label={tr("Revisiones de arco", "Arc revisions")} value={(locale === 'en' ? `${revNow} of ${prop.revisions}` : `${revNow} de ${prop.revisions}`)} />}
          <Readout label={tr("Retrocesos con MRV y hacia delante", "Backtracks with MRV and forward checking")} value={fmtSearch('fc')} />
          <Readout label={tr("Retrocesos con MRV y MAC", "Backtracks with MRV and MAC")} value={fmtSearch('ac3')} />
          <Readout label={tr("Retrocesos con MRV, MAC y GAC", "Backtracks with MRV, MAC and GAC")} value={fmtSearch('gac')} />
          {wipe >= 0 ? (
            <Callout tone="warn">
              <RichText text={(locale === 'en' ? `The domain of ${cellName(wipe)} is empty: with these digits the sudoku has no solution, and ${tr(MODE_LABEL[mode], globalsEn[MODE_LABEL[mode]] ?? MODE_LABEL[mode])} detects it without search.` : `El dominio de ${cellName(wipe)} se ha quedado vacío: con estas cifras el sudoku no tiene solución, y ${tr(MODE_LABEL[mode], globalsEn[MODE_LABEL[mode]] ?? MODE_LABEL[mode])} lo detecta sin buscar.`)} />
            </Callout>
          ) : (
            <Callout tone={cur ? 'info' : 'good'}>
              <RichText text={locale === 'en' ? describeEn(cur, mode, D) : describe(cur, mode, D)} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={tr("Sudoku con los candidatos de cada celda", "Sudoku with candidates for each cell")}>
          {cells}
          {boxLines}
          {arc}
          {selRect}
        </svg>
        <div style={{ width: '100%' }}>
          <Player locale={locale} stepper={st} label={(k) => (k === 0 ? (locale === 'en' ? `start · ${prop.events.length} removals` : `inicio · ${prop.events.length} borrados`) : (locale === 'en' ? `removal ${k} of ${prop.events.length}` : `borrado ${k} de ${prop.events.length}`))} />
        </div>
        <div style={{ width: '100%', marginTop: '0.3rem' }}>
          <Legend
            items={[
              { label: tr("pista", "clue"), color: 'var(--ink)', kind: 'dot' },
              { label: tr("cifra añadida por ti", "digit you added"), color: 'var(--accent)', kind: 'dot' },
              { label: tr("decidida por la propagación", "determined by propagation"), color: COL.derived, kind: 'dot' },
              { label: narrow ? tr("candidato tachado", "removed candidate") : tr("candidato que se tacha en este paso", "candidate removed in this step"), color: COL.removed, kind: 'area' },
              { label: mode === 'gac' ? tr("celda o unidad que obliga", "cell or unit causing removal") : tr("celda que obliga (soporte perdido)", "cell causing removal (lost support)"), color: COL.support, kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
