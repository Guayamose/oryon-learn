import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Button, num } from '@/widgets/kit';
import saved from './weights.json';

const FULL = (1n << 64n) - 1n;
const FILE_A = 0x0101010101010101n, FILE_H = 0x8080808080808080n;
const DIRS = [-1, 0, 1].flatMap(dy => [-1, 0, 1].filter(dx => dx !== 0 || dy !== 0).map(dx => [dx, dy]));
type Position = { own: bigint; opp: bigint; humanTurn: boolean };
type Weights = Record<string, number[] | number[][]>;
const weights = saved.weights as unknown as Weights;

function shift(bits: bigint, dx: number, dy: number): bigint {
  if (dx > 0) bits &= FULL ^ FILE_H;
  if (dx < 0) bits &= FULL ^ FILE_A;
  const n = dy * 8 + dx;
  return n >= 0 ? (bits << BigInt(n)) & FULL : bits >> BigInt(-n);
}
function legal(own: bigint, opp: bigint): bigint {
  const empty = FULL ^ (own | opp);
  let result = 0n;
  for (const [dx, dy] of DIRS) {
    let chain = shift(own, dx, dy) & opp;
    for (let i = 0; i < 5; i++) chain |= shift(chain, dx, dy) & opp;
    result |= shift(chain, dx, dy) & empty;
  }
  return result;
}
const options = (own: bigint, opp: bigint) => {
  const moves = legal(own, opp), a: number[] = [];
  for (let i = 0; i < 64; i++) if ((moves & (1n << BigInt(i))) !== 0n) a.push(i);
  return a.length ? a : [64];
};
const finished = (own: bigint, opp: bigint) => legal(own, opp) === 0n && legal(opp, own) === 0n;
function play(own: bigint, opp: bigint, action: number): [bigint, bigint] {
  if (action === 64) return [opp, own];
  const move = 1n << BigInt(action); let flips = 0n;
  for (const [dx, dy] of DIRS) {
    let ray = shift(move, dx, dy), captured = 0n;
    while ((ray & opp) !== 0n) { captured |= ray; ray = shift(ray, dx, dy); }
    if ((ray & own) !== 0n) flips |= captured;
  }
  return [opp ^ flips, own | flips | move];
}
function count(bits: bigint): number { let n = 0; while (bits) { bits &= bits - 1n; n++; } return n; }
function dense(x: number[], name: string): number[] {
  const w = weights[`${name}.weight`] as number[][], b = weights[`${name}.bias`] as number[];
  return w.map((row, i) => row.reduce((sum, v, j) => sum + v * x[j], b[i]));
}
function network(own: bigint, opp: bigint): { prior: number[]; value: number } {
  const x = [own, opp].flatMap(bits => Array.from({ length: 64 }, (_, i) => Number((bits >> BigInt(i)) & 1n)));
  const h1 = dense(x, 'body.0').map(v => Math.max(0, v));
  const h2 = dense(h1, 'body.2').map(v => Math.max(0, v));
  const logits = dense(h2, 'policy');
  const allowed = options(own, opp), max = Math.max(...allowed.map(i => logits[i]));
  const prior = logits.map((v, i) => allowed.includes(i) ? Math.exp(v - max) : 0);
  const sum = prior.reduce((a, b) => a + b, 0);
  return { prior: prior.map(v => v / sum), value: Math.tanh(dense(h2, 'value')[0]) };
}
type Node = { own: bigint; opp: bigint; prior: number[]; visits: number[]; wins: number[]; children: Map<number, Node> };
function node(own: bigint, opp: bigint): Node {
  const prior = finished(own, opp) ? Array(65).fill(0) : network(own, opp).prior;
  return { own, opp, prior, visits: Array(65).fill(0), wins: Array(65).fill(0), children: new Map() };
}
function search(own: bigint, opp: bigint, sims: number) {
  const root = node(own, opp), prediction = network(own, opp);
  for (let i = 0; i < sims; i++) {
    let n = root, value = 0; const path: [Node, number][] = [];
    while (true) {
      const total = n.visits.reduce((a, b) => a + b, 0), moves = options(n.own, n.opp);
      let best = moves[0], bestScore = -Infinity;
      for (const a of moves) {
        const score = n.wins[a] / Math.max(1, n.visits[a]) + 1.5 * n.prior[a] * Math.sqrt(Math.max(1, total)) / (1 + n.visits[a]);
        if (score > bestScore) { best = a; bestScore = score; }
      }
      path.push([n, best]);
      let next = n.children.get(best);
      if (!next) {
        const [a, b] = play(n.own, n.opp, best); next = node(a, b); n.children.set(best, next);
        value = finished(a, b) ? Math.sign(count(a) - count(b)) : network(a, b).value;
        break;
      }
      n = next;
      if (finished(n.own, n.opp)) { value = Math.sign(count(n.own) - count(n.opp)); break; }
    }
    for (let k = path.length - 1; k >= 0; k--) {
      value = -value; const [parent, a] = path[k]; parent.visits[a]++; parent.wins[a] += value;
    }
  }
  const moves = options(own, opp); let choice = moves[0];
  for (const a of moves) if (root.visits[a] > root.visits[choice]) choice = a;
  return { choice, prior: prediction.prior, value: prediction.value, visits: root.visits };
}
const START: Position = { own: (1n << 28n) | (1n << 35n), opp: (1n << 27n) | (1n << 36n), humanTurn: true };

