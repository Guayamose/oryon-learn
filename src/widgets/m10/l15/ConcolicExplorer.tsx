import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Readout, Callout, Toggle, Button, Select, Legend, useNarrow, useWidth, VIZ, r2, rng } from '@/widgets/kit';
import { compile, PARSER_SRC, PARSER_NOTES, concolicRun, solve, atomText, setText, pathKey, hex, negCmp, M32, type Inputs, type Run, type Atom } from './lib';

/*
  Interactivo 1 de m10-l15: explorador concólico.
  Pregunta: ¿cómo encuentra la ejecución concólica la entrada que dispara el desbordamiento, y por qué el fuzzing no?
  El programa es el analizador de cabeceras del laboratorio 1. Cada ejecución es concreta (enteros de 32 bits) y, a la
  sombra, registra la condición de camino. Al negar una condición, el solver propio (uniones de intervalos para
  restricciones (x + c) ⋈ k, exacto para este programa) da la entrada siguiente. El árbol de la derecha es el de todos
  los caminos del programa (calculado al explorar exhaustivamente con el mismo solver): en color, los que ya has recorrido.
  Con «aritmética ideal» las restricciones se resuelven en los enteros sin desbordamiento y la rama del fallo desaparece.
*/

const P = compile(PARSER_SRC);
const NAMES = ['magic', 'ver', 'len'] as const;
const SEEDS: Record<string, { label: string; inp: Inputs }> = {
  valida: { label: 'Cabecera válida (v3, 16 bytes)', inp: { magic: 0x4f52594e, ver: 3, len: 16 } },
  ceros: { label: 'Todo ceros', inp: { magic: 0, ver: 0, len: 0 } },
  antigua: { label: 'Versión 2, 100 bytes', inp: { magic: 0x4f52594e, ver: 2, len: 100 } },
};
const LEAF_LABEL = (r: Run) => (r.fail !== null ? 'fallo' : r.result === 1 ? 'rechaza' : r.result === 2 ? 'depuración' : 'acepta');

interface Hist {
  inp: Inputs;
  run: Run;
}
type Query = { text: string; sat: boolean; detail: string } | null;

/** Trie de caminos: nodos = condiciones (línea), hojas = resultado. */
interface TNode {
  line: number;
  label: string;
  kids: Partial<Record<'T' | 'F', TNode | TLeaf>>;
}
interface TLeaf {
  leaf: string;
  key: string;
}
const isLeaf = (x: TNode | TLeaf): x is TLeaf => 'leaf' in x;

function negate(a: Atom): Atom {
  return { ...a, cmp: negCmp[a.cmp], taken: !a.taken };
}

/** Explora todos los caminos (búsqueda generacional exhaustiva) y devuelve sus ejecuciones y los prefijos infactibles. */
function exploreAll(wrap: boolean, seed: Inputs) {
  const runs = new Map<string, Run>();
  const infeasible: { prefix: Atom[]; neg: Atom }[] = [];
  const work: { inp: Inputs; bound: number }[] = [{ inp: seed, bound: 0 }];
  let execs = 0;
  let queries = 0;
  const order: { inp: Inputs; run: Run }[] = [];
  while (work.length && execs < 64) {
    const { inp, bound } = work.pop()!;
    const run = concolicRun(P, inp);
    execs++;
    order.push({ inp, run });
    runs.set(pathKey(run), run);
    for (let j = bound; j < run.pathCond.length; j++) {
      const atoms = [...run.pathCond.slice(0, j), negate(run.pathCond[j])];
      const s = solve(atoms, inp, wrap);
      queries++;
      if (s.sat) work.push({ inp: s.model, bound: j + 1 });
      else infeasible.push({ prefix: run.pathCond.slice(0, j), neg: negate(run.pathCond[j]) });
    }
  }
  return { runs, infeasible, execs, queries, order };
}

const COND_LABEL: Record<number, string> = {
  3: 'magic = «ORYN»',
  4: 'ver < 3',
  5: 'ver > 9',
  6: 'ver = 1',
  8: 'len + 8 > 64',
  9: 'len ≤ 56',
  12: 'len > 64',
  13: 'len ≤ 64',
};
// sentido «verdadero» de cada condición tal como la escribe COND_LABEL (la línea 3 es magic ≠ … en el código)
const LABEL_IS_NEGATED: Record<number, boolean> = { 3: true };

