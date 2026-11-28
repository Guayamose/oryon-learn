import { useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Select, Button, Readout, Callout, RichText, Legend, ControlGroup, useWidth } from '@/widgets/kit';
import {
  clauseKey,
  clauseStr,
  clauseTex,
  defaultNames,
  dpModel,
  dpStep,
  isTaut,
  pigeonNames,
  pivots,
  php,
  r2,
  resolveOn,
  satisfies,
  type Clause,
  type DPStep,
  type Names,
} from './lib';

/*
  Interactivo 1 de m01-l19: derivar la cláusula vacía.
  Pregunta: ¿cómo se demuestra que un conjunto de cláusulas no tiene modelo, y qué pasa si sí lo tiene?
  Las cláusulas son fichas. Arrastrar una sobre otra (o pulsar dos seguidas) las resuelve si tienen exactamente un
  par de literales complementarios; el resolvente baja al grafo de la prueba unido a sus premisas. Al llegar a □ se
  resalta la refutación. «Eliminar una variable» aplica un paso de Davis-Putnam (todos los resolventes sobre esa
  variable y retirada de las cláusulas que la contienen): es la demostración de la completitud hecha a mano. Si se
  eliminan todas sin llegar a □, la herramienta reconstruye un modelo hacia atrás y lo comprueba.
*/

interface Preset {
  label: string;
  n: number;
  F: Clause[];
  names: Names;
}
const PRESETS: Record<string, Preset> = {
  cuatro: { label: 'Cuatro cláusulas', n: 3, F: [[1, 2], [1, -2], [-1, 3], [-1, -3]], names: defaultNames },
  ciclo: { label: 'Ciclo de implicaciones', n: 3, F: [[1, 2, 3], [-1, 2], [-2, 3], [-3, 1], [-1, -2, -3]], names: defaultNames },
  php: { label: 'Palomar: 3 palomas, 2 huecos', n: 6, F: php(3, 2), names: pigeonNames(2) },
  sat: { label: 'Satisfacible (4 variables)', n: 4, F: [[1, 2], [-1, 3], [-2, -3], [3, 4], [-1, -4], [-2, 4]], names: defaultNames },
};

interface GNode {
  c: Clause;
  parents: [number, number] | null;
  pivot: number;
  via: 'ini' | 'man' | 'dp';
  retired: boolean;
  level: number;
}
interface State {
  nodes: GNode[];
  steps: DPStep[];
  /** cláusulas activas antes del primer paso de eliminación y tras cada uno */
  sizes: number[];
}
type Msg = { tone: 'info' | 'good' | 'warn'; text: string } | null;

const CH = 28; // alto de ficha
const MAX_NODES = 140;

const initState = (p: Preset): State => ({
  nodes: p.F.map((c) => ({ c, parents: null, pivot: 0, via: 'ini', retired: false, level: 0 })),
  steps: [],
  sizes: [],
});

