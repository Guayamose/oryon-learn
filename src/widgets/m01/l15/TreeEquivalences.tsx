import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Button, Readout, Callout, RichText, ControlGroup, Select, useWidth, useNarrow, rng, r2 } from '@/widgets/kit';
import { MATH_FONT, ek, parseKey, componentsOf, findCycle, bfsPath, cycleEdges, adjacency, countSimplePaths, circlePos, type Edge } from './lib';

/*
  Interactivo 1 de m01-l15: cuándo un grafo es un árbol.
  Pregunta: ¿qué relación hay entre «conexo», «acíclico» y «n − 1 aristas»?
  El lector pone y quita aristas pulsando pares de vértices. Cuatro distintivos se encienden según el grafo sea conexo,
  acíclico, tenga n − 1 aristas y tenga un único camino entre cada par. Un registro de las 8 combinaciones de las tres
  primeras propiedades muestra que las tres con «exactamente dos» no aparecen nunca: dos cualesquiera implican la tercera.
  Cada arista que se añade o se quita explica su efecto: une componentes, cierra un ciclo (que se resalta), desconecta
  o rompe un ciclo. La lectura m − n + c (número ciclomático) es 0 exactamente en los grafos acíclicos.
*/

type Combo = string; // 'CAE' con 1/0

interface Action {
  text: string;
  /** aristas que resaltar (un ciclo cerrado o el camino alternativo) */
  hi: string[];
  tone: 'info' | 'good' | 'warn';
}

const START_N = 7;
const START_EDGES: Edge[] = [
  [0, 1],
  [1, 2],
  [1, 3],
  [3, 4],
  [4, 5],
  [4, 6],
];

function randomTree(n: number, seed: number): Edge[] {
  // árbol aleatorio: cada vértice nuevo se cuelga de uno anterior, con etiquetas barajadas
  const r = rng(seed).uniform;
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const out: Edge[] = [];
  for (let i = 1; i < n; i++) out.push([perm[i], perm[Math.floor(r() * i)]]);
  return out;
}

const PRESETS: Record<string, { label: string; n: number; edges: Edge[] }> = {
  arbol: { label: 'Un árbol', n: 7, edges: START_EDGES },
  trampa: {
    label: 'Trampa: n − 1 aristas',
    n: 7,
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
      [3, 4],
      [4, 5],
      [5, 3],
    ],
  },
  bosque: {
    label: 'Bosque de tres árboles',
    n: 8,
    edges: [
      [0, 1],
      [1, 2],
      [3, 4],
      [5, 6],
      [6, 7],
    ],
  },
  ciclo: {
    label: 'Un ciclo',
    n: 6,
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
    ],
  },
  vacio: { label: 'Sin aristas', n: 7, edges: [] },
};

const comboOf = (C: boolean, A: boolean, E: boolean): Combo => `${+C}${+A}${+E}`;
const ALL_COMBOS: Combo[] = ['111', '110', '101', '011', '100', '010', '001', '000'];

