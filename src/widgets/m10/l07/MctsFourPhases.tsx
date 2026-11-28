import { useEffect, useMemo, useState } from 'react';
import { Widget, Button, Readout, Callout, RichText, Legend, Segmented, useWidth, useNarrow, VIZ, num, r2, rng } from '@/widgets/kit';
import { MCTS, tttGame, tttWinner, tttMinimax, useMounted, type TTT, type IterTrace } from './lib';

/*
  Interactivo 1 de m10-l07: las cuatro fases de MCTS.
  Pregunta: ¿qué hace exactamente una iteración de MCTS y cómo se reparte el árbol al repetirla?
  Posición del tres en raya de la celda «El valor de una partida al azar» (juega O). El widget ejecuta en el navegador el
  MCTS de la lección (UCT con c = √2, recompensas en [0, 1], perspectiva negamax) y enseña cada iteración en cuatro fases:
  el camino de selección, el nodo expandido, la partida simulada sobre un tablero en miniatura y la actualización de N y W
  al retropropagar. Al pulsar un nodo se ve el desglose UCT (explotación Q = W/N y exploración c·√(ln N_padre / N)) de la
  decisión en la que participa. Los saltos de +100 y +1000 iteraciones muestran que la jugada más visitada cambia: al
  principio domina una jugada que pierde (la que prefieren las partidas al azar) y con más iteraciones, una que empata.
*/

const START = [0, 0, 0, 2, 0, 1, 0, 1, 0]; // ". . . / O . X / . X ." (X = 1, O = 2)
const C = Math.SQRT2;
const PHASES = ['Selección', 'Expansión', 'Simulación', 'Retropropagación'];
const SYM = ['', 'X', 'O'];
const COL_X = VIZ(1);
const COL_O = VIZ(2);
const MAXD = 3;

interface View {
  m: MCTS<TTT>;
  tr: IterTrace;
  /** N y W mostrados (antes o después de retropropagar) */
  N: (k: number) => number;
  W: (k: number) => number;
  hidden: Set<number>;
  leafBoard: number[];
  leafP: 1 | 2;
}

function build(it: number, phase: number, seed: number): View {
  const m = new MCTS<TTT>(tttGame, { b: START.slice(), p: 2 }, C, rng(seed));
  m.run(it);
  const tr = m.iterate(true)!;
  // contribución de esta iteración a cada nodo del camino
  const delta = new Map<number, number>();
  let r = tr.reward;
  for (let i = tr.path.length - 1; i >= 0; i--) {
    delta.set(tr.path[i], r);
    r = 1 - r;
  }
  const before = phase < 3;
  const N = (k: number) => m.N[k] - (before && delta.has(k) ? 1 : 0);
  const W = (k: number) => m.W[k] - (before && delta.has(k) ? delta.get(k)! : 0);
  const hidden = new Set<number>();
  if (phase === 0 && tr.expanded >= 0) hidden.add(tr.expanded);
  // tablero en el último nodo del camino (en la fase de selección, sin la jugada que aún no se ha expandido)
  const s: TTT = { b: START.slice(), p: 2 };
  for (const k of tr.path.slice(1)) if (!hidden.has(k)) tttGame.play(s, m.move[k]);
  return { m, tr, N, W, hidden, leafBoard: s.b, leafP: s.p };
}

/** posición horizontal estable: cada nivel reparte el hueco del padre entre sus jugadas legales */
function xpos(m: MCTS<TTT>, k: number, W: number): number {
  const chain: number[] = [];
  for (let x = k; x > 0; x = m.parent[x]) chain.unshift(x);
  let lo = 0;
  let hi = W;
  const b = START.slice();
  let p: 1 | 2 = 2;
  for (const node of chain) {
    const legal = [];
    for (let i = 0; i < 9; i++) if (!b[i]) legal.push(i);
    const j = legal.indexOf(m.move[node]);
    const w = (hi - lo) / legal.length;
    lo = lo + j * w;
    hi = lo + w;
    b[m.move[node]] = p;
    p = p === 1 ? 2 : 1;
  }
  return (lo + hi) / 2;
}