function buildTrie(runs: Map<string, Run>, infeasible: { prefix: Atom[]; neg: Atom }[]): TNode | null {
  let root: TNode | null = null;
  const getRoot = (): TNode | null => root;
  const nodeFor = (parent: TNode | null, dir: 'T' | 'F' | null, a: Atom): TNode => {
    if (!parent) {
      root = root ?? { line: a.line, label: COND_LABEL[a.line] ?? `l. ${a.line + 1}`, kids: {} };
      return root;
    }
    const ex = parent.kids[dir!];
    if (ex && !isLeaf(ex)) return ex;
    const n: TNode = { line: a.line, label: COND_LABEL[a.line] ?? `l. ${a.line + 1}`, kids: {} };
    parent.kids[dir!] = n;
    return n;
  };
  const dirOf = (a: Atom): 'T' | 'F' => ((LABEL_IS_NEGATED[a.line] ? !a.taken : a.taken) ? 'T' : 'F');
  for (const [key, r] of runs) {
    let cur: TNode | null = null;
    let d: 'T' | 'F' | null = null;
    for (const a of r.pathCond) {
      cur = nodeFor(cur, d, a);
      d = dirOf(a);
    }
    if (cur && d) cur.kids[d] = { leaf: LEAF_LABEL(r), key };
  }
  for (const { prefix, neg } of infeasible) {
    let cur: TNode | null = getRoot();
    for (let i = 1; i < prefix.length && cur; i++) {
      const nx: TNode | TLeaf | undefined = cur.kids[dirOf(prefix[i - 1])];
      cur = nx && !isLeaf(nx) ? nx : null;
    }
    if (!cur) continue;
    if (prefix.length) {
      const nx: TNode | TLeaf | undefined = cur.kids[dirOf(prefix[prefix.length - 1])];
      if (!nx || isLeaf(nx)) continue;
      cur = nx;
    }
    const d = dirOf(neg);
    if (!cur.kids[d]) cur.kids[d] = { leaf: 'infactible', key: `inf${cur.line}${d}` };
  }
  return root;
}

const LEAF_COLOR: Record<string, string> = { fallo: VIZ(8), rechaza: 'var(--ink-3)', acepta: VIZ(3), 'depuración': VIZ(7), infactible: 'var(--ink-3)' };

function parseNum(s: string): number | null {
  const t = s.trim();
  const v = /^0x[0-9a-f]+$/i.test(t) ? parseInt(t, 16) : /^\d+$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(v) && v >= 0 && v <= M32 ? v : null;
}

