import { useMemo, useState } from 'react';
import { Readout, Segmented, Select, Widget, fmtCount } from '@/widgets/kit';

type Player = 1 | 2;
type Position = { cells: number[]; heights: number[]; turn: Player; result: 'playing' | 'draw' | Player };
type Evaluation = { value: number; nodes: number } | null;

// Secuencias de partidas legales sin victoria previa. Los dígitos son columnas 1 a 7.
// Se usan finales para que la búsqueda completa que realiza el navegador sea manejable.
const EXAMPLES = {
  a: '333512522576125643113325457466',
  b: '512532625561541424477436725662',
  c: '162142644777622226417111533563',
} as const;
type Example = keyof typeof EXAMPLES;
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const opponent = (p: Player): Player => p === 1 ? 2 : 1;

function winning(cells: number[], col: number, row: number, player: Player): boolean {
  return [[1, 0], [0, 1], [1, 1], [1, -1]].some(([dc, dr]) => {
    let count = 1;
    for (const sign of [-1, 1]) {
      let c = col + sign * dc, r = row + sign * dr;
      while (c >= 0 && c < 7 && r >= 0 && r < 6 && cells[c * 6 + r] === player) {
        count++; c += sign * dc; r += sign * dr;
      }
    }
    return count >= 4;
  });
}

function play(position: Position, col: number): Position {
  const cells = position.cells.slice(), heights = position.heights.slice();
  const row = heights[col]++;
  cells[col * 6 + row] = position.turn;
  const result = winning(cells, col, row, position.turn) ? position.turn :
    heights.every(h => h === 6) ? 'draw' : 'playing';
  return { cells, heights, turn: opponent(position.turn), result };
}

function fromSequence(sequence: string): Position {
  let position: Position = { cells: Array(42).fill(0), heights: Array(7).fill(0), turn: 1, result: 'playing' };
  for (const digit of sequence) position = play(position, Number(digit) - 1);
  return position;
}

/** Negamax exacto de tres valores. El estado guardado incluye ambas fichas y el turno.
 * Se cachea solo el máximo exacto. Parar al encontrar +1 es seguro: no hay valor superior.
 * Para cada columna se usa una tabla vacía y se cuentan llamadas, incluida la raíz de esa jugada.
 */
function evaluate(position: Position): Evaluation[] {
  if (position.result !== 'playing') return Array(7).fill(null);
  return Array.from({ length: 7 }, (_, col) => {
    if (position.heights[col] === 6) return null;
    const cells = position.cells.slice(), heights = position.heights.slice();
    const cache = new Map<string, number>();
    let nodes = 1;
    const solve = (player: Player): number => {
      nodes++;
      const key = cells.join('') + player;
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
      let best = -1, hasMove = false;
      for (const c of ORDER) {
        if (heights[c] === 6) continue;
        hasMove = true;
        const r = heights[c]++;
        cells[c * 6 + r] = player;
        const value = winning(cells, c, r, player) ? 1 : -solve(opponent(player));
        cells[c * 6 + r] = 0;
        heights[c]--;
        best = Math.max(best, value);
        if (best === 1) break;
      }
      if (!hasMove) best = 0;
      cache.set(key, best);
      return best;
    };
    const row = heights[col]++;
    cells[col * 6 + row] = position.turn;
    const value = winning(cells, col, row, position.turn) ? 1 : -solve(opponent(position.turn));
    return { value, nodes };
  });
}

const valueText = (v: number, en: boolean) => v === 1 ? (en ? 'wins' : 'gana') : v === 0 ? (en ? 'draws' : 'empata') : (en ? 'loses' : 'pierde');
const valueSymbol = (v: number) => v === 1 ? '+1' : v === 0 ? '0' : '−1';
const playerName = (p: Player, en: boolean) => p === 1 ? (en ? 'blue' : 'azul') : (en ? 'orange' : 'naranja');

