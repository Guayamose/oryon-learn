import { useRef, useState } from 'react';
import { Button, Readout, Slider, Widget, fmt, rng } from '@/widgets/kit';

type Player = 1 | 2;
type Outcome = 0 | Player;
type State = { board: number[]; heights: number[]; turn: Player; outcome: Outcome | null };
type Node = { state: State; actor: Player; visits: number; sum: number; children: Map<number, Node> };
type Engine = { root: Node; random: ReturnType<typeof rng>; path: number[] };

// Es el final A del interactivo de p12-l01: 30 jugadas legales sin victoria previa.
const START = '333512522576125643113325457466';
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const SEED = 1202;
const INITIAL_RUNS = 24;
const other = (p: Player): Player => p === 1 ? 2 : 1;

function won(board: number[], c: number, r: number, p: Player): boolean {
  return [[1, 0], [0, 1], [1, 1], [1, -1]].some(([dc, dr]) => {
    let count = 1;
    for (const sign of [-1, 1]) {
      let x = c + sign * dc, y = r + sign * dr;
      while (x >= 0 && x < 7 && y >= 0 && y < 6 && board[x * 6 + y] === p) {
        count++; x += sign * dc; y += sign * dr;
      }
    }
    return count >= 4;
  });
}

function play(state: State, c: number): State {
  const board = state.board.slice(), heights = state.heights.slice();
  const row = heights[c]++;
  board[c * 6 + row] = state.turn;
  const outcome = won(board, c, row, state.turn) ? state.turn : heights.every(h => h === 6) ? 0 : null;
  return { board, heights, turn: other(state.turn), outcome };
}

function legal(state: State): number[] {
  return state.outcome === null ? ORDER.filter(c => state.heights[c] < 6) : [];
}

function initialState(): State {
  let state: State = { board: Array(42).fill(0), heights: Array(7).fill(0), turn: 1, outcome: null };
  for (const digit of START) state = play(state, Number(digit) - 1);
  return state;
}

function makeNode(state: State, actor: Player): Node {
  return { state, actor, visits: 0, sum: 0, children: new Map() };
}

/** Una iteración: selección UCT, expansión de un hijo, partida aleatoria y respaldo de su resultado. */
function iteration(engine: Engine, c: number) {
  let node = engine.root;
  const ancestors = [node], path: number[] = [];
  while (node.state.outcome === null) {
    const actions = legal(node.state);
    const unexpanded = actions.find(a => !node.children.has(a));
    if (unexpanded !== undefined) {
      const child = makeNode(play(node.state, unexpanded), node.state.turn);
      node.children.set(unexpanded, child);
      path.push(unexpanded); node = child; ancestors.push(node);
      break;
    }
    let chosen = actions[0], highest = -Infinity;
    for (const a of actions) {
      const child = node.children.get(a)!;
      const score = child.sum / child.visits + c * Math.sqrt(Math.log(node.visits) / child.visits);
      if (score > highest) { highest = score; chosen = a; }
    }
    path.push(chosen); node = node.children.get(chosen)!; ancestors.push(node);
  }
  let state = node.state;
  while (state.outcome === null) {
    const actions = legal(state);
    state = play(state, actions[engine.random.int(0, actions.length - 1)]);
  }
  const outcome = state.outcome;
  for (const n of ancestors) {
    n.visits++;
    n.sum += outcome === 0 ? 0 : outcome === n.actor ? 1 : -1;
  }
  engine.path = path;
}

function createEngine(c: number): Engine {
  const root = makeNode(initialState(), 1);
  const engine: Engine = { root, random: rng(SEED), path: [] };
  for (let i = 0; i < INITIAL_RUNS; i++) iteration(engine, c);
  return engine;
}

function uct(parent: Node, child: Node, c: number): number {
  return child.sum / child.visits + c * Math.sqrt(Math.log(parent.visits) / child.visits);
}

function colorForNode(highlighted: boolean): string {
  return highlighted ? 'var(--viz-1)' : 'var(--line-strong)';
}