function MiniBoard({ b, rollout, size, startP, en }: { b: number[]; rollout: number[]; size: number; startP: 1 | 2; en: boolean }) {
  const cell = size / 3;
  const order = new Map<number, { k: number; who: number }>();
  let p = startP;
  rollout.forEach((c, i) => {
    order.set(c, { k: i + 1, who: p });
    p = p === 1 ? 2 : 1;
  });
  return (
    <svg width={size} height={size} role="img" aria-label={en ? "Rollout board" : "Tablero de la simulación"}>
      {[1, 2].map((i) => (
        <g key={i}>
          <line x1={r2(i * cell)} y1={2} x2={r2(i * cell)} y2={size - 2} stroke="var(--viz-grid)" strokeWidth={1.5} />
          <line x1={2} y1={r2(i * cell)} x2={size - 2} y2={r2(i * cell)} stroke="var(--viz-grid)" strokeWidth={1.5} />
        </g>
      ))}
      {Array.from({ length: 9 }, (_, i) => {
        const cx = r2((i % 3) * cell + cell / 2);
        const cy = r2(Math.floor(i / 3) * cell + cell / 2);
        const ro = order.get(i);
        const v = b[i] || ro?.who || 0;
        if (!v) return (
          <text key={i} x={cx} y={r2(cy + 4)} textAnchor="middle" style={{ font: '400 10px var(--font-sans)', fill: 'var(--ink-3)' }}>{i}</text>
        );
        return (
          <g key={i} opacity={ro && !b[i] ? 0.55 : 1}>
            <text x={cx} y={r2(cy + cell * 0.17)} textAnchor="middle" style={{ font: `700 ${Math.round(cell * 0.5)}px var(--font-sans)`, fill: v === 1 ? COL_X : COL_O }}>{SYM[v]}</text>
            {ro && !b[i] && <text x={r2(cx + cell * 0.32)} y={r2(cy - cell * 0.22)} textAnchor="middle" style={{ font: '700 10px var(--font-sans)', fill: 'var(--ink)' }}>{ro.k}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export default function MctsFourPhases({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const mounted = useMounted();
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const [it, setIt] = useState(11);
  const [phase, setPhase] = useState(0);
  const [seed, setSeed] = useState<'1' | '2'>('1');
  const [playing, setPlaying] = useState(false);
  const [sel, setSel] = useState(0);

  const view = useMemo(() => (mounted ? build(it, phase, Number(seed) * 31337) : null), [mounted, it, phase, seed]);

  const next = () => {
    if (phase < 3) setPhase(phase + 1);
    else {
      setIt(it + 1);
      setPhase(0);
    }
  };
  const prev = () => {
    if (phase > 0) setPhase(phase - 1);
    else if (it > 0) {
      setIt(it - 1);
      setPhase(3);
    }
  };
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(next, 900);
    return () => window.clearInterval(id);
  });
  const jump = (n: number) => {
    setPlaying(false);
    setIt(it + n);
    setPhase(3);
  };
  const reset = () => {
    setIt(11);
    setPhase(0);
    setSeed('1');
    setPlaying(false);
    setSel(0);
  };

  const Wd = Math.max(260, width);
  const H = narrow ? 200 : 230;
  const levelY = [22, 82, 150, 205].map((y) => (y * H) / 230);
  const minimax = useMemo(() => {
    const out: Record<number, number> = {};
    for (let i = 0; i < 9; i++) {
      if (START[i]) continue;
      const b = START.slice();
      b[i] = 2;
      out[i] = tttWinner(b) ? 1 : 1 - tttMinimax(b, 1);
    }
    return out;
  }, []);

  let content = null;
  let breakdown = null;
  let readouts = null;
  if (view) {
    const { m, tr, N, W, hidden } = view;
    const onPath = new Set(tr.path);
    const nodes: number[] = [];
    for (let k = 0; k < m.size; k++) if (m.depth[k] <= MAXD && !hidden.has(k) && N(k) >= 0) nodes.push(k);
    const deeper = m.size - nodes.length - hidden.size;
    const X = (k: number) => (k === 0 ? Wd / 2 : xpos(m, k, Wd));
    const R = [15, 12, 6, 2.6];
    const deltas = new Map<number, number>();
    if (phase === 3) {
      let r = tr.reward;
      for (let i = tr.path.length - 1; i >= 0; i--) {
        deltas.set(tr.path[i], r);
        r = 1 - r;
      }
    }

    // desglose UCT de la decisión que contiene al nodo seleccionado
    const parent = sel === 0 ? 0 : m.parent[sel] ?? 0;
    const sibs = m.kids[parent].filter((k) => !hidden.has(k) && N(k) > 0).sort((a, b) => m.move[a] - m.move[b]);
    const Np = N(parent);
    const rows = sibs.map((k) => {
      const q = W(k) / N(k);
      const e = C * Math.sqrt(Math.log(Math.max(1, Np)) / N(k));
      return { k, q, e, s: q + e };
    });
    const best = rows.length ? rows.reduce((a, b) => (b.s > a.s ? b : a)).k : -1;
    const maxS = Math.max(2.5, ...rows.map((r) => r.s));
    const moverOf = (k: number) => (m.depth[k] % 2 === 1 ? 'O' : 'X');
    const fullyExpanded = m.untried[parent].length === 0 && !(phase === 0 && tr.expanded >= 0 && m.parent[tr.expanded] === parent);

    content = (
      <svg width={Wd} height={H} role="img" aria-label={en ? "MCTS search tree" : "Árbol de búsqueda de MCTS"}>
        {nodes.filter((k) => k !== 0).map((k) => {
          const p = m.parent[k];
          const hot = onPath.has(k) && phase !== 1 ? true : phase >= 1 && k === tr.expanded;
          return (
            <line
              key={`e${k}`}
              x1={r2(X(p))}
              y1={r2(levelY[m.depth[p]])}
              x2={r2(X(k))}
              y2={r2(levelY[m.depth[k]])}
              stroke={hot ? 'var(--accent)' : 'var(--viz-grid)'}
              strokeWidth={hot ? 3 : 1}
            />
          );
        })}
        {nodes.map((k) => {
          const d = m.depth[k];
          const n = N(k);
          const isExp = k === tr.expanded && phase >= 1;
          const stroke = d === 0 ? 'var(--ink)' : d % 2 === 1 ? COL_O : COL_X;
          const q = n > 0 ? W(k) / n : 0;
          return (
            <g key={k} onClick={() => setSel(k)} style={{ cursor: 'pointer' }}>
              <circle
                cx={r2(X(k))}
                cy={r2(levelY[d])}
                r={R[d]}
                fill={d === 0 ? 'var(--viz-surface)' : `color-mix(in srgb, ${stroke} ${Math.round(15 + 70 * q)}%, var(--viz-surface))`}
                stroke={isExp ? VIZ(5) : sel === k ? 'var(--ink)' : stroke}
                strokeWidth={isExp ? 3 : sel === k ? 2.5 : 1.25}
              />
              {d === 1 && (
                <>
                  <text x={r2(X(k))} y={r2(levelY[1] + 4)} textAnchor="middle" style={{ font: '700 11px var(--font-sans)', fill: 'var(--ink)', pointerEvents: 'none' }}>
                    {m.move[k]}
                  </text>
                  <text x={r2(X(k))} y={r2(levelY[1] + 26)} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                    {`N ${n}`}
                  </text>
                  {!narrow && (
                    <text x={r2(X(k))} y={r2(levelY[1] + 38)} textAnchor="middle" style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums' }}>
                      {n ? `Q ${num(q, 2)}` : ''}
                    </text>
                  )}
                </>
              )}
              {d === 0 && (
                <text x={r2(X(k) + 22)} y={r2(levelY[0] + 4)} style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>{`${en ? 'root' : 'raíz'}: N = ${n}`}</text>
              )}
              {deltas.has(k) && d <= 2 && (
                <text x={r2(X(k) - R[d] - 3)} y={r2(levelY[d] - R[d] - 2)} textAnchor="end" style={{ font: '700 10px var(--font-sans)', fill: VIZ(5) }}>
                  {`+${num(deltas.get(k)!, 1)}`}
                </text>
              )}
            </g>
          );
        })}
        <text x={4} y={r2(H - 4)} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
          {deeper > 0 ? en ? `${deeper} more nodes at depth 4 or greater (not drawn)` : `${deeper} nodos más a profundidad 4 o más (no dibujados)` : ''}
        </text>
      </svg>
    );

    breakdown = (
      <div style={{ minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>
          <RichText text={en ? `UCT decision breakdown at ${parent === 0 ? 'the root (O to play)' : `node ${m.move[parent]} (${m.depth[parent] % 2 === 0 ? 'O' : 'X'} to play)`}: dark segment $Q = W/N$, light segment $c\\sqrt{\\ln N_{\\text{parent}}/N}$` : `Desglose UCT de la decisión en ${parent === 0 ? 'la raíz (juega O)' : `el nodo ${m.move[parent]} (juega ${m.depth[parent] % 2 === 0 ? 'O' : 'X'})`}: tramo intenso $Q = W/N$, tenue $c\\sqrt{\\ln N_{\\text{padre}}/N}$`} />
        </div>
        {rows.length === 0 && <div style={{ font: '400 0.8rem var(--font-sans)', color: 'var(--ink-2)' }}>{en ? 'This node has no visited children yet.' : 'Este nodo aún no tiene hijos visitados.'}</div>}
        {rows.map((r) => {
          const col = moverOf(r.k) === 'O' ? COL_O : COL_X;
          const isSel = r.k === sel;
          return (
            <div key={r.k} style={{ display: 'grid', gridTemplateColumns: '2.2rem minmax(0, 1fr) 5.6rem', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <span style={{ font: `${isSel ? 700 : 500} 0.78rem var(--font-sans)`, color: 'var(--ink)' }}>{`${moverOf(r.k)}${m.move[r.k]}`}</span>
              <div style={{ position: 'relative', height: 14, minWidth: 0, background: 'var(--viz-grid)', borderRadius: 3, overflow: 'hidden', outline: isSel ? '2px solid var(--ink)' : 'none' }}>
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(100 * r.q) / maxS}%`, background: col }} />
                <div style={{ position: 'absolute', left: `${(100 * r.q) / maxS}%`, top: 0, bottom: 0, width: `${(100 * r.e) / maxS}%`, background: col, opacity: 0.35 }} />
              </div>
              <span style={{ font: '500 0.74rem var(--font-sans)', color: 'var(--ink-2)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                {`${num(r.q, 2)} + ${num(r.e, 2)}${r.k === best && fullyExpanded ? ' ◀' : ''}`}
              </span>
            </div>
          );
        })}
        {rows.length > 0 && (
          <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-2)', marginTop: 4 }}>
            {fullyExpanded ? (en ? '◀: the child UCT would choose now.' : '◀: el hijo que UCT elegiría ahora.') : (en ? 'This node has untried moves: next time it is reached, one is expanded without consulting UCT.' : 'Quedan jugadas sin probar en este nodo: la próxima vez que se llegue aquí se expande una de ellas, sin mirar UCT.')}
          </div>
        )}
      </div>
    );

    const rolloutText = (() => {
      const leafTerm = m.term[tr.path[tr.path.length - 1]];
      const b = view.leafBoard.slice();
      let p = view.leafP;
      for (const c of tr.rollout) {
        b[c] = p;
        p = p === 1 ? 2 : 1;
      }
      const w = tttWinner(b);
      const lastMover = m.depth[tr.path[tr.path.length - 1]] % 2 === 1 ? 'O' : 'X';
      const res = w ? `${en ? 'wins' : 'gana'} ${SYM[w]}` : (en ? 'draw' : 'tablas');
      return en ? `${leafTerm !== null ? 'The node is terminal: no rollout needed. ' : ''}Result: ${res}. Reward for ${lastMover} (who made the last move on the path): ${num(tr.reward, 1)}.` : `${leafTerm !== null ? 'El nodo es terminal: no hace falta simular. ' : ''}Resultado: ${res}. Recompensa para ${lastMover} (quien hizo la última jugada del camino): ${num(tr.reward, 1)}.`;
    })();

    const phaseText = en ? [
      `Descend from the root, choosing the highest UCT child at each fully expanded node, until a node with untried moves or a terminal node. Path: ${tr.path.slice(1).filter((k) => !hidden.has(k)).map((k) => `${m.depth[k] % 2 === 1 ? 'O' : 'X'}${m.move[k]}`).join(' → ') || 'root only'}.`,
      tr.expanded >= 0 ? `Add a new child to the tree (magenta ring): move ${m.depth[tr.expanded] % 2 === 1 ? 'O' : 'X'}${m.move[tr.expanded]}, chosen randomly from the untried moves.` : 'The path reached a terminal node: there is nothing to expand.',
      `Play randomly from the new node to the end (small numbers show simulated move order). ${rolloutText}`,
      'Add 1 to N for each node on the path and the reward to W, switching perspective at each level: r for the player who moved to the node, 1 − r for the opponent.',
    ][phase] : [
      `Se baja desde la raíz eligiendo en cada nodo completamente expandido el hijo de mayor UCT, hasta un nodo con jugadas sin probar (o terminal). Camino: ${tr.path.slice(1).filter((k) => !hidden.has(k)).map((k) => `${m.depth[k] % 2 === 1 ? 'O' : 'X'}${m.move[k]}`).join(' → ') || (en ? "root only" : 'solo la raíz')}.`,
      tr.expanded >= 0 ? `Se añade al árbol un hijo nuevo (anillo magenta): la jugada ${m.depth[tr.expanded] % 2 === 1 ? 'O' : 'X'}${m.move[tr.expanded]}, elegida al azar entre las no probadas.` : 'El camino ha llegado a un nodo terminal: no hay nada que expandir.',
      `Desde el nodo nuevo se juega al azar hasta el final (números pequeños: orden de las jugadas simuladas). ${rolloutText}`,
      'Se suma 1 a N en cada nodo del camino y la recompensa a W, cambiando de perspectiva en cada nivel: r para quien movió hasta el nodo, 1 − r para su rival.',
    ][phase];

    const rootKids = m.kids[0].filter((k) => N(k) > 0);
    const most = rootKids.reduce((a, b) => (N(b) > N(a) ? b : a), rootKids[0]);
    readouts = (
      <>
        <Readout label={en ? "Iteration" : "Iteración"} value={String(it + 1)} emphasis />
        <Readout label={en ? "Nodes in tree" : "Nodos en el árbol"} value={num(m.size - hidden.size, 0)} />
        <Readout label={en ? "Maximum depth" : "Profundidad máxima"} value={String(m.maxDepth)} />
        {most !== undefined && <Readout label={en ? "Most visited O move" : "Más visitada de O"} value={`${m.move[most]} (${minimax[m.move[most]] === 0.5 ? (en ? "draws" : 'empata') : minimax[m.move[most]] === 1 ? (en ? "wins" : 'gana') : (en ? "loses" : 'pierde')})`} />}
        <Callout tone="info">
          <RichText text={`**${(en ? ['Selection','Expansion','Simulation','Backpropagation'][phase] : PHASES[phase])}.** ${phaseText}`} />
        </Callout>
      </>
    );
  }

  return (
    <Widget
      onReset={reset}
      hint={en ? "Step through phases or play. Select a node to inspect its UCT breakdown. Skip +100 or +1000 iterations to see which move becomes most visited." : "Avanza fase a fase o reproduce. Pulsa un nodo para ver su desglose UCT. Salta +100 o +1000 iteraciones para ver qué jugada acaba siendo la más visitada."}
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={prev} disabled={it === 0 && phase === 0}>
              {en ? '◀ Phase' : '◀ Fase'}
            </Button>
            <Button variant="primary" onClick={() => setPlaying(!playing)}>
              {playing ? (en ? "Pause" : 'Pausa') : (en ? "Play" : 'Reproducir')}
            </Button>
            <Button onClick={next}>{en ? 'Phase ▶' : 'Fase ▶'}</Button>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <Button onClick={() => jump(10)}>+10</Button>
            <Button onClick={() => jump(100)}>+100</Button>
            <Button onClick={() => jump(1000)}>+1000</Button>
          </div>
          <Segmented label={en ? "Seed" : "Semilla"} value={seed} onChange={(v) => setSeed(v)} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }]} />
        </>
      }
      readouts={readouts ?? <Readout label={en ? "Status" : "Estado"} value={en ? "calculating…" : "calculando…"} />}
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        {content ?? <div style={{ height: H }} />}
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'auto minmax(0, 1fr)', gap: '0.9rem', alignItems: 'start', marginTop: '0.4rem' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{phase === 2 || phase === 3 ? (en ? "Rollout for this iteration" : 'Simulación de esta iteración') : (en ? "Board at reached node" : 'Tablero en el nodo alcanzado')}</div>
            {view && <MiniBoard en={en} b={view.leafBoard} rollout={phase >= 2 ? view.tr.rollout : []} size={narrow ? 108 : 120} startP={view.leafP} />}
          </div>
          {breakdown}
        </div>
        <div style={{ marginTop: '0.5rem' }}>
          <Legend
            items={[
              { label: (en ? "O move (levels 1, 3)" : 'jugada de O (nivel 1, 3)'), color: COL_O, kind: 'dot' },
              { label: (en ? "X move (level 2)" : 'jugada de X (nivel 2)'), color: COL_X, kind: 'dot' },
              { label: (en ? "path for this iteration" : 'camino de esta iteración'), color: 'var(--accent)', kind: 'line' },
              { label: (en ? "expanded node" : 'nodo expandido'), color: VIZ(5), kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
