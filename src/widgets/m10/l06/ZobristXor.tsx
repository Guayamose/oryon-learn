import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Callout, RichText, LineChart, useNarrow, r2, rng, VIZ, num, fmtCount } from '@/widgets/kit';
import { makeZobrist, keyFromScratch, hex64, bitsOf, birthday, COLS, ROWS } from './lib';

/*
  Interactivo 1 de m10-l06: Zobrist en directo.
  Pregunta: ¿cómo se resume una posición en 64 bits que se actualizan con dos XOR por jugada, y cuánto cuesta en
  colisiones?
  El lector deja caer fichas en un Conecta 4. Cada jugada aplica clave ^= Z[jugador][casilla] ^ Z_turno; los bits
  que cambian se iluminan y la clave se comprueba contra el cálculo desde cero. Los botones llevan a la misma posición
  por dos órdenes distintos: la clave coincide y el registro detecta la transposición. Abajo, la aproximación del
  cumpleaños: probabilidad de al menos una colisión entre N claves de k bits.
  Datos: tabla de Zobrist pseudoaleatoria (rng(2024) del kit); la curva es la fórmula 1 − exp(−N(N−1)/2^(k+1)).
*/

const PATH_A = [3, 3, 2, 4];
const PATH_B = [2, 4, 3, 3];
const PCOL = [VIZ(1), VIZ(2)];
const pathName = (m: number[]) => (m.length ? m.map((c) => c + 1).join(' ') : 'tablero vacío');

interface Pos {
  cells: (0 | 1 | null)[];
  key: bigint;
  last: number | null;
  flip: bigint;
}

function replay(Z: ReturnType<typeof makeZobrist>, moves: number[]): Pos[] {
  const cells: (0 | 1 | null)[] = Array(COLS * ROWS).fill(null);
  let key = 0n;
  const out: Pos[] = [{ cells: cells.slice(), key, last: null, flip: 0n }];
  moves.forEach((c, t) => {
    const p = (t % 2) as 0 | 1;
    let row = 0;
    while (cells[c * ROWS + row] !== null) row++;
    const cell = c * ROWS + row;
    cells[cell] = p;
    const flip = Z.z[p][cell] ^ Z.turn;
    key ^= flip;
    out.push({ cells: cells.slice(), key, last: cell, flip });
  });
  return out;
}

