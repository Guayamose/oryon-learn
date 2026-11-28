import { useMemo, useState } from 'react';
import { Widget, Readout, Callout, Select, Button, Toggle, Legend, useNarrow, useWidth, r2, VIZ } from '@/widgets/kit';
import { parseClause, showClause, showLit, show, resolventsInfo, unify, normalize, solvedForm, clauseKey, isTautology, prove, renameClause, PROBLEM_CLAUSES, type Clause, type Term } from './lib';

/*
  Interactivo 4 de m10-l16: construye la refutación.
  Pregunta: ¿cómo se encadenan resolución, sustituciones y factorización hasta la cláusula vacía?
  Eliges dos cláusulas (o una consigo misma, o una para factorizar); resolventsInfo (lib.ts) renombra la segunda,
  busca los pares de literales complementarios y muestra el unificador de cada uno o por qué no existe.
  El botón del demostrador ejecuta el bucle de la cláusula dada de la lección (selección por peso) y repite su prueba.
*/

type Origin =
  | { kind: 'axioma' | 'conjetura negada' }
  | { kind: 'resolución'; parents: [number, number]; mgu: [string, Term][]; lits: [string, string] }
  | { kind: 'factor'; parents: [number]; mgu: [string, Term][]; lits: [string, string] };
interface Entry {
  C: Clause;
  origin: Origin;
}
type Key = 'acceso' | 'curiosidad' | 'factor' | 'renombrar';
const PRESETS: Record<Key, { label: string; ax: string[]; neg: string[] }> = {
  acceso: { label: 'Control de accesos', ax: PROBLEM_CLAUSES.acceso.axiomas, neg: PROBLEM_CLAUSES.acceso.negadas },
  curiosidad: { label: 'La curiosidad y el gato (AIMA)', ax: PROBLEM_CLAUSES.curiosidad.axiomas, neg: PROBLEM_CLAUSES.curiosidad.negadas },
  factor: { label: 'Hace falta factorizar', ax: ['p(X) | p(Y)'], neg: ['~p(U) | ~p(V)'] },
  renombrar: { label: 'Hace falta renombrar', ax: ['p(X)'], neg: ['~p(f(X))'] },
};

const NL = String.fromCharCode(10);
const ORIGIN_COLOR = (o: Origin) => (o.kind === 'axioma' ? VIZ(1) : o.kind === 'conjetura negada' ? VIZ(2) : o.kind === 'factor' ? VIZ(7) : VIZ(3));
const sigmaText = (m: [string, Term][], en = false) => (m.length ? `{${m.map(([v, t]) => `${v} ↦ ${show(t)}`).join(', ')}}` : en ? '{ } (already equal)' : '{ } (ya eran iguales)');

function factorInfo(C: Clause) {
  const out: { i: number; j: number; mgu: [string, Term][]; result: Clause }[] = [];
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++) {
      if (C[i].pos !== C[j].pos || C[i].atom.f !== C[j].atom.f) continue;
      const s = unify(C[i].atom, C[j].atom);
      if (s) out.push({ i, j, mgu: solvedForm(s), result: normalize([...C.slice(0, j), ...C.slice(j + 1)], s) });
    }
  return out;
}

function initial(k: Key): Entry[] {
  return [
    ...PRESETS[k].ax.map((s) => ({ C: parseClause(s), origin: { kind: 'axioma' } as Origin })),
    ...PRESETS[k].neg.map((s) => ({ C: parseClause(s), origin: { kind: 'conjetura negada' } as Origin })),
  ];
}

interface TNode {
  id: number;
  x: number;
  depth: number;
  kids: TNode[];
}