export default function ResolutionBuilder({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [pk, setPk] = useState('cuatro');
  const P = PRESETS[pk];
  const nm = P.names;
  const [st, setSt] = useState<State>(() => initState(PRESETS.cuatro));
  const [hist, setHist] = useState<State[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [suggest, setSuggest] = useState<[number, number] | null>(null);
  const [drag, setDrag] = useState<{ i: number; x0: number; y0: number; dx: number; dy: number; moved: boolean } | null>(null);
  const [dropOn, setDropOn] = useState<number | null>(null);
  const [elimVar, setElimVar] = useState<string>('auto');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [wref, width] = useWidth<HTMLDivElement>(640);
  const W = Math.max(300, Math.round(width));
  const fs = W < 470 ? 12 : 13;

  const nodes = st.nodes;
  const active = nodes.map((n) => !n.retired);
  const emptyIdx = nodes.findIndex((n) => n.c.length === 0);
  const remainingVars = useMemo(() => {
    const s = new Set<number>();
    nodes.forEach((n) => !n.retired && n.c.forEach((l) => s.add(Math.abs(l))));
    return [...s].sort((a, b) => a - b);
  }, [nodes]);
  const finishedSat = emptyIdx < 0 && remainingVars.length === 0 && st.steps.length > 0;

  // antecesores de □: la refutación
  const proofSet = useMemo(() => {
    const s = new Set<number>();
    if (emptyIdx < 0) return s;
    const go = (i: number) => {
      if (s.has(i)) return;
      s.add(i);
      const p = nodes[i].parents;
      if (p) {
        go(p[0]);
        go(p[1]);
      }
    };
    go(emptyIdx);
    return s;
  }, [nodes, emptyIdx]);
  const proofSteps = [...proofSet].filter((i) => nodes[i].parents).length;

  const model = useMemo(() => (finishedSat ? dpModel(nodes.map((n) => n.c), st.steps, P.n) : null), [finishedSat, nodes, st.steps, P.n]);
  const modelOk = model ? P.F.every((c) => satisfies(c, (v) => model[v])) : false;

  // ---------- disposición: filas por nivel, fichas en flujo ----------
  const layout = useMemo(() => {
    const wOf = (c: Clause) => r2(Math.max(36, clauseStr(c, nm).length * (fs * 0.53) + 18));
    const byLevel = new Map<number, number[]>();
    nodes.forEach((n, i) => {
      if (!byLevel.has(n.level)) byLevel.set(n.level, []);
      byLevel.get(n.level)!.push(i);
    });
    const pos: { x: number; y: number; w: number }[] = Array(nodes.length);
    let y = 22;
    const levels = [...byLevel.keys()].sort((a, b) => a - b);
    for (const L of levels) {
      const ids = byLevel.get(L)!;
      const rows: number[][] = [[]];
      let acc = 0;
      for (const i of ids) {
        const w = wOf(nodes[i].c);
        if (acc + w > W - 16 && rows[rows.length - 1].length) {
          rows.push([]);
          acc = 0;
        }
        rows[rows.length - 1].push(i);
        acc += w + 10;
      }
      for (const row of rows) {
        const tot = row.reduce((s, i) => s + wOf(nodes[i].c), 0) + 10 * (row.length - 1);
        let x = (W - tot) / 2;
        for (const i of row) {
          const w = wOf(nodes[i].c);
          pos[i] = { x: r2(x + w / 2), y: r2(y), w };
          x += w + 10;
        }
        y += CH + 14;
      }
      y += 16;
    }
    return { pos, H: Math.max(150, r2(y - 4)) };
  }, [nodes, W, fs, nm]);
  const { pos, H } = layout;

  // ---------- acciones ----------
  const commit = (next: State) => {
    setHist((h) => [...h.slice(-40), st]);
    setSt(next);
    setSuggest(null);
  };
  const load = (k: string) => {
    setPk(k);
    setSt(initState(PRESETS[k]));
    setHist([]);
    setSel(null);
    setMsg(null);
    setSuggest(null);
    setElimVar('auto');
  };

  const tryResolve = (i: number, j: number) => {
    const a = nodes[i];
    const b = nodes[j];
    if (i === j) return;
    if (a.retired || b.retired) {
      setMsg({ tone: 'warn', text: en ? 'That clause was retired when its variable was eliminated and is no longer active.' : 'Esa cláusula está retirada por la eliminación de su variable: ya no forma parte del conjunto activo.' });
      return;
    }
    const pv = pivots(a.c, b.c);
    const A = clauseTex(a.c, nm);
    const B = clauseTex(b.c, nm);
    if (pv.length === 0) {
      setMsg({ tone: 'warn', text: en ? `$${A}$ and $${B}$ have no complementary literals: there is no resolvent.` : `$${A}$ y $${B}$ no tienen ningún literal complementario: no hay resolvente.` });
      return;
    }
    if (pv.length > 1) {
      const r = resolveOn(a.c, b.c, pv[0]);
      setMsg({
        tone: 'warn',
        text: en ? `There are ${pv.length} complementary pairs (${pv.map((v) => `$${nm.tex(v)}$`).join(', ')}). Resolving one leaves the other in both polarities: $${clauseTex(r, nm)}$ is a tautology and adds nothing.` : `Hay ${pv.length} pares complementarios (${pv.map((v) => `$${nm.tex(v)}$`).join(', ')}). Resolver sobre uno deja el otro en las dos polaridades: $${clauseTex(r, nm)}$ es una tautología y no aporta nada.`,
      });
      return;
    }
    const r = resolveOn(a.c, b.c, pv[0]);
    const k = clauseKey(r);
    const dup = nodes.findIndex((n, q) => active[q] && clauseKey(n.c) === k);
    if (dup >= 0) {
      setMsg({ tone: 'info', text: en ? `The resolvent $${clauseTex(r, nm)}$ is already in the set.` : `El resolvente $${clauseTex(r, nm)}$ ya está en el conjunto.` });
      setSel(dup);
      return;
    }
    if (nodes.length >= MAX_NODES) {
      setMsg({ tone: 'warn', text: en ? 'The graph reached its maximum size. Undo steps or reset.' : 'El grafo ha llegado a su tamaño máximo. Deshaz pasos o restablece.' });
      return;
    }
    const node: GNode = { c: r, parents: [i, j], pivot: pv[0], via: 'man', retired: false, level: Math.max(a.level, b.level) + 1 };
    commit({ ...st, nodes: [...nodes, node] });
    setMsg(
      r.length === 0
        ? { tone: 'good', text: en ? `$${A}$ and $${B}$ are contradictory: their resolvent on $${nm.tex(pv[0])}$ is the empty clause $\\square$.` : `$${A}$ y $${B}$ son contradictorias: su resolvente sobre $${nm.tex(pv[0])}$ es la cláusula vacía $\\square$.` }
        : { tone: 'info', text: en ? `$\\operatorname{Res}_{${nm.tex(pv[0])}}$: from $${A}$ and $${B}$ we derive $${clauseTex(r, nm)}$.` : `$\\operatorname{Res}_{${nm.tex(pv[0])}}$: de $${A}$ y $${B}$ se deduce $${clauseTex(r, nm)}$.` },
    );
  };

  // variable a eliminar: la elegida o la que minimiza el crecimiento |pos|·|neg| − |pos| − |neg|
  const bestVar = (S: State) => {
    let best = 0;
    let bc = Infinity;
    const act = S.nodes.map((n) => !n.retired);
    const vars = new Set<number>();
    S.nodes.forEach((n) => !n.retired && n.c.forEach((l) => vars.add(Math.abs(l))));
    for (const v of [...vars].sort((a, b) => a - b)) {
      let p = 0;
      let q = 0;
      S.nodes.forEach((n, i) => {
        if (!act[i]) return;
        if (n.c.includes(v)) p++;
        else if (n.c.includes(-v)) q++;
      });
      const cost = p * q - p - q;
      if (cost < bc) {
        bc = cost;
        best = v;
      }
    }
    return best;
  };
  const eliminate = (S: State, v: number): State => {
    const all = S.nodes.map((n) => n.c);
    const act = S.nodes.map((n) => !n.retired);
    const step = dpStep(all, act, v);
    const lv = Math.max(0, ...S.nodes.map((n) => n.level));
    const ns = S.nodes.map((n, i) => (step.pos.includes(i) || step.neg.includes(i) ? { ...n, retired: true } : n));
    for (const a of step.added) ns.push({ c: a.clause, parents: a.parents, pivot: v, via: 'dp', retired: false, level: lv + 1 });
    const count = (xs: GNode[]) => xs.filter((n) => !n.retired).length;
    const sizes = S.sizes.length ? S.sizes : [count(S.nodes)];
    return { nodes: ns, steps: [...S.steps, step], sizes: [...sizes, count(ns)] };
  };
  const describe = (s: DPStep) => en ? `Eliminate $${nm.tex(s.v)}$: ${s.pos.length} clauses with $${nm.tex(s.v)}$ and ${s.neg.length} with $\\lnot ${nm.tex(s.v)}$ give ${s.pos.length * s.neg.length} pairs, ${s.added.length} new resolvents${s.tautologies ? ` and ${s.tautologies} discarded tautologies` : ''}. ${s.pos.length + s.neg.length} clauses are retired.` : `Eliminar $${nm.tex(s.v)}$: ${s.pos.length} cláusulas con $${nm.tex(s.v)}$ por ${s.neg.length} con $\\lnot ${nm.tex(s.v)}$ dan ${s.pos.length * s.neg.length} pares, ${s.added.length} resolventes nuevos${s.tautologies ? ` y ${s.tautologies} tautologías descartadas` : ''}. Se retiran ${s.pos.length + s.neg.length} cláusulas.`;

  const doEliminate = () => {
    if (emptyIdx >= 0 || !remainingVars.length) return;
    const v = elimVar === 'auto' || !remainingVars.includes(Number(elimVar)) ? bestVar(st) : Number(elimVar);
    const next = eliminate(st, v);
    if (next.nodes.length > MAX_NODES) {
      setMsg({ tone: 'warn', text: en ? 'That step would grow the graph too much: this memory explosion led to Davis-Putnam elimination being abandoned in 1962.' : 'Ese paso haría crecer demasiado el grafo: es la explosión de memoria que hizo abandonar la eliminación de Davis-Putnam en 1962.' });
      return;
    }
    commit(next);
    setElimVar('auto');
    setMsg({ tone: next.nodes.some((n) => n.c.length === 0) ? 'good' : 'info', text: describe(next.steps[next.steps.length - 1]) });
  };
  const saturate = () => {
    let S = st;
    let guard = 0;
    while (guard++ < 40) {
      if (S.nodes.some((n) => n.c.length === 0 && !n.retired)) break;
      const vars = new Set<number>();
      S.nodes.forEach((n) => !n.retired && n.c.forEach((l) => vars.add(Math.abs(l))));
      if (!vars.size) break;
      const next = eliminate(S, bestVar(S));
      if (next.nodes.length > MAX_NODES) {
        setMsg({ tone: 'warn', text: en ? 'Saturation stopped: the graph would grow too large.' : 'La saturación se ha detenido: el grafo crecería demasiado.' });
        break;
      }
      S = next;
    }
    if (S !== st) commit(S);
    const k = S.steps.length - st.steps.length;
    if (k > 0) setMsg({ tone: 'info', text: en ? `${k} Davis-Putnam elimination steps.` : `${k} pasos de eliminación de Davis-Putnam.` });
  };
  const doSuggest = () => {
    let best: [number, number] | null = null;
    let bl = Infinity;
    const keys = new Set(nodes.filter((_, i) => active[i]).map((n) => clauseKey(n.c)));
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        if (!active[i] || !active[j]) continue;
        const pv = pivots(nodes[i].c, nodes[j].c);
        if (pv.length !== 1) continue;
        const r = resolveOn(nodes[i].c, nodes[j].c, pv[0]);
        if (isTaut(r) || keys.has(clauseKey(r))) continue;
        if (r.length < bl) {
          bl = r.length;
          best = [i, j];
        }
      }
    setSuggest(best);
    setMsg(best ? { tone: 'info', text: en ? `Try $${clauseTex(nodes[best[0]].c, nm)}$ and $${clauseTex(nodes[best[1]].c, nm)}$: they give the shortest new resolvent.` : `Prueba con $${clauseTex(nodes[best[0]].c, nm)}$ y $${clauseTex(nodes[best[1]].c, nm)}$: dan el resolvente nuevo más corto.` } : { tone: 'info', text: en ? 'No pair gives a new resolvent: the set is saturated.' : 'No queda ningún par que dé un resolvente nuevo: el conjunto está saturado.' });
  };

  // ---------- arrastre ----------
  const toSvg = (e: RPE) => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const r = svg.getBoundingClientRect();
    const k = W / r.width;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  };
  const hit = (x: number, y: number, except: number) => {
    for (let i = 0; i < nodes.length; i++) {
      if (i === except || !pos[i]) continue;
      const p = pos[i];
      if (Math.abs(x - p.x) <= p.w / 2 + 4 && Math.abs(y - p.y) <= CH / 2 + 4) return i;
    }
    return null;
  };
  const onDown = (e: RPE, i: number) => {
    const [x, y] = toSvg(e);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ i, x0: x, y0: y, dx: 0, dy: 0, moved: false });
  };
  const onMove = (e: RPE) => {
    if (!drag) return;
    const [x, y] = toSvg(e);
    const dx = x - drag.x0;
    const dy = y - drag.y0;
    const moved = drag.moved || Math.hypot(dx, dy) > 5;
    setDrag({ ...drag, dx, dy, moved });
    if (moved) setDropOn(hit(x, y, drag.i));
  };
  const onUp = (e: RPE) => {
    if (!drag) return;
    const i = drag.i;
    if (drag.moved) {
      const [x, y] = toSvg(e);
      const j = hit(x, y, i);
      if (j !== null) tryResolve(i, j);
      setSel(null);
    } else click(i);
    setDrag(null);
    setDropOn(null);
  };
  const click = (i: number) => {
    if (sel === null) setSel(i);
    else if (sel === i) setSel(null);
    else {
      tryResolve(sel, i);
      setSel(null);
    }
  };

  // ---------- lecturas ----------
  const focus = drag?.moved ? drag.i : hover ?? sel;
  const related = new Set<number>();
  if (focus !== null && nodes[focus]) {
    related.add(focus);
    nodes[focus].parents?.forEach((p) => related.add(p));
    nodes.forEach((n, k) => n.parents?.includes(focus) && related.add(k));
  }
  const fnode = focus !== null ? nodes[focus] : null;
  const preview = drag?.moved && dropOn !== null ? (() => {
    const pv = pivots(nodes[drag.i].c, nodes[dropOn].c);
    if (pv.length !== 1) return pv.length ? (en ? 'tautology' : 'tautología') : (en ? 'no pivot' : 'sin pivote');
    return clauseStr(resolveOn(nodes[drag.i].c, nodes[dropOn].c, pv[0]), nm);
  })() : null;

  const nIni = nodes.filter((n) => n.via === 'ini').length;
  const nDer = nodes.length - nIni;
  const nRet = nodes.filter((n) => n.retired).length;
  const varOptions = [{ value: 'auto', label: en ? 'smallest growth' : 'la que menos crece' }, ...remainingVars.map((v) => ({ value: String(v), label: nm.str(v) }))];

  const status: Msg = emptyIdx >= 0
    ? { tone: 'good', text: en ? `**Unsatisfiable.** Derived $\\square$: the highlighted refutation uses ${proofSteps} resolution steps and ${[...proofSet].filter((i) => !nodes[i].parents).length} initial clauses.` : `**Insatisfacible.** $\\square$ derivada: la refutación resaltada usa ${proofSteps} resoluciones y ${[...proofSet].filter((i) => !nodes[i].parents).length} cláusulas de partida.` }
    : finishedSat && model
      ? { tone: modelOk ? 'good' : 'warn', text: en ? `**Satisfiable.** All variables eliminated without reaching $\\square$. Model reconstructed backwards: ${Array.from({ length: P.n }, (_, k) => `$${nm.tex(k + 1)} = ${model[k + 1] ? 1 : 0}$`).join(', ')}. ${modelOk ? `Satisfies all ${P.F.length} initial clauses ✓` : 'Some clause fails ✗'}` : `**Satisfacible.** Eliminadas todas las variables sin llegar a $\\square$. Modelo reconstruido hacia atrás: ${Array.from({ length: P.n }, (_, k) => `$${nm.tex(k + 1)} = ${model[k + 1] ? 1 : 0}$`).join(', ')}. ${modelOk ? `Satisface las ${P.F.length} cláusulas de partida ✓` : 'Falla alguna cláusula ✗'}` }
      : null;

  const edgeColor = (child: number) => (proofSet.has(child) ? 'var(--viz-8)' : nodes[child].via === 'dp' ? 'var(--viz-7)' : 'var(--viz-1)');

  return (
    <Widget
      locale={locale}
      onReset={() => load(pk)}
      hint={en ? 'Drag one clause onto another, or click two in succession, to resolve them. Look for the empty clause □.' : 'Arrastra una cláusula sobre otra, o pulsa dos seguidas, para resolverlas. Busca la cláusula vacía □.'}
      controls={
        <>
          <Select label={en ? 'Clause set' : 'Conjunto de cláusulas'} value={pk} options={Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? ({ cuatro: 'Four clauses', ciclo: 'Implication cycle', php: 'Pigeonhole: 3 pigeons, 2 holes', sat: 'Satisfiable (4 variables)' } as Record<string, string>)[k] ?? p.label : p.label }))} onChange={load} />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={doSuggest} disabled={emptyIdx >= 0}>
              {en ? 'Suggest a pair' : 'Sugerir un par'}
            </Button>
            <Button
              onClick={() => {
                if (!hist.length) return;
                setSt(hist[hist.length - 1]);
                setHist(hist.slice(0, -1));
                setMsg(null);
                setSel(null);
              }}
              disabled={!hist.length}
            >
              {en ? 'Undo' : 'Deshacer'}
            </Button>
          </div>
          <ControlGroup title={en ? 'Davis-Putnam: eliminate variables' : 'Davis-Putnam: eliminar variables'}>
            <Select label="Variable" value={elimVar} options={varOptions} onChange={setElimVar} />
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.4rem' }}>
              <Button onClick={doEliminate} disabled={emptyIdx >= 0 || !remainingVars.length}>
                {en ? 'Eliminate' : 'Eliminar'}
              </Button>
              <Button variant="primary" onClick={saturate} disabled={emptyIdx >= 0 || !remainingVars.length}>
                {en ? 'Saturate' : 'Saturar'}
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Clauses: initial / derived / retired' : 'Cláusulas: de partida / derivadas / retiradas'} value={`${nIni} / ${nDer} / ${nRet}`} />
          <Readout label={en ? 'Eliminated variables' : 'Variables eliminadas'} value={st.steps.length ? st.steps.map((s) => nm.str(s.v)).join(', ') : (en ? 'none' : 'ninguna')} />
          {fnode && (
            <Readout
              label={fnode.parents ? (en ? 'Tile: resolvent' : 'Ficha: resolvente') : (en ? 'Tile: initial clause' : 'Ficha: cláusula de partida')}
              value={fnode.parents ? `${clauseStr(fnode.c, nm)}  ⟵  (${clauseStr(nodes[fnode.parents[0]].c, nm)}) ${en ? 'and' : 'y'} (${clauseStr(nodes[fnode.parents[1]].c, nm)}) ${en ? 'on' : 'sobre'} ${nm.str(fnode.pivot)}` : clauseStr(fnode.c, nm)}
            />
          )}
          {preview && <Readout label={en ? 'On drop' : 'Al soltar'} value={preview} emphasis />}
          {msg && (
            <Callout tone={msg.tone}>
              <RichText text={msg.text} />
            </Callout>
          )}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={wref} style={{ minWidth: 0 }}>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          width="100%"
          style={{ display: 'block', background: 'var(--viz-surface)', border: '1px solid var(--line)', borderRadius: 8, touchAction: drag ? 'none' : 'pan-y', userSelect: 'none' }}
          role="img"
          aria-label={en ? 'Resolution proof graph' : 'Grafo de la prueba por resolución'}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerLeave={() => {
            setDrag(null);
            setDropOn(null);
          }}
        >
          {nodes.map((n, k) => {
            if (!n.parents || !pos[k]) return null;
            const hi = related.has(k) && focus !== null;
            const inProof = proofSet.has(k);
            return n.parents.map((p, t) => {
              const a = pos[p];
              const b = pos[k];
              const y1 = r2(a.y + CH / 2);
              const y2 = r2(b.y - CH / 2);
              const my = r2((y1 + y2) / 2);
              return (
                <path
                  key={`${k}-${t}`}
                  d={`M ${a.x} ${y1} C ${a.x} ${my} ${b.x} ${my} ${b.x} ${y2}`}
                  fill="none"
                  stroke={edgeColor(k)}
                  strokeWidth={inProof || hi ? 2.2 : 1.2}
                  opacity={inProof || hi ? 0.95 : emptyIdx >= 0 ? 0.12 : 0.35}
                />
              );
            });
          })}
          {nodes.map((n, i) => {
            const p = pos[i];
            if (!p) return null;
            const isDrag = drag?.moved && drag.i === i;
            const tx = isDrag ? r2(drag!.dx) : 0;
            const ty = isDrag ? r2(drag!.dy) : 0;
            const empty = n.c.length === 0;
            const selected = sel === i || (suggest !== null && suggest.includes(i));
            const target = dropOn === i;
            const dim = n.retired || (emptyIdx >= 0 && !proofSet.has(i));
            const stroke = empty ? 'var(--viz-8)' : selected || target ? 'var(--accent)' : proofSet.has(i) ? 'var(--viz-8)' : n.via === 'ini' ? 'var(--ink-3)' : n.via === 'dp' ? 'var(--viz-7)' : 'var(--viz-1)';
            return (
              <g
                key={i}
                transform={`translate(${r2(p.x - p.w / 2 + tx)} ${r2(p.y - CH / 2 + ty)})`}
                style={{ cursor: n.retired ? 'default' : 'grab' }}
                opacity={dim ? 0.38 : 1}
                onPointerDown={(e) => !n.retired && onDown(e, i)}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                tabIndex={0}
                role="button"
                aria-label={`${en ? 'Clause' : 'Cláusula'} ${clauseStr(n.c, nm)}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (!n.retired) click(i);
                  }
                }}
              >
                <rect
                  width={p.w}
                  height={CH}
                  rx={empty ? 14 : 6}
                  fill={empty ? 'var(--viz-8)' : 'var(--bg)'}
                  stroke={stroke}
                  strokeWidth={selected || target ? 2.6 : proofSet.has(i) ? 2 : 1.4}
                  strokeDasharray={n.retired ? '4 3' : undefined}
                />
                <text x={r2(p.w / 2)} y={r2(CH / 2 + (empty ? fs + 8 : fs) * 0.36)} textAnchor="middle" style={{ font: `${empty ? 700 : 500} ${empty ? fs + 8 : fs}px var(--font-sans)`, fill: empty ? 'var(--bg)' : 'var(--ink)', pointerEvents: 'none' }}>
                  {clauseStr(n.c, nm)}
                </text>
              </g>
            );
          })}
        </svg>
        <div style={{ marginTop: '0.45rem' }}>
          <Legend
            items={[
              { label: en ? 'initial clause' : 'cláusula de partida', color: 'var(--ink-3)', kind: 'line' },
              { label: en ? 'manual resolvent' : 'resolvente a mano', color: 'var(--viz-1)', kind: 'line' },
              { label: en ? 'Davis-Putnam resolvent' : 'resolvente de Davis-Putnam', color: 'var(--viz-7)', kind: 'line' },
              { label: en ? 'refutation' : 'refutación', color: 'var(--viz-8)', kind: 'line' },
            ]}
          />
        </div>
        {st.sizes.length > 0 && (
          <div style={{ marginTop: '0.35rem', font: '0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>
            {en ? 'Active clauses after each elimination:' : 'Cláusulas activas tras cada eliminación:'} {st.sizes.join(' → ')}
          </div>
        )}
      </div>
    </Widget>
  );
}