export default function MCTSTreeGrowth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [c, setC] = useState(1.4);
  const [selected, setSelected] = useState(3);
  const [, setVersion] = useState(0);
  const engineRef = useRef<Engine | null>(null);
  if (engineRef.current === null) engineRef.current = createEngine(1.4);
  const engine = engineRef.current;
  const root = engine.root;
  const branch = root.children.get(selected);
  const rootActions = legal(root.state).slice().sort((a, b) => a - b);
  const branchActions = branch ? legal(branch.state).slice().sort((a, b) => a - b) : [];
  const mostVisited = rootActions.reduce((a, b) => (root.children.get(b)?.visits ?? 0) > (root.children.get(a)?.visits ?? 0) ? b : a);
  const run = (count: number) => {
    const remaining = Math.min(count, 1024 - engine.root.visits);
    for (let i = 0; i < remaining; i++) iteration(engine, c);
    setVersion(v => v + 1);
  };
  const reset = (newC: number) => {
    engineRef.current = createEngine(newC); setC(newC); setSelected(3); setVersion(v => v + 1);
  };
  const card = (parent: Node, action: number, level: 1 | 2) => {
    const child = parent.children.get(action);
    const inPath = engine.path[level - 1] === action && (level === 1 || engine.path[0] === selected);
    const active = level === 1 && action === selected;
    const label = child ? `${en ? 'column' : 'columna'} ${action + 1}, ${child.visits} ${en ? 'visits' : 'visitas'}, ${en ? 'mean' : 'media'} ${fmt(child.sum / child.visits, 2)}, UCT ${fmt(uct(parent, child, c), 2)}` : `${en ? 'column' : 'columna'} ${action + 1}, ${en ? 'not yet expanded' : 'aún sin expandir'}`;
    const content = <>
      <strong style={{ display: 'block' }}>col. {action + 1}</strong>
      <span style={{ display: 'block' }}>N {child?.visits ?? 0}</span>
      <span style={{ display: 'block' }}>Q {child ? fmt(child.sum / child.visits, 2) : '∅'}</span>
      <span style={{ display: 'block', fontSize: '0.68rem' }}>UCT {child ? fmt(uct(parent, child, c), 2) : '∅'}</span>
    </>;
    const style = { minWidth: 0, padding: '0.35rem 0.1rem', border: `2px solid ${colorForNode(inPath || active)}`,
      borderRadius: 6, color: 'var(--ink)', background: active ? 'var(--viz-surface)' : 'var(--surface)',
      textAlign: 'center' as const, fontSize: 'var(--text-xs)', lineHeight: 1.35 };
    return level === 1 ? <button key={action} type="button" onClick={() => setSelected(action)}
      aria-pressed={active} aria-label={`${en ? 'View branch of' : 'Ver rama de'} ${label}`} style={{ ...style, cursor: 'pointer' }}>{content}</button> :
      <div key={action} aria-label={label} style={style}>{content}</div>;
  };

  return <Widget layout="bottom" ariaLabel={en ? 'Monte Carlo search tree in Connect 4' : 'Árbol de búsqueda Monte Carlo en Conecta 4'}
    hint={en ? 'Advance simulations and choose a branch. Changing c restarts search with the same seed for comparison.' : 'Avanza simulaciones y elige una rama. Cambiar c reinicia la búsqueda con la misma semilla para poder comparar.'}
    onReset={() => reset(1.4)}
    controls={<>
      <Slider label={en ? 'Exploration c' : 'Exploración c'} value={c} min={0} max={3} step={0.1} onChange={reset} format={v => fmt(v, 1)} />
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <Button onClick={() => run(1)} disabled={root.visits >= 1024}>{en ? '+1 simulation' : '+1 simulación'}</Button>
        <Button onClick={() => run(20)} disabled={root.visits >= 1024}>+20</Button>
        <Button onClick={() => run(100)} disabled={root.visits >= 1024}>+100</Button>
      </div>
    </>}
    readouts={<>
      <Readout label={en ? 'Root simulations' : 'Simulaciones en la raíz'} value={String(root.visits)} emphasis />
      <Readout label={en ? 'Most visited at root' : 'Más visitada en la raíz'} value={`${en ? 'column' : 'columna'} ${mostVisited + 1}`} />
      <Readout label={en ? 'Last path through tree' : 'Último recorrido por el árbol'} value={engine.path.map(x => x + 1).join(' → ') || (en ? 'root' : 'raíz')} />
    </>}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '1rem', alignItems: 'start' }}>
      <div style={{ minWidth: 0, maxWidth: 300, margin: '0 auto' }}>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginBottom: '0.4rem' }}>{en ? 'Initial position: blue to move' : 'Posición inicial: juega azul'}</div>
        <div role="img" aria-label={en ? 'Position A from the previous lesson: blue to move' : 'Posición A de la lección anterior: juegan las fichas azules'} style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 2, padding: 4, border: '1px solid var(--line-strong)', borderRadius: 5 }}>
          {Array.from({ length: 42 }, (_, i) => {
            const cell = root.state.board[(i % 7) * 6 + 5 - Math.floor(i / 7)];
            return <div key={i} aria-hidden="true" style={{ width: 28, maxWidth: '100%', aspectRatio: '1', borderRadius: '50%', border: '1px solid var(--line-strong)',
              display: 'grid', placeItems: 'center', fontSize: 10, color: 'var(--viz-surface)', background: cell === 1 ? 'var(--viz-1)' : cell === 2 ? 'var(--viz-2)' : 'var(--surface)' }}>{cell === 1 ? '●' : cell === 2 ? '×' : ''}</div>;
          })}
        </div>
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.4rem 0 0' }}>{en ? 'Blue ●, orange ×. The root uses the previous lesson’s same endgame A.' : 'Azul ●, naranja ×. La raíz usa el mismo final A de la lección anterior.'}</p>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ textAlign: 'center', margin: '0 auto', padding: '0.3rem', width: 'fit-content', border: '1px solid var(--line-strong)', borderRadius: 6, fontSize: 'var(--text-xs)' }}>
          <strong>{en ? 'root' : 'raíz'}</strong> · N {root.visits} · Q {en ? 'blue' : 'azul'} {fmt(root.sum / root.visits, 2)}
        </div>
        <div aria-hidden="true" style={{ height: 12, width: 1, margin: 'auto', background: 'var(--line-strong)' }} />
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${rootActions.length}, minmax(0, 1fr))`, gap: 3 }}>
          {rootActions.map(a => card(root, a, 1))}
        </div>
        <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', textAlign: 'center', margin: '0.4rem 0' }}>{en ? 'Choose a column to see orange responses' : 'Elige una columna para ver las respuestas de naranja'}</div>
        {branch && branch.state.outcome === null ? <>
          <div aria-hidden="true" style={{ height: 10, width: 1, margin: 'auto', background: 'var(--line-strong)' }} />
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${branchActions.length}, minmax(0, 1fr))`, gap: 3 }}>
            {branchActions.map(a => card(branch, a, 2))}
          </div>
        </> : <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', textAlign: 'center' }}>{branch ? (en ? 'This move ends the game.' : 'Esta jugada termina la partida.') : (en ? 'This branch has not been expanded yet.' : 'Esta rama todavía no se ha expandido.')}</div>}
        <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
          {en ? 'N counts visits and Q is mean outcome (+1, 0, −1) for the player choosing that edge: blue at the first level and orange at the second. UCT = Q + c √(ln parent N / child N). Unexpanded edges are visited first. The blue border marks the selected branch and last visible path.' : 'N cuenta visitas y Q es la media de resultados (+1, 0, −1) del jugador que elige esa arista: azul en el primer nivel y naranja en el segundo. UCT = Q + c √(ln N del padre / N del hijo). Las aristas sin expandir se visitan primero. El borde azul marca la rama elegida y el último recorrido visible.'}
        </p>
      </div>
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.6rem 0 0' }}>
      {en ? `Each simulation plays uniformly at random to the end and backpropagates outcome with alternating perspectives. This is not the oracle’s exact value: means depend on rollout policy and seed ${SEED}. The first two levels are shown; the tree can grow deeper. This control limits the demonstration to 1024 simulations.` : `Cada simulación juega al azar uniforme hasta el final y retropropaga el desenlace con perspectivas alternas. No es el valor exacto del oráculo: las medias dependen de la política de simulación y de la semilla ${SEED}. Se muestran los dos primeros niveles; el árbol puede crecer más. El control limita esta demostración a 1024 simulaciones.`}
    </p>
  </Widget>;
}