export default function RefutationBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const presetsEn: Record<Key, string> = { acceso: 'Access control', curiosidad: 'Curiosity and the cat (AIMA)', factor: 'Factorization required', renombrar: 'Renaming required' };
  const [key, setKey] = useState<Key>('acceso');
  const [entries, setEntries] = useState<Entry[]>(() => initial('acceso'));
  const [sel, setSel] = useState<number[]>([7, 3]);
  const [self, setSelf] = useState(false);
  const [renameOn, setRenameOn] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [axTxt, setAxTxt] = useState(PRESETS.acceso.ax.join(NL));
  const [negTxt, setNegTxt] = useState(PRESETS.acceso.neg.join(NL));
  const [editErr, setEditErr] = useState<string | null>(null);
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(620, 280);

  const load = (k: Key) => {
    setKey(k);
    setEntries(initial(k));
    setSel(k === 'acceso' ? [7, 3] : []);
    setAxTxt(PRESETS[k].ax.join(NL));
    setNegTxt(PRESETS[k].neg.join(NL));
    setEditErr(null);
    setNote(null);
    setSelf(false);
  };
  const reset = () => {
    load('acceso');
    setRenameOn(true);
  };

  const applyEdit = () => {
    try {
      const lines = (t: string) => t.split(NL).map((l) => l.trim()).filter((l) => l && !l.startsWith('%'));
      const ax = lines(axTxt).map((l) => ({ C: normalize(parseClause(l)), origin: { kind: 'axioma' } as Origin }));
      const neg = lines(negTxt).map((l) => ({ C: normalize(parseClause(l)), origin: { kind: 'conjetura negada' } as Origin }));
      if (!neg.length) throw new Error('falta al menos una cláusula de la conjetura negada');
      setEntries([...ax, ...neg]);
      setSel([]);
      setNote(null);
      setEditErr(null);
    } catch (e) {
      setEditErr((e as Error).message);
    }
  };
  const nBase = entries.filter((e) => e.origin.kind === 'axioma' || e.origin.kind === 'conjetura negada').length;

  const emptyIdx = entries.findIndex((e) => e.C.length === 0);
  const pairs = sel.length === 2 || (sel.length === 1 && self) ? resolventsInfo(entries[sel[0]].C, entries[sel.length === 2 ? sel[1] : sel[0]].C, false, renameOn, locale) : [];
  const facts = sel.length === 1 ? factorInfo(entries[sel[0]].C) : [];

  const addEntry = (C: Clause, origin: Origin) => {
    const k = clauseKey(C);
    const dup = entries.findIndex((e) => clauseKey(e.C) === k);
    if (dup >= 0) {
      setNote(en ? `That resolvent is already in the list: it is clause ${dup + 1} (up to variable names).` : `Esa resolvente ya está en la lista: es la cláusula ${dup + 1} (salvo nombres de variables).`);
      return;
    }
    if (isTautology(C)) setNote(en ? 'The resolvent is a tautology: it is valid, but does not help in a refutation.' : 'La resolvente es una tautología: es válida, pero no sirve para nada en una refutación.');
    else setNote(null);
    setEntries((es) => [...es, { C, origin }]);
    setSel([]);
    setSelf(false);
  };

  const click = (i: number) => {
    setNote(null);
    setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : s.length >= 2 ? [i] : [...s, i]));
  };

  const auto = () => {
    const base = entries.filter((e) => e.origin.kind === 'axioma' || e.origin.kind === 'conjetura negada');
    const run = prove(
      base.filter((e) => e.origin.kind === 'axioma').map((e) => e.C),
      base.filter((e) => e.origin.kind === 'conjetura negada').map((e) => e.C),
      { pick: 'peso', selection: false, maxGenerated: 4000 },
    );
    if (run.result !== 'refutación') {
      setNote(en ? `The prover found no refutation (${run.result === 'presupuesto agotado' ? 'budget exhausted' : 'saturated'}). If you edited the knowledge base, the conjecture may not follow.` : `El demostrador no encuentra refutación (${run.result}). Si has editado la base, puede que la conjetura no sea consecuencia.`);
      return;
    }
    const map = new Map<number, number>();
    const out: Entry[] = [...base];
    run.store.forEach((s, id) => {
      if (!Array.isArray(s.parents) && id < base.length) map.set(id, id);
    });
    for (const id of run.proof) {
      if (map.has(id)) continue;
      const s = run.store[id];
      if (!Array.isArray(s.parents)) continue;
      const ps = s.parents.map((p) => map.get(p)!);
      const k = clauseKey(s.C);
      if (ps.length === 1) {
        const f = factorInfo(out[ps[0]].C).find((x) => clauseKey(x.result) === k)!;
        out.push({ C: s.C, origin: { kind: 'factor', parents: [ps[0]], mgu: f.mgu, lits: [showLit(out[ps[0]].C[f.i]), showLit(out[ps[0]].C[f.j])] } });
      } else {
        const r = resolventsInfo(out[ps[0]].C, out[ps[1]].C).find((x) => x.result && clauseKey(x.result) === k)!;
        out.push({ C: s.C, origin: { kind: 'resolución', parents: [ps[0], ps[1]], mgu: r.mgu!, lits: [showLit(out[ps[0]].C[r.i]), showLit(out[ps[1]].C[r.j])] } });
      }
      map.set(id, out.length - 1);
    }
    setEntries(out);
    setSel([]);
    setNote(en ? `The prover found this refutation after generating ${run.stats.generadas} clauses.` : `El demostrador encontró esta refutación tras generar ${run.stats.generadas} cláusulas.`);
  };

  // árbol de la refutación (los nodos compartidos se repiten, como en un árbol de prueba)
  const tree = useMemo(() => {
    if (emptyIdx < 0) return null;
    let leaf = 0;
    let maxD = 0;
    const build = (id: number, depth: number): TNode => {
      maxD = Math.max(maxD, depth);
      const o = entries[id].origin;
      const kids = o.kind === 'resolución' || o.kind === 'factor' ? o.parents.map((p) => build(p, depth + 1)) : [];
      const x = kids.length ? kids.reduce((s, k) => s + k.x, 0) / kids.length : leaf++;
      return { id, x, depth, kids };
    };
    const root = build(emptyIdx, 0);
    return { root, leaves: leaf, depth: maxD };
  }, [entries, emptyIdx]);

  const steps = entries.filter((e) => e.origin.kind === 'resolución' || e.origin.kind === 'factor').length;
  const fs = narrow ? 11.5 : 12.5;

  const renderTree = () => {
    if (!tree) return null;
    const W = width;
    const dx = Math.min(46, (W - 20) / Math.max(1, tree.leaves));
    const dy = narrow ? 34 : 40;
    const H = r2(24 + tree.depth * dy + 18);
    const off = (W - dx * tree.leaves) / 2 + dx / 2;
    const nodes: TNode[] = [];
    const walk = (n: TNode) => {
      nodes.push(n);
      n.kids.forEach(walk);
    };
    walk(tree.root);
    const X = (n: TNode) => r2(off + n.x * dx);
    const Y = (n: TNode) => r2(H - 16 - (tree.depth - n.depth) * dy);
    const R = Math.min(13, dx * 0.42);
    return (
      <svg width={W} height={H} viewBox={`0 0 ${r2(W)} ${H}`} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={en ? 'Refutation tree' : 'Árbol de la refutación'}>
        {nodes.flatMap((n, a) => n.kids.map((k, b) => <line key={`${a}-${b}`} x1={X(n)} y1={Y(n)} x2={X(k)} y2={Y(k)} stroke="var(--ink-3)" strokeWidth={1.2} />))}
        {nodes.map((n, a) => {
          const e = entries[n.id];
          const c = e.C.length === 0 ? VIZ(8) : ORIGIN_COLOR(e.origin);
          return (
            <g key={a}>
              <circle cx={X(n)} cy={Y(n)} r={R} fill={`color-mix(in srgb, ${c} 25%, var(--viz-surface))`} stroke={c} strokeWidth={1.6} />
              <text x={X(n)} y={r2(Y(n) + 4)} textAnchor="middle" fontSize={R > 10 ? 11 : 9} fill="var(--ink)" fontFamily="var(--font-sans)" fontWeight={600}>
                {e.C.length === 0 ? '□' : n.id + 1}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Select two clauses and choose which pair of literals to resolve. With one selected you can factor it or resolve it with itself.' : 'Pulsa dos cláusulas y elige qué par de literales resolver. Con una sola seleccionada puedes factorizarla o resolverla consigo misma.'}
      controls={
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', alignItems: 'center' }}>
          <Select label={en ? 'Knowledge base' : 'Base de conocimiento'} value={key} options={(Object.keys(PRESETS) as Key[]).map((k) => ({ value: k, label: en ? presetsEn[k] : PRESETS[k].label }))} onChange={load} />
          <Toggle label={en ? 'Resolve with itself' : 'Resolver consigo misma'} checked={self} onChange={setSelf} />
          <Toggle label={en ? 'Rename variables' : 'Renombrar variables'} checked={renameOn} onChange={setRenameOn} />
          <Button onClick={() => setEntries((es) => (es.length > nBase ? es.slice(0, -1) : es))}>{en ? 'Undo' : 'Deshacer'}</Button>
          <Button onClick={auto}>{en ? 'Let the prover do it' : 'Que lo haga el demostrador'}</Button>
          <Toggle label={en ? 'Edit the base' : 'Editar la base'} checked={editing} onChange={setEditing} />
        </div>
      }
      readouts={
        <>
          <Readout label={en ? 'Derived steps' : 'Pasos derivados'} value={`${steps}`} emphasis />
          <Readout label={en ? 'Clauses' : 'Cláusulas'} value={`${entries.length}`} />
          <Readout label={en ? 'Status' : 'Estado'} value={emptyIdx >= 0 ? (en ? 'empty clause: refuted' : 'cláusula vacía: refutada') : (en ? 'not yet refuted' : 'sin refutar todavía')} color={emptyIdx >= 0 ? VIZ(8) : undefined} />
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0, display: 'grid', gap: 10 }}>
        {editing && (
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: 8 }}>
              {[
                [en ? 'Axioms, one clause per line (~ is ¬, | is ∨; uppercase variables)' : 'Axiomas, una cláusula por línea (~ es ¬, | es ∨; variables en mayúscula)', axTxt, setAxTxt, 7],
                [en ? 'Negated conjecture' : 'Conjetura negada', negTxt, setNegTxt, 2],
              ].map(([label, val, set, rows]) => (
                <label key={label as string} style={{ display: 'grid', gap: 2, minWidth: 0, font: '12px var(--font-sans)', color: 'var(--ink-2)' }}>
                  {label as string}
                  <textarea
                    value={val as string}
                    rows={rows as number}
                    spellCheck={false}
                    onChange={(e) => (set as (s: string) => void)(e.target.value)}
                    style={{ font: `${fs}px var(--font-mono)`, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--viz-grid)', background: 'var(--viz-surface)', color: 'var(--ink)', minWidth: 0, width: '100%', resize: 'vertical' }}
                  />
                </label>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={applyEdit}>{en ? 'Use this base' : 'Usar esta base'}</Button>
              {editErr && <span style={{ font: '12.5px var(--font-sans)', color: VIZ(8) }}>{en ? 'Could not parse the base; check its syntax and include a negated conjecture.' : `No se puede leer: ${editErr}`}</span>}
            </div>
          </div>
        )}
        <div style={{ display: 'grid', gap: 3, font: `${fs}px var(--font-mono)` }}>
          {entries.map((e, i) => {
            const on = sel.includes(i);
            const o = e.origin;
            return (
              <button
                key={i}
                type="button"
                onClick={() => click(i)}
                aria-pressed={on}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2.2em minmax(0, 1fr) auto',
                  gap: 6,
                  alignItems: 'baseline',
                  textAlign: 'left',
                  padding: '3px 6px',
                  borderRadius: 6,
                  cursor: 'pointer',
                  font: 'inherit',
                  color: 'var(--ink)',
                  border: `${on ? 2 : 1}px solid ${on ? VIZ(5) : 'var(--viz-grid)'}`,
                  background: e.C.length === 0 ? 'color-mix(in srgb, var(--viz-8) 18%, var(--viz-surface))' : on ? 'color-mix(in srgb, var(--viz-5) 12%, var(--viz-surface))' : 'var(--viz-surface)',
                }}
              >
                <span style={{ color: ORIGIN_COLOR(o), fontWeight: 700 }}>{i + 1}</span>
                <span style={{ overflowWrap: 'anywhere' }}>{showClause(e.C)}</span>
                <span style={{ font: `${fs - 1.5}px var(--font-sans)`, color: 'var(--ink-3)', whiteSpace: narrow ? 'normal' : 'nowrap' }}>
                  {o.kind === 'resolución' ? `${en ? 'from' : 'de'} ${o.parents[0] + 1} ${en ? 'and' : 'y'} ${o.parents[1] + 1}` : o.kind === 'factor' ? `factor ${en ? 'of' : 'de'} ${o.parents[0] + 1}` : en ? (o.kind === 'axioma' ? 'axiom' : 'negated conjecture') : o.kind}
                </span>
              </button>
            );
          })}
        </div>
        <Legend
          items={[
            { label: en ? 'axiom' : 'axioma', color: VIZ(1), kind: 'dot' },
            { label: en ? 'negated conjecture' : 'conjetura negada', color: VIZ(2), kind: 'dot' },
            { label: en ? 'resolvent' : 'resolvente', color: VIZ(3), kind: 'dot' },
            { label: 'factor', color: VIZ(7), kind: 'dot' },
          ]}
        />
        {note && <Callout tone="info">{note}</Callout>}
        {sel.length === 0 && emptyIdx < 0 && <Callout tone="info">{en ? 'Start with the negated conjecture: it must ultimately lead to the empty clause.' : 'Empieza por la conjetura negada: es la que tiene que acabar en la cláusula vacía.'}</Callout>}
        {(sel.length === 2 || (sel.length === 1 && self)) && (
          <div style={{ display: 'grid', gap: 4 }}>
            <div style={{ font: '600 12.5px var(--font-sans)', color: 'var(--ink-2)' }}>
              {en ? `Resolve ${sel[0] + 1} with ${sel.length === 2 ? sel[1] + 1 : 'a copy of itself'} ${renameOn ? '(variables of the second have a prime):' : '(without renaming: both clauses share variable names):'}` : `Resolver ${sel[0] + 1} con ${sel.length === 2 ? sel[1] + 1 : 'una copia de sí misma'} ${renameOn ? '(las variables de la segunda llevan una prima):' : '(sin renombrar: las dos cláusulas comparten los nombres de variable):'}`}
            </div>
            {pairs.length === 0 && (
              <Callout tone="warn">{en ? 'No pair of literals has the same predicate and opposite signs: these two clauses have no resolvent.' : 'No hay ningún par de literales con el mismo predicado y signos opuestos: estas dos cláusulas no tienen resolvente.'}</Callout>
            )}
            {pairs.map((p, k) => {
              const A = entries[sel[0]].C;
              const B0 = entries[sel.length === 2 ? sel[1] : sel[0]].C;
              const B = renameOn ? renameClause(B0, "'") : B0;
              const pair = `${showLit(A[p.i])} ${en ? 'with' : 'con'} ${showLit(B[p.j])}`;
              return p.result ? (
                <button
                  key={k}
                  type="button"
                  onClick={() => addEntry(p.result!, { kind: 'resolución', parents: [sel[0], sel.length === 2 ? sel[1] : sel[0]], mgu: p.mgu!, lits: [showLit(A[p.i]), showLit(B[p.j])] })}
                  style={{ textAlign: 'left', padding: '4px 8px', borderRadius: 6, border: `1px solid ${VIZ(3)}`, background: 'color-mix(in srgb, var(--viz-3) 10%, var(--viz-surface))', color: 'var(--ink)', cursor: 'pointer', font: `${fs}px var(--font-sans)`, overflowWrap: 'anywhere' }}
                >
                  {pair}: σ = <span style={{ fontFamily: 'var(--font-mono)' }}>{sigmaText(p.mgu!, en)}</span> → <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{showClause(p.result)}</span>
                </button>
              ) : (
                <div key={k} style={{ padding: '4px 8px', borderRadius: 6, border: `1px dashed ${VIZ(8)}`, font: `${fs}px var(--font-sans)`, color: 'var(--ink-2)', overflowWrap: 'anywhere' }}>
                  {pair}: {en ? 'do not unify.' : 'no se unifican.'} {p.reason}
                </div>
              );
            })}
          </div>
        )}
        {sel.length === 1 && !self && (
          <div style={{ display: 'grid', gap: 4 }}>
            {facts.length === 0 ? (
              <div style={{ font: `${fs}px var(--font-sans)`, color: 'var(--ink-3)' }}>{en ? `Choose another clause to resolve. Clause ${sel[0] + 1} has no two unifiable literals of the same sign, so it has no factors.` : `Elige otra cláusula para resolver. La ${sel[0] + 1} no tiene dos literales del mismo signo que se unifiquen, así que no tiene factores.`}</div>
            ) : (
              facts.map((f, k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => addEntry(f.result, { kind: 'factor', parents: [sel[0]], mgu: f.mgu, lits: [showLit(entries[sel[0]].C[f.i]), showLit(entries[sel[0]].C[f.j])] })}
                  style={{ textAlign: 'left', padding: '4px 8px', borderRadius: 6, border: `1px solid ${VIZ(7)}`, background: 'color-mix(in srgb, var(--viz-7) 10%, var(--viz-surface))', color: 'var(--ink)', cursor: 'pointer', font: `${fs}px var(--font-sans)`, overflowWrap: 'anywhere' }}
                >
                  {en ? 'Factor' : 'Factorizar'} {sel[0] + 1}: {en ? 'unify' : 'unificar'} {showLit(entries[sel[0]].C[f.i])} {en ? 'and' : 'y'} {showLit(entries[sel[0]].C[f.j])} {en ? 'with' : 'con'} σ = <span style={{ fontFamily: 'var(--font-mono)' }}>{sigmaText(f.mgu, en)}</span> → <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{showClause(f.result)}</span>
                </button>
              ))
            )}
          </div>
        )}
        {tree && (
          <div style={{ display: 'grid', gap: 6 }}>
            <Callout tone="good">{en ? 'Empty clause: the base with the negated conjecture is unsatisfiable, so the conjecture follows logically from the base. This is the refutation tree (leaves are axioms or the negated conjecture).' : 'Cláusula vacía: la base con la conjetura negada es insatisfacible, así que la conjetura es consecuencia lógica de la base. Este es el árbol de la refutación (las hojas son axiomas o la conjetura negada).'}</Callout>
            {renderTree()}
            <div style={{ display: 'grid', gap: 2, font: `${fs - 0.5}px var(--font-sans)`, color: 'var(--ink-2)' }}>
              {entries.map((e, i) =>
                e.origin.kind === 'resolución' || e.origin.kind === 'factor' ? (
                  <div key={i} style={{ overflowWrap: 'anywhere' }}>
                    <b>{i + 1}</b> = {e.origin.kind === 'factor' ? `factor ${en ? 'of' : 'de'} ${e.origin.parents[0] + 1}` : `${e.origin.parents[0] + 1} ⊗ ${e.origin.parents[1] + 1}`} {en ? 'on' : 'sobre'} {e.origin.lits[0]} / {e.origin.lits[1]}, σ = <span style={{ fontFamily: 'var(--font-mono)' }}>{sigmaText(e.origin.mgu, en)}</span>
                  </div>
                ) : null,
              )}
            </div>
          </div>
        )}
      </div>
    </Widget>
  );
}