/** Partida contra la red entrenada en autojuego; búsqueda determinista con reglas exactas. */
export default function OthelloAgente({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [position, setPosition] = useState<Position>(START);
  const [sims, setSims] = useState(16);
  const end = finished(position.own, position.opp), moves = legal(position.own, position.opp);
  const ai = useMemo(() => !position.humanTurn && !end ? search(position.own, position.opp, sims) : null, [position, sims, end]);
  const black = position.humanTurn ? position.own : position.opp;
  const white = position.humanTurn ? position.opp : position.own;
  const move = (a: number) => {
    const [own, opp] = play(position.own, position.opp, a);
    setPosition({ own, opp, humanTurn: !position.humanTurn });
  };
  return <Widget
    hint={en ? 'You play black. Choose a cell; on the agent’s turn you can change simulations before requesting its move.' : 'Juegas con N. Elige una casilla; en el turno del agente puedes cambiar simulaciones antes de pedir su jugada.'}
    onReset={() => { setPosition(START); setSims(16); }}
    controls={<>
      <Slider label={en ? 'Simulations' : 'Simulaciones'} value={sims} min={4} max={32} step={4} onChange={setSims} />
      {!end && !position.humanTurn && ai && <Button onClick={() => move(ai.choice)}>{en ? 'Play agent move' : 'Jugar agente'}</Button>}
      {!end && position.humanTurn && moves === 0n && <Button onClick={() => move(64)}>{en ? 'Pass turn' : 'Pasar turno'}</Button>}
    </>}
    readouts={<>
      <Readout label={en ? 'Black / white pieces' : 'Fichas N / B'} value={`${count(black)} / ${count(white)}`} />
      <Readout label={en ? 'Turn' : 'Turno'} value={end ? (en ? 'Game over' : 'Partida terminada') : position.humanTurn ? (en ? 'Black: you' : 'N: tú') : (en ? 'White: agent' : 'B: agente')} />
      {ai && <Readout label={en ? 'Network value for white' : 'Valor de la red para B'} value={num(ai.value, 2)} />}
    </>}
  >
    <div style={{ maxWidth: '32rem', margin: '0 auto', padding: '0.5rem', minWidth: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8,minmax(0,1fr))', gap: '2px' }}>
        {Array.from({ length: 64 }, (_, i) => {
          const bit = 1n << BigInt(i), b = (black & bit) !== 0n, w = (white & bit) !== 0n;
          const allowed = (moves & bit) !== 0n;
          return <button key={i} type="button" disabled={end || !position.humanTurn || !allowed} onClick={() => move(i)}
            aria-label={`${String.fromCharCode(65 + i % 8)}${1 + Math.floor(i / 8)} ${b ? (en ? 'black' : 'negra') : w ? (en ? 'white' : 'blanca') : allowed ? 'legal' : (en ? 'empty' : 'vacía')}`}
            style={{ aspectRatio: '1 / 1', minWidth: 0, padding: 0, border: '1px solid var(--line)', background: 'var(--surface-2)', color: 'var(--ink)', cursor: position.humanTurn && allowed ? 'pointer' : 'default', fontSize: '0.8rem' }}>
            {b || w ? <span style={{ display: 'inline-flex', width: '70%', height: '70%', borderRadius: '50%', alignItems: 'center', justifyContent: 'center', border: `2px solid var(${b ? '--viz-1' : '--viz-2'})`, background: 'var(--surface)', fontWeight: 600 }}>{b ? (en ? 'B' : 'N') : (en ? 'W' : 'B')}</span>
              : ai && allowed ? `${Math.round(100 * ai.prior[i])}%` : allowed && position.humanTurn ? '·' : ''}
          </button>;
        })}
      </div>
      <div style={{ color: 'var(--ink-2)', fontSize: '0.8rem', marginTop: '0.6rem' }}>
        {ai ? (en ? 'Percentages are the network prior policy; simulations decide the move.' : 'Los porcentajes son la política previa de la red; las simulaciones deciden la jugada.') : (en ? 'B and W indicate black and white pieces; a dot marks a legal move.' : 'N y B indican fichas negras y blancas; el punto marca una jugada legal.')}
        {' '}{en ? `Generation ${saved.generation} network, trained on ${saved.games} self-play games.` : `Red de la generación ${saved.generation}, entrenada con ${saved.games} partidas de autojuego.`}
      </div>
    </div>
  </Widget>;
}
