import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Segmented, Select, Toggle, Slider, Button, Readout, Callout, RichText, Legend, useWidth } from '@/widgets/kit';
import { solve, countModels, fmtInt, r2, type Clause } from './lib';

/*
  Interactivo 2 de m01-l18: de Sudoku y N reinas a CNF.
  Pregunta: ¿cómo se escribe un problema combinatorio como cláusulas, y qué familias hacen falta de verdad?
  El lector edita la instancia (pistas del Sudoku, reinas fijadas) y ve las familias de cláusulas con sus recuentos.
  Al seleccionar una celda se resaltan las celdas con las que comparte cláusulas y se desglosa cuántas cláusulas
  mencionan sus variables. El resolvedor DPLL del módulo devuelve una solución o la insatisfacibilidad; en Sudoku
  comprueba además si la solución es única y en N reinas cuenta soluciones con y sin rotura de simetría.
  Codificación mínima frente a extendida: la mínima basta (lo demuestra el palomar), la extendida propaga más.
*/

type Mode = 'sudoku4' | 'sudoku9' | 'queens';

const P4: Record<string, { label: string; g: string }> = {
  easy: { label: 'Con solución única', g: '1...' + '..3.' + '.4..' + '...2' },
  many: { label: 'Con muchas soluciones', g: '1...' + '....' + '....' + '...2' },
  bad: { label: 'Contradictorio', g: '1..1' + '..3.' + '.4..' + '...2' },
};
const P9: Record<string, { label: string; g: string }> = {
  wiki: { label: 'Clásico', g: '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79' },
  hard: { label: 'Muy difícil (Inkala)', g: '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..' },
  empty: { label: 'Vacío', g: '.'.repeat(81) },
};

const FAM_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-5)', 'var(--viz-4)', 'var(--viz-6)', 'var(--viz-8)'];

interface Fam {
  name: string;
  count: number;
  ext?: boolean;
}

interface Enc {
  nVars: number;
  clauses: Clause[];
  fam: number[]; // familia de cada cláusula
  fams: Fam[];
}

function pairs(lits: number[], out: Clause[], fam: number[], f: number) {
  for (let i = 0; i < lits.length; i++) for (let j = i + 1; j < lits.length; j++) {
    out.push([-lits[i], -lits[j]]);
    fam.push(f);
  }
}

function sudokuEnc(B: number, givens: number[], ext: boolean): Enc {
  const N = B * B;
  const x = (r: number, c: number, v: number) => r * N * N + c * N + v;
  const clauses: Clause[] = [];
  const fam: number[] = [];
  const fams: Fam[] = [
    { name: 'Celda: al menos un valor', count: 0 },
    { name: 'Fila: cada valor a lo sumo una vez', count: 0 },
    { name: 'Columna: cada valor a lo sumo una vez', count: 0 },
    { name: 'Bloque: cada valor a lo sumo una vez', count: 0 },
    { name: 'Celda: a lo sumo un valor', count: 0, ext: true },
    { name: 'Fila, columna y bloque: cada valor al menos una vez', count: 0, ext: true },
    { name: 'Pistas (cláusulas unitarias)', count: 0 },
  ];
  const add = (c: Clause, f: number) => {
    clauses.push(c);
    fam.push(f);
  };
  const vals = Array.from({ length: N }, (_, i) => i + 1);
  const idx = Array.from({ length: N }, (_, i) => i);
  for (const r of idx) for (const c of idx) add(vals.map((v) => x(r, c, v)), 0);
  const boxCells = (b: number) => idx.map((k) => [Math.floor(b / B) * B + Math.floor(k / B), (b % B) * B + (k % B)] as const);
  for (const v of vals) {
    for (const r of idx) pairs(idx.map((c) => x(r, c, v)), clauses, fam, 1);
    for (const c of idx) pairs(idx.map((r) => x(r, c, v)), clauses, fam, 2);
    for (const b of idx) pairs(boxCells(b).map(([r, c]) => x(r, c, v)), clauses, fam, 3);
  }
  if (ext) {
    for (const r of idx) for (const c of idx) pairs(vals.map((v) => x(r, c, v)), clauses, fam, 4);
    for (const v of vals) {
      for (const r of idx) add(idx.map((c) => x(r, c, v)), 5);
      for (const c of idx) add(idx.map((r) => x(r, c, v)), 5);
      for (const b of idx) add(boxCells(b).map(([r, c]) => x(r, c, v)), 5);
    }
  }
  givens.forEach((g, i) => {
    if (g > 0) add([x(Math.floor(i / N), i % N, g)], 6);
  });
  fam.forEach((f) => fams[f].count++);
  return { nVars: N * N * N, clauses, fam, fams: fams.filter((f) => ext || !f.ext) };
}