export default function ZobristXor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const Z = useMemo(() => {
    const R = rng(2024);
    return makeZobrist(R.uniform);
  }, []);
  const [moves, setMoves] = useState<number[]>(PATH_B);
  const [seenPaths, setSeenPaths] = useState<number[][]>([PATH_A, PATH_B]);
  const [kBits, setKBits] = useState(32);
  const [logN, setLogN] = useState(5);
  const narrow = useNarrow();

  const hist = useMemo(() => replay(Z, moves), [Z, moves]);
  const cur = hist[hist.length - 1];
  const toMove = (moves.length % 2) as 0 | 1;
  const scratch = keyFromScratch(Z, cur.cells, toMove);

  // registro: claves vistas por cada camino (prefijos incluidos)
  const seen = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of seenPaths) {
      replay(Z, p).forEach((pos, t) => {
        const h = hex64(pos.key);
        if (!m.has(h)) m.set(h, pathName(p.slice(0, t)));
      });
    }
    return m;
  }, [Z, seenPaths]);
  const curName = pathName(moves);
  const firstSeen = seen.get(hex64(cur.key));
  const transposition = firstSeen !== undefined && firstSeen !== curName;

  const play = (c: number) => {
    if (cur.cells[c * ROWS + ROWS - 1] !== null) return;
    const next = [...moves, c];
    setMoves(next);
    setSeenPaths((sp) => [...sp, next]);
  };
  const load = (p: number[]) => {
    setMoves(p);
    setSeenPaths((sp) => [...sp, p]);
  };
  const reset = () => {
    setMoves(PATH_B);
    setSeenPaths([PATH_A, PATH_B]);
    setKBits(32);
    setLogN(5);
  };

  // tablero
  const cs = narrow ? 30 : 34;
  const bw = COLS * cs;
  const bh = ROWS * cs;
  const board = (
    <svg width="100%" viewBox={`0 0 ${bw + 8} ${bh + 22}`} style={{ display: 'block', maxWidth: bw + 8 }} role="img" aria-label={en ? 'Connect 4 board: select a column to drop a piece' : 'Tablero de Conecta 4: pulsa una columna para dejar caer una ficha'}>
      <rect x={4} y={4} width={bw} height={bh} rx={8} fill="color-mix(in srgb, var(--viz-1) 10%, var(--viz-surface))" stroke="var(--ink-3)" />
      {Array.from({ length: COLS }, (_, c) => (
        <g key={c} onClick={() => play(c)} style={{ cursor: 'pointer' }} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(c); } }} aria-label={`${en ? 'column' : 'columna'} ${c + 1}`}>
          <rect x={4 + c * cs} y={4} width={cs} height={bh} fill="transparent" />
          {Array.from({ length: ROWS }, (_, row) => {
            const cell = c * ROWS + row;
            const p = cur.cells[cell];
            const cx = r2(4 + c * cs + cs / 2);
            const cy = r2(4 + (ROWS - 1 - row) * cs + cs / 2);
            return (
              <circle
                key={row}
                cx={cx}
                cy={cy}
                r={r2(cs * 0.38)}
                fill={p === null ? 'var(--viz-surface)' : PCOL[p]}
                stroke={cell === cur.last ? 'var(--accent)' : 'var(--ink-3)'}
                strokeWidth={cell === cur.last ? 3 : 1}
              />
            );
          })}
          <text x={r2(4 + c * cs + cs / 2)} y={bh + 19} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink-2)' }}>
            {c + 1}
          </text>
        </g>
      ))}
    </svg>
  );

  // bits de la clave
  const bits = bitsOf(cur.key);
  const fl = bitsOf(cur.flip);
  const perRow = narrow ? 16 : 16;
  const bsz = narrow ? 13 : 15;
  const bitsSvg = (
    <svg width="100%" viewBox={`0 0 ${perRow * bsz + 2} ${(64 / perRow) * bsz + 2}`} style={{ display: 'block', maxWidth: perRow * bsz * 1.6 }} role="img" aria-label={en ? 'The 64 bits of the key; colored bits changed on the last move' : 'Los 64 bits de la clave; en color, los que ha cambiado la última jugada'}>
      {bits.map((b, i) => {
        const x = 1 + (i % perRow) * bsz;
        const y = 1 + Math.floor(i / perRow) * bsz;
        const f = fl[i] === 1;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bsz - 2} height={bsz - 2} rx={2} fill={b ? (f ? 'var(--viz-5)' : 'var(--ink-2)') : f ? 'color-mix(in srgb, var(--viz-5) 30%, var(--viz-surface))' : 'var(--viz-surface)'} stroke={f ? 'var(--viz-5)' : 'var(--ink-3)'} strokeWidth={f ? 1.4 : 0.6} />
          </g>
        );
      })}
    </svg>
  );

  const flips = fl.filter((x) => x === 1).length;
  const lastDesc = en ? (cur.last === null
    ? 'Empty board: the key is 0.'
    : `Last move: ${moves.length % 2 === 1 ? 'blue' : 'orange'} piece in column ${Math.floor(cur.last / ROWS) + 1}, row ${(cur.last % ROWS) + 1}. Apply $k \\leftarrow k \\oplus Z_{\\text{${moves.length % 2 === 1 ? 'blue' : 'orange'}}}[\\text{cell}] \\oplus Z_{\\text{turn}}$: ${flips} of 64 bits change.`) :
    cur.last === null
      ? 'Tablero vacío: la clave es 0.'
      : `Última jugada: ficha ${moves.length % 2 === 1 ? 'azul' : 'naranja'} en la columna ${Math.floor(cur.last / ROWS) + 1}, fila ${(cur.last % ROWS) + 1}. Se aplica $k \\leftarrow k \\oplus Z_{\\text{${moves.length % 2 === 1 ? 'azul' : 'naranja'}}}[\\text{casilla}] \\oplus Z_{\\text{turno}}$: cambian ${flips} de los 64 bits.`;

  const N = Math.pow(10, logN);
  const bd = birthday(kBits, N);
  const curve = useMemo(() => {
    const pts = (k: number): [number, number][] => Array.from({ length: 89 }, (_, i) => 1 + i * 0.125).map((x) => [x, birthday(k, Math.pow(10, x)).p] as [number, number]);
    return [
      { name: `${kBits} bits`, points: pts(kBits), color: VIZ(5) },
      ...(kBits !== 64 ? [{ name: '64 bits', points: pts(64), color: 'var(--ink-3)', dashed: true }] : []),
    ];
  }, [kBits]);

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={reset}
      hint={en ? 'Select a column to play. Reach the same position by both paths and compare the keys. Then adjust bits and N.' : 'Pulsa una columna para jugar. Llega a la misma posición por los dos caminos y compara las claves. Después mueve los bits y N.'}
      controls={
        <>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={() => load(PATH_A)}>{en ? 'Path' : 'Camino'} 4 4 3 5</Button>
            <Button onClick={() => load(PATH_B)}>{en ? 'Path' : 'Camino'} 3 5 4 4</Button>
            <Button onClick={() => moves.length && setMoves(moves.slice(0, -1))} disabled={!moves.length}>
              {en ? 'Undo' : 'Deshacer'}
            </Button>
            <Button onClick={() => setMoves([])}>{en ? 'Clear' : 'Vaciar'}</Button>
          </div>
          <Slider label={en ? 'Key bits, $k$' : 'Bits de la clave, $k$'} value={kBits} min={16} max={64} step={1} onChange={(v) => setKBits(Math.round(v))} format={(v) => `${Math.round(v)}`} />
          <Slider label={en ? 'Stored positions, $N$' : 'Posiciones guardadas, $N$'} value={logN} min={1} max={12} step={0.25} onChange={setLogN} format={(v) => fmtCount(Math.pow(10, v))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Moves' : 'Jugadas'} value={en && !moves.length ? 'empty board' : curName} />
          <Readout label={en ? 'Key (incremental)' : 'Clave (incremental)'} value={hex64(cur.key)} emphasis />
          <Readout label={en ? 'Key calculated from scratch' : 'Clave calculada desde cero'} value={scratch === cur.key ? (en ? 'matches' : 'coincide') : hex64(scratch)} />
          <Readout label={en ? String.raw`Expected colliding pairs, $\binom{N}{2}/2^k$` : String.raw`Pares que colisionan en media, $\binom{N}{2}/2^k$`} value={bd.pairs < 1e-3 ? bd.pairs.toExponential(1).replace('e-', '·10^−') : num(bd.pairs, bd.pairs < 10 ? 3 : 0)} />
          <Readout label={en ? 'Probability of at least one collision' : 'Probabilidad de al menos una colisión'} value={bd.p < 1e-4 ? bd.p.toExponential(1).replace('e-', '·10^−') : `${num(100 * bd.p, bd.p > 0.999 ? 3 : 2)} %`} emphasis />
          <Callout tone={transposition ? 'good' : 'info'}>
            <RichText text={transposition ? (en ? `**Transposition**: this position was already seen via “${firstSeen === 'tablero vacío' ? 'empty board' : firstSeen}”. Same position and player to move, same key: the table reuses its previous calculation.` : `**Transposición**: esta posición ya se había visto por el camino «${firstSeen}». Misma posición y mismo jugador al turno, misma clave: la tabla reutiliza lo que ya calculó.`) : lastDesc} />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1.15fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>{board}</div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>
            <RichText text={en ? 'The 64 key bits: dark gray is 1; white is 0. Magenta marks bits changed by XOR (dark if changed to 1, light if changed to 0).' : 'Los 64 bits de la clave: gris oscuro, 1; blanco, 0. En magenta, los que acaba de cambiar el XOR (intenso si han pasado a 1, claro si a 0).'} />
          </div>
          {bitsSvg}
          <div style={{ font: '500 0.78rem var(--font-mono, monospace)', color: 'var(--ink-2)', marginTop: '0.4rem', overflowWrap: 'anywhere' }}>
            {cur.last === null ? 'k = 0000000000000000' : `${hex64(cur.key ^ cur.flip)} ⊕ ${hex64(cur.flip)} = ${hex64(cur.key)}`}
          </div>
        </div>
      </div>
      <div style={{ marginTop: '0.8rem' }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.2rem 0.25rem' }}>
          <RichText text={en ? String.raw`Probability of at least one collision among $N$ random $k$-bit keys (horizontal axis: $\log_{10} N$)` : String.raw`Probabilidad de al menos una colisión entre $N$ claves aleatorias de $k$ bits (eje horizontal: $\log_{10} N$)`} />
        </div>
        <LineChart series={curve} x={{ label: 'log₁₀ N', domain: [1, 12] }} y={{ label: en ? 'P(collision)' : 'P(colisión)', domain: [0, 1] }} height={narrow ? 170 : 190} marker={logN} endDots={false} />
      </div>
    </Widget>
  );
}