export default function TreeEquivalences({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [n, setN] = useState(START_N);
  const [edges, setEdges] = useState<Set<string>>(() => new Set(START_EDGES.map(([a, b]) => ek(a, b))));
  const [sel, setSel] = useState<number | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [seen, setSeen] = useState<Set<Combo>>(() => new Set(['111']));
  const [preset, setPreset] = useState('arbol');
  const [seed, setSeed] = useState(3);
  const [boxRef, W] = useWidth<HTMLDivElement>(560);
  const narrow = useNarrow();

  const E = useMemo(() => [...edges].map(parseKey), [edges]);
  const { comp, count: c } = useMemo(() => componentsOf(n, E), [n, E]);
  const m = E.length;
  const connected = c === 1;
  const acyclic = m - n + c === 0;
  const nm1 = m === n - 1;
  const isTree = connected && acyclic;

  const cyc = useMemo(() => (acyclic ? null : findCycle(n, E)), [acyclic, n, E]);

  // testigo de «camino único»: un par sin camino o un par con dos caminos
  const witness = useMemo(() => {
    const parts: string[] = [];
    if (!connected) {
      const u = comp.indexOf(0);
      const v = comp.findIndex((x) => x !== 0);
      parts.push(en ? `there is no path between ${u + 1} and ${v + 1}` : `entre ${u + 1} y ${v + 1} no hay ningún camino`);
    }
    if (cyc) {
      const u = cyc[0];
      const v = cyc[1];
      const k = countSimplePaths(adjacency(n, E), u, v, 999);
      parts.push(en ? `there are ${k >= 999 ? 'more than 998' : k} simple paths between ${u + 1} and ${v + 1}` : `entre ${u + 1} y ${v + 1} hay ${k >= 999 ? 'más de 998' : k} caminos simples`);
    }
    return parts;
  }, [connected, comp, cyc, n, E, en]);

  const record = (nextN: number, next: Set<string>) => {
    const ee = [...next].map(parseKey);
    const cc = componentsOf(nextN, ee).count;
    const key = comboOf(cc === 1, ee.length - nextN + cc === 0, ee.length === nextN - 1);
    setSeen((s) => (s.has(key) ? s : new Set([...s, key])));
  };

  const toggle = (a: number, b: number) => {
    const k = ek(a, b);
    const next = new Set(edges);
    if (next.has(k)) {
      next.delete(k);
      const ee = [...next].map(parseKey);
      const p = bfsPath(n, ee, a, b);
      if (p)
        setAction({
          text: en ? `Removing $\\{${a + 1}, ${b + 1}\\}$ breaks a cycle: ${a + 1} and ${b + 1} remain connected by another path (highlighted). The number of components does not change.` : `Quitar $\\{${a + 1}, ${b + 1}\\}$ rompe un ciclo: ${a + 1} y ${b + 1} siguen unidos por otro camino (resaltado). El número de componentes no cambia.`,
          hi: p.slice(1).map((v, i) => ek(p[i], v)),
          tone: 'info',
        });
      else
        setAction({
          text: en ? `Removing $\\{${a + 1}, ${b + 1}\\}$ disconnects: it was the only path between ${a + 1} and ${b + 1}. There is now one more component.` : `Quitar $\\{${a + 1}, ${b + 1}\\}$ desconecta: era el único camino entre ${a + 1} y ${b + 1}. Ahora hay una componente más.`,
          hi: [],
          tone: 'warn',
        });
    } else {
      const p = bfsPath(n, E, a, b);
      next.add(k);
      if (p) {
        const cy = [...p];
        setAction({
          text: en ? `Adding $\\{${a + 1}, ${b + 1}\\}$ closes cycle ${[...cy, cy[0]].map((v) => v + 1).join(' → ')}: there was already a path from ${a + 1} to ${b + 1}.` : `Añadir $\\{${a + 1}, ${b + 1}\\}$ cierra el ciclo ${[...cy, cy[0]].map((v) => v + 1).join(' → ')}: ya había un camino de ${a + 1} a ${b + 1}.`,
          hi: cycleEdges(cy),
          tone: 'warn',
        });
      } else
        setAction({
          text: en ? `Adding $\\{${a + 1}, ${b + 1}\\}$ joins two different components: it cannot create a cycle.` : `Añadir $\\{${a + 1}, ${b + 1}\\}$ une dos componentes distintas: no puede crear ningún ciclo.`,
          hi: [k],
          tone: 'good',
        });
    }
    setEdges(next);
    setPreset('custom');
    record(n, next);
  };

  const clickVertex = (v: number) => {
    if (sel === null) setSel(v);
    else if (sel === v) setSel(null);
    else {
      toggle(sel, v);
      setSel(null);
    }
  };

  const load = (nn: number, ee: Edge[], keepSeen = true) => {
    const next = new Set(ee.map(([a, b]) => ek(a, b)));
    setN(nn);
    setEdges(next);
    setSel(null);
    setAction(null);
    if (keepSeen) record(nn, next);
  };

  const reset = () => {
    load(START_N, START_EDGES, false);
    setSeen(new Set(['111']));
    setPreset('arbol');
    setSeed(3);
  };

  // geometría
  const H = narrow ? 300 : 340;
  const R = Math.min(W / 2 - 34, H / 2 - 30);
  const pos = circlePos(n, W / 2, H / 2, R);
  const hiSet = new Set(action?.hi.filter((k) => edges.has(k)) ?? []);
  const actionCycleAlive = action?.tone === 'warn' && action.hi.length > 0 && action.hi.every((k) => edges.has(k));
  const cycSet = new Set(actionCycleAlive ? action!.hi : cyc ? cycleEdges(cyc) : []);
  const compColor = (v: number) => (c > 1 ? `var(--viz-${[1, 2, 3, 7, 5, 4, 6, 8][comp[v] % 8]})` : 'var(--viz-1)');

  const badge = (ok: boolean, label: string, detail: string) => (
    <div
      style={{
        minWidth: 0,
        border: `1.5px solid ${ok ? 'var(--success-ink)' : 'var(--line-strong)'}`,
        background: ok ? 'color-mix(in srgb, var(--success-ink) 12%, var(--surface))' : 'var(--surface-2)',
        borderRadius: 10,
        padding: '0.3rem 0.45rem',
        opacity: ok ? 1 : 0.8,
      }}
    >
      <div style={{ font: '650 0.82rem var(--font-sans)', color: ok ? 'var(--success-ink)' : 'var(--ink-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {ok ? '✓' : '✗'} {label}
      </div>
      <div style={{ fontSize: '0.74rem', color: 'var(--ink-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{detail}</div>
    </div>
  );

  const uniquePath = isTree;
  const current = comboOf(connected, acyclic, nm1);

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Select two vertices to add or remove their edge. Look for a graph with exactly two of the first three properties.' : 'Pulsa dos vértices para poner o quitar la arista entre ellos. Busca un grafo con exactamente dos de las tres primeras propiedades.'}
      controls={
        <>
          <Select
            label={en ? 'Examples' : 'Ejemplos'}
            value={preset}
            options={[...(preset === 'custom' ? [{ value: 'custom', label: en ? 'Your graph' : 'Tu grafo' }] : []), ...Object.entries(PRESETS).map(([k, p]) => ({ value: k, label: en ? p.label.replace('Un árbol', 'A tree').replace('Trampa: n − 1 aristas', 'Trap: n − 1 edges').replace('Bosque de tres árboles', 'Forest of three trees').replace('Un ciclo', 'A cycle').replace('Sin aristas', 'No edges') : p.label }))]}
            onChange={(k) => {
              if (k === 'custom') return;
              setPreset(k);
              load(PRESETS[k].n, PRESETS[k].edges);
            }}
          />
          <Slider
            label={en ? 'Vertices $n$' : 'Vértices $n$'}
            value={n}
            min={3}
            max={9}
            step={1}
            onChange={(v) => {
              const keep = E.filter(([a, b]) => a < v && b < v);
              setPreset('custom');
              load(v, keep);
            }}
          />
          <ControlGroup>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              <Button
                variant="primary"
                onClick={() => {
                  const s = seed + 1;
                  setSeed(s);
                  setPreset('custom');
                  load(n, randomTree(n, s));
                }}
              >
                {en ? 'Random tree' : 'Árbol aleatorio'}
              </Button>
              <Button
                onClick={() => {
                  setPreset('custom');
                  load(n, []);
                }}
              >
                {en ? 'Clear' : 'Vaciar'}
              </Button>
            </div>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'edges $m$' : 'aristas $m$'} value={String(m)} />
          <Readout label={en ? 'components $c$' : 'componentes $c$'} value={String(c)} />
          <Readout label={en ? '$m - n + c$ (independent cycles)' : '$m - n + c$ (ciclos independientes)'} value={String(m - n + c)} emphasis={m - n + c === 0} />
          <Readout label={en ? 'Is it a tree?' : '¿Es un árbol?'} value={isTree ? (en ? 'yes' : 'sí') : 'no'} emphasis={isTree} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: '0.35rem', marginBottom: '0.4rem' }}>
        {badge(connected, en ? 'Connected' : 'Conexo', c === 1 ? (en ? 'one component' : 'una componente') : `${c} ${en ? 'components' : 'componentes'}`)}
        {badge(acyclic, en ? 'Acyclic' : 'Acíclico', acyclic ? (en ? 'no cycle' : 'ningún ciclo') : en ? `${m - n + c} independent cycle${m - n + c === 1 ? '' : 's'}` : `${m - n + c} ciclo${m - n + c === 1 ? '' : 's'} independiente${m - n + c === 1 ? '' : 's'}`)}
        {badge(nm1, en ? 'n − 1 edges' : 'n − 1 aristas', `m = ${m}, n − 1 = ${n - 1}`)}
        {badge(uniquePath, en ? 'Unique path' : 'Camino único', uniquePath ? (en ? 'between every pair' : 'entre cada par') : witness[0] ? (en ? 'fails for a pair' : 'falla en algún par') : '')}
      </div>
      <div ref={boxRef} style={{ width: '100%' }}>
        <svg width={W} height={H} role="img" aria-label={en ? `Graph with ${n} vertices and ${m} edges` : `Grafo con ${n} vértices y ${m} aristas`} style={{ display: 'block', touchAction: 'manipulation' }}>
          {E.map(([a, b]) => {
            const k = ek(a, b);
            const inCyc = cycSet.has(k);
            const isHi = hiSet.has(k) && !inCyc;
            return (
              <g key={k} onClick={() => toggle(a, b)} style={{ cursor: 'pointer' }}>
                <line x1={pos[a][0]} y1={pos[a][1]} x2={pos[b][0]} y2={pos[b][1]} stroke="transparent" strokeWidth={14} />
                <line
                  x1={pos[a][0]}
                  y1={pos[a][1]}
                  x2={pos[b][0]}
                  y2={pos[b][1]}
                  stroke={inCyc ? 'var(--viz-8)' : isHi ? 'var(--viz-3)' : 'var(--ink-2)'}
                  strokeWidth={inCyc || isHi ? 3.4 : 2}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {sel !== null &&
            pos.map((p, v) =>
              v === sel ? null : (
                <line key={`g${v}`} x1={pos[sel][0]} y1={pos[sel][1]} x2={p[0]} y2={p[1]} stroke="var(--accent)" strokeWidth={1} strokeDasharray="3 4" opacity={0.45} pointerEvents="none" />
              ),
            )}
          {pos.map((p, v) => {
            const col = compColor(v);
            const isSel = sel === v;
            return (
              <g
                key={v}
                role="button"
                tabIndex={0}
                aria-label={`${en ? 'vertex' : 'vértice'} ${v + 1}${isSel ? (en ? ', selected' : ', seleccionado') : ''}`}
                onClick={() => clickVertex(v)}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    clickVertex(v);
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none' }}
              >
                {isSel && <circle cx={p[0]} cy={p[1]} r={21} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
                <circle cx={p[0]} cy={p[1]} r={15} fill={`color-mix(in srgb, ${col} 22%, var(--surface))`} stroke={col} strokeWidth={2} />
                <text x={p[0]} y={r2(p[1] + 5.5)} textAnchor="middle" style={{ font: `16px ${MATH_FONT}`, fill: 'var(--ink)', pointerEvents: 'none' }}>
                  {v + 1}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ minHeight: '2.6rem', marginTop: '0.2rem' }}>
        {action ? (
          <Callout tone={action.tone}>
            <RichText text={action.text} />
          </Callout>
        ) : (
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)', padding: '0.3rem 0.25rem' }}>
            {isTree ? (en ? 'This is a tree: all four properties hold. Add or remove an edge and see what changes.' : 'Es un árbol: las cuatro propiedades se cumplen a la vez. Añade una arista o quita una y mira qué se apaga.') : `${en ? 'Unique path' : 'Camino único'}: ${witness.join('; ')}.`}
          </div>
        )}
      </div>
      <div style={{ marginTop: '0.5rem', border: '1px solid var(--line)', borderRadius: 10, padding: '0.5rem 0.6rem', background: 'var(--surface-2)' }}>
        <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink)', marginBottom: '0.35rem' }}>
          <RichText text={en ? 'Combinations of **C** (connected), **A** (acyclic) and **E** ($m = n - 1$) seen so far. The failing property is crossed out.' : 'Combinaciones de **C** (conexo), **A** (acíclico) y **E** ($m = n - 1$) que has visto. Tachada, la propiedad que falla.'} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(4, minmax(0, 1fr))' : 'repeat(8, minmax(0, 1fr))', gap: '0.3rem' }}>
          {ALL_COMBOS.map((cb) => {
            const two = cb.split('').filter((x) => x === '1').length === 2;
            const isSeen = seen.has(cb);
            const isCur = cb === current;
            return (
              <div
                key={cb}
                title={two ? (en ? 'exactly two of the three' : 'exactamente dos de las tres') : undefined}
                style={{
                  minWidth: 0,
                  textAlign: 'center',
                  borderRadius: 8,
                  padding: '0.25rem 0.1rem',
                  border: isCur ? '2px solid var(--accent)' : two ? '1.5px dashed var(--viz-8)' : '1px solid var(--line-strong)',
                  background: isSeen ? 'color-mix(in srgb, var(--viz-1) 14%, var(--surface))' : 'var(--surface)',
                }}
              >
                <div style={{ font: '650 0.8rem var(--font-mono)', letterSpacing: '0.02em' }}>
                  {['C', 'A', 'E'].map((L, i) => (
                    <span key={L} style={{ color: cb[i] === '1' ? 'var(--ink)' : 'var(--ink-3)', textDecoration: cb[i] === '1' ? 'none' : 'line-through' }}>
                      {L}
                    </span>
                  ))}
                </div>
                <div style={{ fontSize: '0.7rem', color: isSeen ? 'var(--ink)' : two ? 'var(--viz-8)' : 'var(--ink-3)' }}>{isSeen ? 'visto' : two ? '¿?' : '·'}</div>
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', marginTop: '0.35rem' }}>
          {en ? 'Dashed cells have exactly two properties. Can you light any of them?' : 'Las casillas de borde discontinuo tienen exactamente dos propiedades. ¿Consigues encender alguna?'}
        </div>
      </div>
    </Widget>
  );
}