function queensEnc(N: number, fixed: boolean[], sym: boolean): Enc {
  const x = (r: number, c: number) => r * N + c + 1;
  const clauses: Clause[] = [];
  const fam: number[] = [];
  const fams: Fam[] = [
    { name: 'Fila: al menos una reina', count: 0 },
    { name: 'Fila: a lo sumo una reina', count: 0 },
    { name: 'Columna: a lo sumo una reina', count: 0 },
    { name: 'Diagonales: a lo sumo una reina', count: 0 },
    { name: 'Rotura de simetría', count: 0 },
    { name: 'Reinas fijadas', count: 0 },
  ];
  const idx = Array.from({ length: N }, (_, i) => i);
  for (const r of idx) {
    clauses.push(idx.map((c) => x(r, c)));
    fam.push(0);
  }
  for (const r of idx) pairs(idx.map((c) => x(r, c)), clauses, fam, 1);
  for (const c of idx) pairs(idx.map((r) => x(r, c)), clauses, fam, 2);
  for (let d = -(N - 1); d < N; d++) pairs(idx.filter((r) => r - d >= 0 && r - d < N).map((r) => x(r, r - d)), clauses, fam, 3);
  for (let s = 0; s < 2 * N - 1; s++) pairs(idx.filter((r) => s - r >= 0 && s - r < N).map((r) => x(r, s - r)), clauses, fam, 3);
  if (sym)
    for (let c = Math.ceil(N / 2); c < N; c++) {
      clauses.push([-x(0, c)]);
      fam.push(4);
    }
  fixed.forEach((q, i) => {
    if (q) {
      clauses.push([i + 1]);
      fam.push(5);
    }
  });
  fam.forEach((f) => fams[f].count++);
  return { nVars: N * N, clauses, fam, fams: fams.filter((f, i) => (i !== 4 || sym) && (i !== 5 || f.count > 0)) };
}

const parseGrid = (s: string) => [...s].map((ch) => (ch === '.' ? 0 : Number(ch)));

interface Outcome {
  key: string;
  sat: boolean | null;
  sol?: number[]; // Sudoku: valor por celda; reinas: 1 si hay reina
  stats: { decisions: number; propagations: number; ms: number };
  unique?: boolean | null;
  count?: { plain: number; sym: number };
}