export default function ConcolicExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const notesEn: Record<number, string> = { 3: '“ORYN”', 6: 'dead code: here ver ≥ 3', 7: '8-byte header', 8: 'length check', 9: 'copy len bytes to buf + 8; buf has 64', 13: 'copy len bytes to buf' };
  const leavesEn: Record<string, string> = { fallo: 'failure', rechaza: 'reject', 'depuración': 'debug', acepta: 'accept', infactible: 'infeasible' };
  const narrow = useNarrow();
  const [seedKey, setSeedKey] = useState('valida');
  const [wrap, setWrap] = useState(true);
  const [hist, setHist] = useState<Hist[]>(() => [{ inp: SEEDS.valida.inp, run: concolicRun(P, SEEDS.valida.inp) }]);
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(NAMES.map((n) => [n, fmt(SEEDS.valida.inp[n])])));
  const [query, setQuery] = useState<Query>(null);
  const [queries, setQueries] = useState(0);
  const [fuzz, setFuzz] = useState<{ n: number; paths: number; fails: number } | null>(null);
  const [treeRef, treeW] = useWidth<HTMLDivElement>(360, 240);

  const cur = hist[hist.length - 1];
  const full = useMemo(() => exploreAll(wrap, SEEDS.valida.inp), [wrap]);
  const trie = useMemo(() => buildTrie(full.runs, full.infeasible), [full]);
  const visited = new Set(hist.map((h) => pathKey(h.run)));
  const curKey = pathKey(cur.run);
  const failHit = hist.find((h) => h.run.fail !== null);

  const runWith = (inp: Inputs) => {
    const run = concolicRun(P, inp);
    setHist((h) => [...h, { inp, run }]);
    setDraft(Object.fromEntries(NAMES.map((n) => [n, fmt(inp[n])])));
  };

  const negateAt = (j: number) => {
    const pc = cur.run.pathCond;
    const atoms = [...pc.slice(0, j), negate(pc[j])];
    const s = solve(atoms, cur.inp, wrap);
    setQueries((q) => q + 1);
    const text = atoms.map(atomText).join(' ∧ ');
    if (!s.sat) {
      setQuery({ text, sat: false, detail: en ? (wrap ? 'Unsatisfiable: this branch cannot be reached with this path prefix.' : 'Unsatisfiable over ideal integers: without overflow, len + 8 ≤ 64 requires len ≤ 56.') : (wrap ? 'Insatisfacible: esa rama no se puede alcanzar con este prefijo de camino.' : 'Insatisfacible en los enteros ideales: sin desbordamiento, len + 8 ≤ 64 obliga a len ≤ 56.') });
      return;
    }
    const v = pc[j].v;
    setQuery({ text, sat: true, detail: en ? `Satisfiable: ${v} ∈ ${setText(s.sets[v] ?? [])}. New input: ${v} = ${fmt(s.model[v])}.` : `Satisfacible: ${v} ∈ ${setText(s.sets[v] ?? [])}. Nueva entrada: ${v} = ${fmt(s.model[v])}.` });
    runWith(s.model);
  };

  const autoExplore = () => {
    const r = exploreAll(wrap, cur.inp);
    setHist((h) => [...h, ...r.order.slice(1)]);
    setQueries((q) => q + r.queries);
    setQuery({ text: en ? `${r.execs} executions, ${r.queries} queries` : `${r.execs} ejecuciones, ${r.queries} consultas`, sat: true, detail: en ? 'Generational search from the current input: in each execution negate each condition above the inherited bound and execute each new input.' : 'Búsqueda generacional desde la entrada actual: en cada ejecución se niega cada condición por encima de la cota heredada y se ejecuta cada entrada nueva.' });
    const last = r.order[r.order.length - 1].inp;
    setDraft(Object.fromEntries(NAMES.map((n) => [n, fmt(last[n])])));
  };

  const runFuzz = () => {
    const g = rng(2026);
    const paths = new Set<string>();
    let fails = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) {
      const inp: Inputs = { magic: Math.floor(g.uniform() * 2 ** 32), ver: Math.floor(g.uniform() * 2 ** 32), len: Math.floor(g.uniform() * 2 ** 32) };
      const r = concolicRun(P, inp);
      paths.add(pathKey(r));
      if (r.fail !== null) fails++;
    }
    setFuzz({ n, paths: paths.size, fails });
  };

  const reset = () => {
    setSeedKey('valida');
    setWrap(true);
    setHist([{ inp: SEEDS.valida.inp, run: concolicRun(P, SEEDS.valida.inp) }]);
    setDraft(Object.fromEntries(NAMES.map((n) => [n, fmt(SEEDS.valida.inp[n])])));
    setQuery(null);
    setQueries(0);
    setFuzz(null);
  };

  const applyDraft = () => {
    const inp: Inputs = {};
    for (const n of NAMES) {
      const v = parseNum(draft[n]);
      if (v === null) return;
      inp[n] = v;
    }
    setQuery(null);
    runWith(inp);
  };

  /* ---------------- código ---------------- */
  const execLines = new Set(cur.run.trace);
  const outcome = new Map<number, boolean>();
  cur.run.pathCond.forEach((a) => outcome.set(a.line, a.taken));
  const codeFont = narrow ? 11 : 12.5;
  const lineStyle = (i: number): CSSProperties => {
    const isFail = cur.run.fail === i;
    return {
      display: 'grid',
      gridTemplateColumns: '1.6em minmax(0, 1fr)',
      gap: 6,
      padding: '0 6px',
      borderRadius: 4,
      background: isFail ? `color-mix(in srgb, ${VIZ(8)} 22%, transparent)` : execLines.has(i) ? `color-mix(in srgb, ${VIZ(1)} 13%, transparent)` : 'transparent',
      color: execLines.has(i) || isFail ? 'var(--ink)' : 'var(--ink-3)',
      font: `${codeFont}px/1.55 var(--font-mono)`,
      whiteSpace: 'pre-wrap',
      fontVariantLigatures: 'none',
      fontFeatureSettings: '"calt" 0, "liga" 0',
      overflowWrap: 'anywhere',
    };
  };

  /* ---------------- árbol ---------------- */
  const tree = useMemo(() => {
    if (!trie) return null;
    const nodes: { x: number; y: number; label: string; leaf?: string; key?: string }[] = [];
    const edges: { x1: number; y1: number; x2: number; y2: number; dir: 'T' | 'F'; key?: string }[] = [];
    let leafIdx = 0;
    let maxDepth = 0;
    const lay = (n: TNode | TLeaf, depth: number): { x: number; y: number; keys: string[] } => {
      maxDepth = Math.max(maxDepth, depth);
      if (isLeaf(n)) {
        const x = leafIdx++;
        nodes.push({ x, y: depth, label: n.leaf, leaf: n.leaf, key: n.key });
        return { x, y: depth, keys: [n.key] };
      }
      const kidsOut: { x: number; y: number; dir: 'T' | 'F'; keys: string[] }[] = [];
      for (const d of ['T', 'F'] as const) {
        const k = n.kids[d];
        if (k) kidsOut.push({ ...lay(k, depth + 1), dir: d });
      }
      const x = kidsOut.reduce((a, k) => a + k.x, 0) / Math.max(1, kidsOut.length);
      nodes.push({ x, y: depth, label: n.label });
      kidsOut.forEach((k) => edges.push({ x1: x, y1: depth, x2: k.x, y2: k.y, dir: k.dir, key: k.keys.join('|') }));
      return { x, y: depth, keys: kidsOut.flatMap((k) => k.keys) };
    };
    lay(trie, 0);
    return { nodes, edges, leaves: leafIdx, maxDepth };
  }, [trie]);

  const W = treeW;
  const rowH = narrow ? 40 : 46;
  const H = tree ? (tree.maxDepth + 1) * rowH + 26 : 100;
  const px = (x: number) => r2(24 + (x + 0.5) * ((W - 48) / Math.max(1, tree?.leaves ?? 1)) - (W - 48) / Math.max(1, tree?.leaves ?? 1) / 2);
  const py = (y: number) => r2(14 + y * rowH);
  const edgeVisited = (key?: string) => !!key && key.split('|').some((k) => visited.has(k));
  const edgeCurrent = (key?: string) => !!key && key.split('|').includes(curKey);

  const totalPaths = [...full.runs.keys()].length;
  const visitedReal = [...visited].filter((k) => full.runs.has(k)).length;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Negate a path condition: the solver finds and executes an input that reverses it. Start with the last one.' : 'Niega una condición del camino: el solver busca una entrada que la invierta y la ejecuta. Empieza por la última.'}
      controls={
        <>
          <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: narrow ? 'repeat(3, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr)) auto', gap: 8, alignItems: 'end' }}>
            {NAMES.map((n) => (
              <label key={n} style={{ display: 'grid', gap: 2, font: '12px var(--font-sans)', color: 'var(--ink-2)', minWidth: 0 }}>
                {n}
                <input
                  value={draft[n]}
                  spellCheck={false}
                  aria-label={en ? `input ${n}` : `entrada ${n}`}
                  onChange={(e) => setDraft((d) => ({ ...d, [n]: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && applyDraft()}
                  style={{
                    font: '13px var(--font-mono)',
                    padding: '3px 6px',
                    borderRadius: 5,
                    border: `1px solid ${parseNum(draft[n]) === null ? VIZ(8) : 'var(--viz-grid)'}`,
                    background: 'var(--viz-surface)',
                    color: 'var(--ink)',
                    minWidth: 0,
                    width: '100%',
                  }}
                />
              </label>
            ))}
            <Button onClick={applyDraft}>{en ? 'Run' : 'Ejecutar'}</Button>
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px 14px', alignItems: 'center' }}>
            <Select
              label={en ? 'Seed' : 'Semilla'}
              value={seedKey}
              options={Object.entries(SEEDS).map(([value, s]) => ({ value, label: en ? ({ valida: 'Valid header (v3, 16 bytes)', ceros: 'All zeros', antigua: 'Version 2, 100 bytes' } as Record<string, string>)[value] : s.label }))}
              onChange={(k) => {
                setSeedKey(k);
                setQuery(null);
                runWith(SEEDS[k].inp);
              }}
            />
            <Toggle label={en ? '32-bit integers (otherwise ideal arithmetic)' : 'Enteros de 32 bits (si no, aritmética ideal)'} checked={wrap} onChange={(b) => { setWrap(b); setQuery(null); }} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Button variant="primary" onClick={() => negateAt(cur.run.pathCond.length - 1)} disabled={!cur.run.pathCond.length}>
              {en ? 'Negate the last condition' : 'Negar la última condición'}
            </Button>
            <Button onClick={autoExplore}>{en ? 'Explore all (generational)' : 'Explorar todo (generacional)'}</Button>
            <Button onClick={runFuzz}>{en ? '20,000 random inputs' : '20 000 entradas aleatorias'}</Button>
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Executions · queries' : 'Ejecuciones · consultas'} value={`${hist.length} · ${queries}`} emphasis />
          <Readout label={en ? 'Paths visited' : 'Caminos recorridos'} value={`${visitedReal} ${en ? 'of' : 'de'} ${totalPaths}`} />
          <Readout label={en ? 'Failure' : 'Fallo'} value={failHit ? `len = ${hex(failHit.inp.len)} (ver = ${failHit.inp.ver})` : (en ? 'not yet' : 'todavía no')} color={failHit ? VIZ(8) : undefined} />
          {fuzz && <Readout label="Fuzzing" value={en ? `${fuzz.n} inputs: ${fuzz.paths} path${fuzz.paths === 1 ? '' : 's'}, ${fuzz.fails} failures` : `${fuzz.n} entradas: ${fuzz.paths} camino${fuzz.paths === 1 ? '' : 's'}, ${fuzz.fails} fallos`} />}
        </>
      }
    >
      <div style={{ display: 'grid', gap: 10, minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.05fr)', gap: 12 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'Program (executed lines in blue)' : 'Programa (en azul, lo ejecutado)'}</div>
            <div style={{ border: '1px solid var(--viz-grid)', borderRadius: 6, padding: '4px 0' }}>
              {P.lines.map((l, i) => (
                <div key={i} style={lineStyle(i)}>
                  <span style={{ color: 'var(--ink-3)', textAlign: 'right' }}>{i + 1}</span>
                  <span>
                    {l}
                    {outcome.has(i) && (
                      <span style={{ marginLeft: 8, font: `600 ${codeFont - 1}px var(--font-sans)`, color: cur.run.fail === i ? VIZ(8) : outcome.get(i) ? VIZ(3) : VIZ(2) }}>
                        {P.prog.find((x) => x.line === i)?.op === 'assert' ? (outcome.get(i) ? (en ? '✓ holds' : '✓ se cumple') : (en ? '✗ fails' : '✗ falla')) : outcome.get(i) ? (en ? '→ jumps' : '→ salta') : (en ? '→ continues' : '→ sigue')}
                      </span>
                    )}
                    {PARSER_NOTES[i] && !narrow && <span style={{ color: 'var(--ink-3)' }}>{`  # ${en ? notesEn[i] : PARSER_NOTES[i]}`}</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ minWidth: 0, display: 'grid', gap: 8, alignContent: 'start' }}>
            <div>
              <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? 'Path condition of the last execution' : 'Condición de camino de la última ejecución'}</div>
              <div style={{ display: 'grid', gap: 3 }}>
                {cur.run.pathCond.length === 0 && <span style={{ font: '12px var(--font-sans)', color: 'var(--ink-3)' }}>{en ? 'empty' : 'vacía'}</span>}
                {cur.run.pathCond.map((a, j) => (
                  <div key={j} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 6, alignItems: 'center' }}>
                    <span style={{ font: `${narrow ? 11.5 : 12.5}px var(--font-mono)`, color: 'var(--ink)', overflowWrap: 'anywhere' }}>
                      <span style={{ color: 'var(--ink-3)' }}>{`π${j + 1} `}</span>
                      {atomText(a)}
                      <span style={{ color: 'var(--ink-3)', font: '11px var(--font-sans)' }}>{`  l. ${a.line + 1}${a.kind === 'assert' ? (en ? ', assertion' : ', aserción') : ''}`}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => negateAt(j)}
                      style={{
                        font: '600 11.5px var(--font-sans)',
                        padding: '2px 8px',
                        borderRadius: 5,
                        border: `1px solid ${j === cur.run.pathCond.length - 1 ? 'var(--accent)' : 'var(--viz-grid)'}`,
                        background: 'var(--viz-surface)',
                        color: 'var(--ink-2)',
                        cursor: 'pointer',
                      }}
                    >
                      {en ? 'negate' : 'negar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
            {query && (
              <Callout tone={query.sat ? 'good' : 'warn'}>
                <span style={{ font: '12px var(--font-mono)', overflowWrap: 'anywhere' }}>{query.text}</span>
                <br />
                {query.detail}
              </Callout>
            )}
            {!query && (
              <Callout tone="info">
                {cur.run.fail !== null
                  ? (en ? 'This input violates the assertion on line 10: the copy writes outside buf.' : 'Esta entrada viola la aserción de la línea 10: la copia escribe fuera de buf.')
                  : (en ? 'Each row is an input constraint satisfied by this execution. Negating πᵢ keeps π₁ … πᵢ₋₁ and reverses πᵢ.' : 'Cada fila es una restricción sobre las entradas que esta ejecución ha cumplido. Negar πᵢ conserva π₁ … πᵢ₋₁ e invierte πᵢ.')}
              </Callout>
            )}
          </div>
        </div>
        <div ref={treeRef} style={{ minWidth: 0 }}>
          <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)', marginBottom: 2 }}>
            {en ? `Execution tree (${wrap ? '32-bit integers' : 'ideal arithmetic'}): ${totalPaths} feasible paths` : `Árbol de ejecución (${wrap ? 'enteros de 32 bits' : 'aritmética ideal'}): ${totalPaths} caminos factibles`}
          </div>
          {tree && (
            <svg width={W} height={H} role="img" aria-label={en ? 'Parser execution tree' : 'Árbol de ejecución del analizador'} style={{ display: 'block' }}>
              {tree.edges.map((e, i) => {
                const vis = edgeVisited(e.key);
                const now = edgeCurrent(e.key);
                return (
                  <g key={i}>
                    <line x1={px(e.x1)} y1={py(e.y1)} x2={px(e.x2)} y2={py(e.y2)} stroke={now ? VIZ(1) : vis ? 'var(--ink-2)' : 'var(--viz-grid)'} strokeWidth={now ? 3 : vis ? 1.8 : 1.2} strokeDasharray={vis || now ? undefined : '4 3'} />
                    <text x={r2((px(e.x1) + px(e.x2)) / 2 + (e.dir === 'T' ? -7 : 7))} y={r2((py(e.y1) + py(e.y2)) / 2)} textAnchor="middle" style={{ font: '10px var(--font-sans)', fill: 'var(--ink-3)' }}>
                      {e.dir === 'T' ? (en ? 'yes' : 'sí') : 'no'}
                    </text>
                  </g>
                );
              })}
              {tree.nodes.map((n, i) => {
                if (n.leaf) {
                  const col = LEAF_COLOR[n.leaf] ?? 'var(--ink-3)';
                  const vis = n.key ? visited.has(n.key) : false;
                  return (
                    <g key={i}>
                      {n.leaf === 'infactible' ? (
                        <text x={px(n.x)} y={r2(py(n.y) + 4)} textAnchor="middle" style={{ font: '700 13px var(--font-sans)', fill: 'var(--ink-3)' }}>
                          ×
                        </text>
                      ) : (
                        <rect x={r2(px(n.x) - 6)} y={r2(py(n.y) - 6)} width={12} height={12} rx={2} fill={vis ? col : 'var(--viz-surface)'} stroke={col} strokeWidth={1.6} />
                      )}
                      <text x={px(n.x)} y={r2(py(n.y) + 18)} textAnchor="middle" style={{ font: `${narrow ? 9 : 10.5}px var(--font-sans)`, fill: n.leaf === 'fallo' ? VIZ(8) : 'var(--ink-2)' }}>
                        {narrow && n.leaf === 'infactible' ? 'inf.' : narrow && n.leaf === 'depuración' ? (en ? 'dbg.' : 'dep.') : en ? leavesEn[n.leaf] : n.leaf}
                      </text>
                    </g>
                  );
                }
                return (
                  <g key={i}>
                    <circle cx={px(n.x)} cy={py(n.y)} r={5} fill="var(--viz-surface)" stroke="var(--ink-2)" strokeWidth={1.4} />
                    <text x={r2(px(n.x) + 8)} y={r2(py(n.y) - 6)} style={{ font: `${narrow ? 9.5 : 11}px var(--font-mono)`, fill: 'var(--ink)', paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3, strokeLinejoin: 'round' }}>
                      {n.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
          <Legend
            items={[
              { label: en ? 'last execution path' : 'camino de la última ejecución', color: VIZ(1), kind: 'line' },
              { label: en ? 'already visited' : 'ya recorrido', color: 'var(--ink-2)', kind: 'line' },
              { label: en ? 'not visited' : 'sin recorrer', color: 'var(--viz-grid)', kind: 'dash' },
              { label: en ? 'failure' : 'fallo', color: VIZ(8), kind: 'area' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}

function fmt(x: number) {
  return x > 0xffff ? hex(x) : String(x);
}