export default function Connect4SolverBoard({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [example, setExample] = useState<Example>('a');
  const [position, setPosition] = useState<Position>(() => fromSequence(EXAMPLES.a));
  const [mode, setMode] = useState<'oracle' | 'both'>('oracle');
  const [message, setMessage] = useState(en ? 'Choose a column to play with blue pieces.' : 'Elige una columna para jugar con las fichas azules.');
  const evaluations = useMemo(() => evaluate(position), [position]);
  const available = evaluations.filter((item): item is NonNullable<Evaluation> => item !== null);
  const best = available.length ? Math.max(...available.map(item => item.value)) : null;
  const reset = (which: Example) => {
    setExample(which); setPosition(fromSequence(EXAMPLES[which]));
    setMessage(en ? 'Choose a column.' : 'Elige una columna.');
  };
  const move = (col: number) => {
    if (position.result !== 'playing' || position.heights[col] === 6) return;
    const first = play(position, col);
    if (first.result !== 'playing' || mode === 'both') {
      setPosition(first); setMessage(en ? `You played column ${col + 1}.` : `Has jugado la columna ${col + 1}.`); return;
    }
    const replies = evaluate(first);
    const legal = ORDER.filter(c => replies[c] !== null);
    const reply = legal.reduce((a, b) => replies[b]!.value > replies[a]!.value ? b : a);
    setPosition(play(first, reply));
    setMessage(en ? `You played column ${col + 1}; the oracle replies in ${reply + 1}.` : `Has jugado la columna ${col + 1}; el oráculo responde en la ${reply + 1}.`);
  };
  const status = position.result === 'playing' ? `${en ? 'Turn' : 'Turno'} ${playerName(position.turn, en)}` :
    position.result === 'draw' ? (en ? 'Full board: draw' : 'Tablero lleno: empate') : `${en ? 'Winner' : 'Ganó'} ${playerName(position.result, en)}`;

  return <Widget
    ariaLabel={en ? 'Connect 4 board with exact endgame evaluation' : 'Tablero de Conecta 4 con evaluación exacta de finales'}
    hint={en ? 'Choose a column. Change the endgame and compare alternatives; value is from the current turn.' : 'Elige una columna. Cambia de final y compara las alternativas; el valor es desde el turno actual.'}
    onReset={() => { setMode('oracle'); reset('a'); }}
    controls={<>
      <Select label={en ? 'Starting endgame' : 'Final inicial'} value={example} onChange={reset} options={[
        { value: 'a', label: en ? 'A: save the draw' : 'A: salvar el empate' },
        { value: 'b', label: en ? 'B: seek the win' : 'B: buscar la victoria' },
        { value: 'c', label: en ? 'C: precise defense' : 'C: defensa precisa' },
      ]} />
      <Segmented label={en ? 'Mode' : 'Modo'} value={mode} onChange={setMode} options={[
        { value: 'oracle', label: en ? 'Against oracle' : 'Contra oráculo' }, { value: 'both', label: en ? 'Both sides' : 'Ambos bandos' },
      ]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Status' : 'Estado'} value={status} emphasis />
      <Readout label={en ? 'Best outcome this turn' : 'Mejor resultado del turno'} value={best === null ? (en ? 'Game over' : 'Partida terminada') : valueText(best, en)} />
    </>}>
    <div style={{ maxWidth: 480, margin: '0 auto', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3 }}>
        {evaluations.map((item, col) => <button key={col} type="button"
          onClick={() => move(col)} disabled={!item}
          aria-label={item ? `${en ? 'Play column' : 'Jugar columna'} ${col + 1}: ${valueText(item.value, en)}, ${item.nodes} ${en ? 'nodes' : 'nodos'}` : `${en ? 'Column' : 'Columna'} ${col + 1}: ${en ? 'unavailable' : 'no disponible'}`}
          style={{ minWidth: 0, padding: '0.35rem 0', border: '1px solid var(--line-strong)', borderRadius: 5,
            background: item ? 'var(--surface)' : 'var(--viz-surface)', color: 'var(--ink)', cursor: item ? 'pointer' : 'default' }}>
          <strong style={{ display: 'block' }}>{col + 1}</strong>
          <span style={{ display: 'block', color: item && item.value === best ? 'var(--viz-1)' : 'var(--ink-2)' }}>
            {item ? valueSymbol(item.value) : '×'}
          </span>
          <small style={{ display: 'block', fontSize: '0.65rem' }}>{item ? fmtCount(item.nodes) : ' '}</small>
        </button>)}
      </div>
      <div role="img" aria-label={(en ? 'Board, rows top to bottom: ' : 'Tablero, filas de arriba abajo: ') + Array.from({ length: 6 }, (_, row) =>
        Array.from({ length: 7 }, (_, col) => (en ? ['empty', 'blue', 'orange'] : ['vacío', 'azul', 'naranja'])[position.cells[col * 6 + 5 - row]]).join(', ')).join('; ')}
        style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 3,
          padding: 5, marginTop: 5, borderRadius: 6, background: 'var(--viz-surface)', border: '1px solid var(--line-strong)' }}>
        {Array.from({ length: 42 }, (_, i) => {
          const col = i % 7, row = 5 - Math.floor(i / 7), cell = position.cells[col * 6 + row];
          return <div key={i} aria-hidden="true" style={{ aspectRatio: '1', borderRadius: '50%',
            border: '1px solid var(--line-strong)', display: 'grid', placeItems: 'center',
            background: cell === 1 ? 'var(--viz-1)' : cell === 2 ? 'var(--viz-2)' : 'var(--surface)',
            color: 'var(--viz-surface)', fontWeight: 700 }}>{cell === 1 ? '●' : cell === 2 ? '×' : ''}</div>;
        })}
      </div>
      <p role="status" style={{ margin: '0.5rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{message}</p>
      <p style={{ margin: '0.4rem 0 0', color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>
        {en ? 'Each button shows column, exact outcome (+1 win, 0 draw, −1 loss), and search calls. Each column is calculated separately with an empty table; calls include table hits. Search ends when a forced win is found, the maximum possible. Endgames start from 30 legal moves.' : 'En cada botón: columna, resultado exacto (+1 gana, 0 empata, −1 pierde) y llamadas a la búsqueda. Se calcula cada columna por separado con una tabla vacía; las llamadas incluyen consultas que encuentran la tabla. La búsqueda termina al hallar una victoria forzada, el máximo posible. Los finales parten de 30 jugadas legales.'}
      </p>
    </div>
  </Widget>;
}