export default function SudokuToCnf({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<Mode>('sudoku9');
  const [p4, setP4] = useState('easy');
  const [p9, setP9] = useState('wiki');
  const [g4, setG4] = useState<number[]>(parseGrid(P4.easy.g));
  const [g9, setG9] = useState<number[]>(parseGrid(P9.wiki.g));
  const [ext, setExt] = useState(false);
  const [N, setN] = useState(8);
  const [queens, setQueens] = useState<boolean[]>(() => Array(64).fill(false));
  const [sym, setSym] = useState(false);
  const [sel, setSel] = useState<number | null>(40);
  const [out, setOut] = useState<Outcome | null>(null);
  const [wref, width] = useWidth<HTMLDivElement>(560);
  const narrow = width < 470;

  const isSud = mode !== 'queens';
  const B = mode === 'sudoku4' ? 2 : 3;
  const S = isSud ? B * B : N;
  const givens = mode === 'sudoku4' ? g4 : g9;
  const enc = useMemo(() => (isSud ? sudokuEnc(B, givens, ext) : queensEnc(N, queens, sym)), [isSud, B, givens, ext, N, queens, sym]);
  const key = `${mode}|${givens.join('')}|${ext}|${N}|${queens.map(Number).join('')}|${sym}`;
  const res = out && out.key === key ? out : null;
  const lits = enc.clauses.reduce((s, c) => s + c.length, 0);

  const run = () => {
    const t0 = performance.now();
    const r = solve(enc.nVars, enc.clauses, 400_000);
    const ms = performance.now() - t0;
    let sol: number[] | undefined;
    let unique: boolean | null | undefined;
    if (r.sat && r.model) {
      if (isSud) {
        sol = Array.from({ length: S * S }, (_, i) => {
          for (let v = 1; v <= S; v++) if (r.model![i * S + v] === 1) return v;
          return 0;
        });
        const block = sol.map((v, i) => -(i * S + v));
        const r2nd = solve(enc.nVars, [...enc.clauses, block], 400_000);
        unique = r2nd.sat === null ? null : !r2nd.sat;
      } else sol = Array.from({ length: S * S }, (_, i) => (r.model![i + 1] === 1 ? 1 : 0));
    }
    setOut({ key, sat: r.sat, sol, unique, stats: { decisions: r.decisions, propagations: r.propagations, ms }, count: out && out.key === key ? out.count : undefined });
  };

  const countQ = () => {
    const proj = Array.from({ length: N * N }, (_, i) => i + 1);
    const a = countModels(N * N, queensEnc(N, queens, false).clauses, proj, 5000).count;
    const b = countModels(N * N, queensEnc(N, queens, true).clauses, proj, 5000).count;
    setOut((o) => (o && o.key === key ? { ...o, count: { plain: a, sym: b } } : { key, sat: a > 0, stats: { decisions: 0, propagations: 0, ms: 0 }, count: { plain: a, sym: b } }));
  };

  const setGiven = (v: number) => {
    if (sel === null) return;
    const g = [...givens];
    g[sel] = v;
    if (mode === 'sudoku4') {
      setG4(g);
      setP4('custom');
    } else {
      setG9(g);
      setP9('custom');
    }
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setSel(m === 'sudoku9' ? 40 : m === 'sudoku4' ? 5 : 0);
  };
  const changeN = (k: number) => {
    setN(k);
    setQueens(Array(k * k).fill(false));
    setSel(0);
  };

  // celdas que comparten cláusulas con la seleccionada
  const peer = (i: number) => {
    if (sel === null || i === sel) return false;
    const [r, c] = [Math.floor(sel / S), sel % S];
    const [r1, c1] = [Math.floor(i / S), i % S];
    if (r === r1 || c === c1) return true;
    if (isSud) return Math.floor(r / B) === Math.floor(r1 / B) && Math.floor(c / B) === Math.floor(c1 / B);
    return Math.abs(r - r1) === Math.abs(c - c1);
  };

  // desglose por familias de las cláusulas que mencionan las variables de la celda
  const breakdown = useMemo(() => {
    if (sel === null) return null;
    const vars = new Set(isSud ? Array.from({ length: S }, (_, v) => sel * S + v + 1) : [sel + 1]);
    const per = new Map<number, number>();
    let total = 0;
    enc.clauses.forEach((c, i) => {
      if (c.some((l) => vars.has(Math.abs(l)))) {
        per.set(enc.fam[i], (per.get(enc.fam[i]) ?? 0) + 1);
        total++;
      }
    });
    return { per, total };
  }, [sel, enc, isSud, S]);
  const allNames = isSud
    ? ['Celda: al menos un valor', 'Fila: cada valor a lo sumo una vez', 'Columna: cada valor a lo sumo una vez', 'Bloque: cada valor a lo sumo una vez', 'Celda: a lo sumo un valor', 'Fila, columna y bloque: cada valor al menos una vez', 'Pistas (cláusulas unitarias)']
    : ['Fila: al menos una reina', 'Fila: a lo sumo una reina', 'Columna: a lo sumo una reina', 'Diagonales: a lo sumo una reina', 'Rotura de simetría', 'Reinas fijadas'];

  const G = 360;
  const cell = G / S;
  const pad = 2;
  const sr = sel === null ? 0 : Math.floor(sel / S) + 1;
  const sc = sel === null ? 0 : (sel % S) + 1;

  const selTex = (() => {
    if (sel === null) return '';
    if (isSud) {
      const v = givens[sel] || res?.sol?.[sel] || 1;
      const vs = S === 4 ? `x_{${sr},${sc},1} \\lor x_{${sr},${sc},2} \\lor x_{${sr},${sc},3} \\lor x_{${sr},${sc},4}` : `x_{${sr},${sc},1} \\lor x_{${sr},${sc},2} \\lor \\cdots \\lor x_{${sr},${sc},9}`;
      return `${en ? 'Cell' : 'Celda'} $(${sr}, ${sc})$: $${vs}$. ${en ? `With value ${v}, each highlighted cell $(i, j)$ contributes` : `Con el valor ${v}, cada celda resaltada $(i, j)$ aporta`} $\\lnot x_{${sr},${sc},${v}} \\lor \\lnot x_{i,j,${v}}$.`;
    }
    return `${en ? 'Square' : 'Casilla'} $(${sr}, ${sc})$: ${en ? 'each highlighted square $(i, j)$ contributes' : 'cada casilla resaltada $(i, j)$ aporta'} $\\lnot x_{${sr},${sc}} \\lor \\lnot x_{i,j}$ ${en ? '(same row, column or diagonal).' : '(misma fila, columna o diagonal).'}`;
  })();

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setMode('sudoku9');
        setP4('easy');
        setP9('wiki');
        setG4(parseGrid(P4.easy.g));
        setG9(parseGrid(P9.wiki.g));
        setExt(false);
        setN(8);
        setQueens(Array(64).fill(false));
        setSym(false);
        setSel(40);
        setOut(null);
      }}
      hint={en ? 'Select a cell to see its clauses; change clues or fix queens and press Solve.' : 'Selecciona una celda para ver sus cláusulas; cambia pistas o fija reinas y pulsa «Resolver».'}
      controls={
        <>
          <Segmented
            label={en ? 'Problem' : 'Problema'}
            value={mode}
            options={[
              { value: 'sudoku4', label: 'Sudoku 4×4' },
              { value: 'sudoku9', label: 'Sudoku 9×9' },
              { value: 'queens', label: en ? 'N queens' : 'N reinas' },
            ]}
            onChange={switchMode}
          />
          {mode === 'sudoku4' && (
            <Select
              label={en ? 'Instance' : 'Instancia'}
              value={p4}
              options={[...Object.entries(P4).map(([k, p]) => ({ value: k, label: en ? ({ easy: 'Unique solution', many: 'Many solutions', bad: 'Contradictory', wiki: 'Classic', hard: 'Very hard (Inkala)', empty: 'Empty' } as Record<string, string>)[k] ?? p.label : p.label })), ...(p4 === 'custom' ? [{ value: 'custom', label: en ? 'Edited by you' : 'Editada por ti' }] : [])]}
              onChange={(k) => {
                if (k === 'custom') return;
                setP4(k);
                setG4(parseGrid(P4[k].g));
              }}
            />
          )}
          {mode === 'sudoku9' && (
            <Select
              label={en ? 'Instance' : 'Instancia'}
              value={p9}
              options={[...Object.entries(P9).map(([k, p]) => ({ value: k, label: en ? ({ easy: 'Unique solution', many: 'Many solutions', bad: 'Contradictory', wiki: 'Classic', hard: 'Very hard (Inkala)', empty: 'Empty' } as Record<string, string>)[k] ?? p.label : p.label })), ...(p9 === 'custom' ? [{ value: 'custom', label: en ? 'Edited by you' : 'Editada por ti' }] : [])]}
              onChange={(k) => {
                if (k === 'custom') return;
                setP9(k);
                setG9(parseGrid(P9[k].g));
              }}
            />
          )}
          {isSud && <Toggle label={en ? 'Extended encoding (redundant)' : 'Codificación extendida (redundante)'} checked={ext} onChange={setExt} />}
          {!isSud && (
            <>
              <Slider label={en ? 'Size $N$' : 'Tamaño $N$'} value={N} min={4} max={10} step={1} onChange={changeN} format={(v) => String(v)} />
              <Toggle label={en ? 'Break left-right symmetry' : 'Romper la simetría izquierda-derecha'} checked={sym} onChange={setSym} />
            </>
          )}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={run}>
              {en ? 'Solve' : 'Resolver'}
            </Button>
            {!isSud && N <= 9 && <Button onClick={countQ}>{en ? 'Count solutions' : 'Contar soluciones'}</Button>}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label="Variables" value={fmtInt(enc.nVars)} />
          <Readout label={en ? 'Clauses' : 'Cláusulas'} value={fmtInt(enc.clauses.length)} emphasis />
          <Readout label={en ? 'Literals' : 'Literales'} value={fmtInt(lits)} />
          {res && res.sat !== undefined && res.stats.ms > 0 && (
            <Readout label={en ? 'DPLL: decisions / propagations' : 'DPLL: decisiones / propagaciones'} value={`${fmtInt(res.stats.decisions)} / ${fmtInt(res.stats.propagations)}`} />
          )}
          {res && res.stats.ms > 0 && res.sat === true && (
            <Callout tone="good">
              <RichText
                text={
                  isSud
                    ? en ? `**Satisfiable** in ${res.stats.ms < 1 ? '< 1' : Math.round(res.stats.ms)} ms. ${res.unique === true ? 'Blocking this solution makes the CNF unsatisfiable: **the solution is unique**.' : res.unique === false ? 'Blocking this solution remains satisfiable: **there is more than one**.' : ''}` : `**Satisfacible** en ${res.stats.ms < 1 ? '< 1' : Math.round(res.stats.ms)} ms. ${res.unique === true ? 'Al añadir la cláusula que prohíbe esta solución, la CNF pasa a ser insatisfacible: **la solución es única**.' : res.unique === false ? 'Al prohibir esta solución sigue siendo satisfacible: **hay más de una**.' : ''}`
                    : en ? `**Satisfiable** in ${res.stats.ms < 1 ? '< 1' : Math.round(res.stats.ms)} ms: the assignment is a valid placement (check it).` : `**Satisfacible** en ${res.stats.ms < 1 ? '< 1' : Math.round(res.stats.ms)} ms: la valoración es una colocación válida (compruébalo).`
                }
              />
            </Callout>
          )}
          {res && res.sat === false && (
            <Callout tone="warn">
              <RichText text={en ? '**Unsatisfiable**: no assignment satisfies all clauses. The solver proved this without enumerating assignments.' : '**Insatisfacible**: ninguna valoración cumple todas las cláusulas. El resolvedor lo ha demostrado sin enumerar las valoraciones.'} />
            </Callout>
          )}
          {res && res.sat === null && (
            <Callout tone="warn">
              <RichText text={en ? 'The conflict budget ran out without an answer.' : 'El presupuesto de conflictos se agotó sin respuesta.'} />
            </Callout>
          )}
          {res?.count && (
            <Callout tone="info">
              <RichText text={en ? `Solutions: **${res.count.plain}** without symmetry breaking and **${res.count.sym}** with it (the queen in row 1 is in the left half).` : `Soluciones: **${res.count.plain}** sin romper la simetría y **${res.count.sym}** rompiéndola (la reina de la fila 1 en la mitad izquierda).`} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.8rem', alignItems: 'start' }}>
          <div style={{ minWidth: 0 }}>
            <svg viewBox={`${-pad} ${-pad} ${G + 2 * pad} ${G + 2 * pad}`} width="100%" style={{ display: 'block', maxWidth: 400, margin: '0 auto', touchAction: 'manipulation' }} role="img" aria-label={isSud ? (en ? 'Sudoku board' : 'Tablero de Sudoku') : (en ? 'N queens board' : 'Tablero de N reinas')}>
              {Array.from({ length: S * S }, (_, i) => {
                const r = Math.floor(i / S);
                const c = i % S;
                const isSel = i === sel;
                const pe = peer(i);
                const dark = !isSud && (r + c) % 2 === 1;
                const fill = isSel ? 'color-mix(in srgb, var(--accent) 30%, var(--viz-surface))' : pe ? 'color-mix(in srgb, var(--viz-2) 20%, var(--viz-surface))' : dark ? 'color-mix(in srgb, var(--ink-3) 14%, var(--viz-surface))' : 'var(--viz-surface)';
                const gv = isSud ? givens[i] : 0;
                const sv = isSud ? res?.sol?.[i] : 0;
                const q = !isSud && (queens[i] || res?.sol?.[i] === 1);
                return (
                  <g
                    key={i}
                    onClick={() => setSel(i)}
                    style={{ cursor: 'pointer' }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${en ? 'row' : 'fila'} ${r + 1}, ${en ? 'column' : 'columna'} ${c + 1}`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSel(i);
                      }
                    }}
                  >
                    <rect x={r2(c * cell)} y={r2(r * cell)} width={r2(cell)} height={r2(cell)} fill={fill} stroke="var(--line)" strokeWidth={1} />
                    {isSud && (gv > 0 || (sv ?? 0) > 0) && (
                      <text x={r2(c * cell + cell / 2)} y={r2(r * cell + cell / 2 + cell * 0.19)} textAnchor="middle" style={{ font: `${gv > 0 ? 700 : 500} ${r2(cell * 0.55)}px var(--font-sans)`, fill: gv > 0 ? 'var(--ink)' : 'var(--viz-5)', pointerEvents: 'none' }}>
                        {gv > 0 ? gv : sv}
                      </text>
                    )}
                    {q && (
                      <text x={r2(c * cell + cell / 2)} y={r2(r * cell + cell / 2 + cell * 0.22)} textAnchor="middle" style={{ font: `${r2(cell * 0.66)}px var(--font-sans)`, fill: queens[i] ? 'var(--ink)' : 'var(--viz-5)', pointerEvents: 'none' }}>
                        ♛
                      </text>
                    )}
                  </g>
                );
              })}
              {isSud &&
                Array.from({ length: B + 1 }, (_, k) => (
                  <g key={`b${k}`}>
                    <line x1={0} x2={G} y1={r2(k * B * cell)} y2={r2(k * B * cell)} stroke="var(--ink-2)" strokeWidth={2.2} />
                    <line y1={0} y2={G} x1={r2(k * B * cell)} x2={r2(k * B * cell)} stroke="var(--ink-2)" strokeWidth={2.2} />
                  </g>
                ))}
              {sel !== null && <rect x={r2((sel % S) * cell + 1.5)} y={r2(Math.floor(sel / S) * cell + 1.5)} width={r2(cell - 3)} height={r2(cell - 3)} fill="none" stroke="var(--accent)" strokeWidth={3} pointerEvents="none" />}
            </svg>
            {sel !== null && isSud && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', justifyContent: 'center', marginTop: '0.45rem' }} aria-label={en ? 'Clue keypad' : 'Teclado de pistas'}>
                {Array.from({ length: S }, (_, k) => (
                  <Button key={k} onClick={() => setGiven(k + 1)}>
                    {String(k + 1)}
                  </Button>
                ))}
                <Button onClick={() => setGiven(0)}>{en ? 'Clear' : 'Borrar'}</Button>
              </div>
            )}
            {sel !== null && !isSud && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.45rem' }}>
                <Button
                  onClick={() => {
                    const q = [...queens];
                    q[sel] = !q[sel];
                    setQueens(q);
                  }}
                >
                  {queens[sel] ? (en ? 'Remove fixed queen' : 'Quitar la reina fijada') : (en ? 'Fix a queen here' : 'Fijar una reina aquí')}
                </Button>
              </div>
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{en ? 'Clause families' : 'Familias de cláusulas'}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', gap: '0.15rem 0.6rem', font: '0.84rem var(--font-sans)', color: 'var(--ink)', alignItems: 'baseline' }}>
              <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem' }}>{en ? 'family' : 'familia'}</span>
              <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem', textAlign: 'right' }}>total</span>
              <span style={{ color: 'var(--ink-3)', fontSize: '0.75rem', textAlign: 'right' }}>{en ? 'with cell' : 'con la celda'}</span>
              {enc.fams.map((f) => {
                const gi = allNames.indexOf(f.name);
                const col = FAM_COLORS[gi % FAM_COLORS.length];
                return (
                  <FamRow key={f.name} color={col} name={en ? (isSud ? ['Cell: at least one value', 'Row: each value at most once', 'Column: each value at most once', 'Block: each value at most once', 'Cell: at most one value', 'Row, column and block: each value at least once', 'Clues (unit clauses)'] : ['Row: at least one queen', 'Row: at most one queen', 'Column: at most one queen', 'Diagonals: at most one queen', 'Symmetry breaking', 'Fixed queens'])[gi] ?? f.name : f.name} locale={locale} count={f.count} local={breakdown?.per.get(gi) ?? 0} ext={!!f.ext} />
                );
              })}
              <span style={{ fontWeight: 700, borderTop: '1px solid var(--line)', paddingTop: 2 }}>total</span>
              <span style={{ fontWeight: 700, borderTop: '1px solid var(--line)', paddingTop: 2, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtInt(enc.clauses.length)}</span>
              <span style={{ fontWeight: 700, borderTop: '1px solid var(--line)', paddingTop: 2, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{breakdown?.total ?? 0}</span>
            </div>
            <div style={{ marginTop: '0.6rem', font: '0.85rem var(--font-sans)', color: 'var(--ink)', minHeight: 64 }}>
              <RichText text={selTex} />
            </div>
          </div>
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Legend
            items={[
              { label: en ? 'selected cell' : 'celda seleccionada', color: 'var(--accent)', kind: 'dot' },
              { label: en ? 'shares clauses with it' : 'comparte cláusulas con ella', color: 'var(--viz-2)', kind: 'dot' },
              { label: isSud ? (en ? 'value found by solver' : 'valor hallado por el resolvedor') : (en ? 'queen found by solver' : 'reina hallada por el resolvedor'), color: 'var(--viz-5)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

function FamRow({ color, name, count, local, ext, locale }: { color: string; name: string; count: number; local: number; ext: boolean; locale: Locale }) {
  return (
    <>
      <span style={{ display: 'flex', gap: '0.4rem', alignItems: 'baseline', minWidth: 0 }}>
        <span style={{ width: 9, height: 9, borderRadius: 5, background: color, flex: 'none', transform: 'translateY(1px)' }} />
        <span style={{ minWidth: 0 }}>
          {name}
          {ext && <span style={{ color: 'var(--ink-3)' }}> {locale === 'en' ? '(redundant)' : '(redundante)'}</span>}
        </span>
      </span>
      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtInt(count)}</span>
      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: local ? 'var(--ink)' : 'var(--ink-3)' }}>{local}</span>
    </>
  );
}
