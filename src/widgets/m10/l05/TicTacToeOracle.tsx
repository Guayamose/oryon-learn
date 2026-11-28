import { useEffect, useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Callout, RichText, Legend, useWidth, useNarrow, VIZ } from '@/widgets/kit';
import { tttSearch, toMove, winner } from './lib';

/*
  Interactivo 3 de m10-l05: oráculo del tres en raya.
  Pregunta: ¿qué vale cada jugada con juego perfecto, y cuánto cuesta saberlo con y sin poda?
  El lector juega contra minimax o coloca fichas libremente. Cada casilla libre muestra el valor minimax de jugar allí
  para el jugador al turno (+1, 0, −1) y los nodos que visita la búsqueda de esa jugada sin poda y con alfa-beta.
  Descubre que desde el tablero vacío todas las jugadas valen 0 (tablas), que minimax recorre 549 946 nodos y que
  alfa-beta, con el orden fijo de casillas 0..8, visita una fracción pequeña.
  Datos: búsquedas exactas en vivo (lib.ts, tttSearch).
*/

const EMPTY = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const PREF = [4, 0, 2, 6, 8, 1, 3, 5, 7];
const SYM = ['', 'X', 'O'];
const COLV = { win: VIZ(3), draw: 'var(--ink-3)', loss: VIZ(8) };

/** miles separados por un espacio fino: 549 946 */
const grp = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const sv = (v: number) => (v > 0 ? '+1' : v < 0 ? '−1' : '0');

interface CellInfo {
  v: number; // valor para el jugador al turno
  mm: number;
  ab: number;
}

export default function TicTacToeOracle({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [board, setBoard] = useState<number[]>(EMPTY);
  const [mode, setMode] = useState<'play' | 'edit'>('play');
  const [human, setHuman] = useState<1 | 2>(1);
  const [hist, setHist] = useState<number[][]>([]);
  const [ref, width] = useWidth<HTMLDivElement>(420, 260);
  const narrow = useNarrow();

  const p = toMove(board);
  const w = winner(board);
  const full = board.every((c) => c !== 0);
  const legal = p !== 0;
  const terminal = w !== 0 || full;

  const info = useMemo(() => {
    const cells: (CellInfo | null)[] = Array(9).fill(null);
    if (!legal || terminal) return { cells, root: null as null | { v: number; mm: number; ab: number } };
    const q = (p === 1 ? 2 : 1) as 1 | 2;
    for (let c = 0; c < 9; c++) {
      if (board[c]) continue;
      const b2 = board.slice();
      b2[c] = p;
      if (winner(b2)) {
        cells[c] = { v: 1, mm: 1, ab: 1 };
        continue;
      }
      const r1 = tttSearch(b2, q, false);
      const r2 = tttSearch(b2, q, true);
      cells[c] = { v: -r1.v, mm: r1.nodes, ab: r2.nodes };
    }
    const m = tttSearch(board, p as 1 | 2, false);
    const a = tttSearch(board, p as 1 | 2, true);
    return { cells, root: { v: m.v, mm: m.nodes, ab: a.nodes } };
  }, [board, legal, terminal, p]);

  const play = (c: number, who: number) => {
    setHist((h) => [...h, board]);
    const b2 = board.slice();
    b2[c] = who;
    setBoard(b2);
  };

  // la máquina juega cuando le toca en modo partida
  const machineTurn = mode === 'play' && legal && !terminal && p !== human;
  useEffect(() => {
    if (!machineTurn) return;
    const id = window.setTimeout(() => {
      let best = -2;
      let pick = -1;
      for (const c of PREF) {
        const ci = info.cells[c];
        if (!ci) continue;
        const b2 = board.slice();
        b2[c] = p;
        const wins = winner(b2) ? 1 : 0;
        const score = ci.v * 2 + wins * 0.5; // a igual valor, gana ya si puede
        if (score > best) {
          best = score;
          pick = c;
        }
      }
      if (pick >= 0) play(pick, p);
    }, 450);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineTurn, board]);

  const click = (c: number) => {
    if (mode === 'edit') {
      setHist((h) => [...h, board]);
      const b2 = board.slice();
      b2[c] = (b2[c] + 1) % 3;
      setBoard(b2);
      return;
    }
    if (board[c] || terminal || !legal || p !== human) return;
    play(c, human);
  };

  const undo = () => {
    if (!hist.length) return;
    let h = hist.slice();
    let b = h.pop()!;
    // en partida, deshace también la respuesta de la máquina
    if (mode === 'play' && h.length && toMove(b) !== human) b = h.pop()!;
    setHist(h);
    setBoard(b);
  };

  const reset = () => {
    setBoard(EMPTY);
    setHist([]);
    setMode('play');
    setHuman(1);
  };

  const size = Math.min(narrow ? 116 : 128, Math.floor((Math.max(260, width) - 8) / 3));
  const best = info.root?.v;

  const status = (() => {
    if (en) {
      if (!legal) return { tone: 'warn' as const, text: 'Illegal position: X starts, so there must be as many Xs as Os or one more X.' };
      if (w) return { tone: w === human || mode === 'edit' ? ('good' as const) : ('warn' as const), text: `${SYM[w]} wins.` };
      if (full) return { tone: 'info' as const, text: 'Draw: board full with no three in a row.' };
      if (!info.root) return null;
      const who = SYM[p]; const v = info.root.v;
      return { tone: 'info' as const, text: `${who} to move. ${v > 0 ? `${who} has a forced win.` : v < 0 ? `${who} loses against perfect play.` : 'With perfect play by both, the game is drawn.'}` };
    }
    if (!legal) return { tone: 'warn' as const, text: 'Posición ilegal: X empieza, así que debe haber tantas X como O, o una X más.' };
    if (w) return { tone: w === human || mode === 'edit' ? ('good' as const) : ('warn' as const), text: `Gana ${SYM[w]}.` };
    if (full) return { tone: 'info' as const, text: 'Tablas: tablero lleno sin tres en raya.' };
    if (!info.root) return null;
    const who = SYM[p];
    const v = info.root.v;
    const txt =
      v > 0 ? `${who} tiene victoria forzada.` : v < 0 ? `${who} pierde con juego perfecto del rival.` : `Con juego perfecto de los dos, la partida acaba en tablas.`;
    return { tone: 'info' as const, text: `Juega ${who}. ${txt}` };
  })();

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? 'Play against minimax or switch to “Place marks” to set up a position. Each empty cell shows its value for the player to move.' : 'Juega contra minimax o pasa a «Colocar fichas» para montar cualquier posición. Cada casilla libre muestra su valor para quien juega.'}
      controls={
        <>
          <Segmented<'play' | 'edit'>
            label={en ? 'Mode' : 'Modo'}
            value={mode}
            onChange={(m) => setMode(m)}
            options={[
              { value: 'play', label: en ? 'Game' : 'Partida' },
              { value: 'edit', label: en ? 'Place marks' : 'Colocar fichas' },
            ]}
          />
          {mode === 'play' && (
            <Segmented<'1' | '2'>
              label={en ? 'You play as' : 'Tú juegas con'}
              value={String(human) as '1' | '2'}
              onChange={(v) => {
                setHuman(Number(v) as 1 | 2);
                setBoard(EMPTY);
                setHist([]);
              }}
              options={[
                { value: '1', label: en ? 'X (you start)' : 'X (empiezas)' },
                { value: '2', label: 'O' },
              ]}
            />
          )}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button onClick={undo} disabled={!hist.length}>
              {en ? 'Undo' : 'Deshacer'}
            </Button>
            <Button
              onClick={() => {
                setBoard(EMPTY);
                setHist([]);
              }}
            >
              {en ? 'Empty board' : 'Tablero vacío'}
            </Button>
          </div>
        </>
      }
      readouts={
        <>
          {info.root && <Readout label={en ? `Value for ${SYM[p]} (to move)` : `Valor para ${SYM[p]} (al turno)`} value={sv(best!)} emphasis />}
          {info.root && <Readout label={en ? 'Minimax nodes from here' : 'Nodos de minimax desde aquí'} value={grp(info.root.mm)} />}
          {info.root && <Readout label={en ? 'Alpha-beta nodes from here' : 'Nodos de alfa-beta desde aquí'} value={grp(info.root.ab)} />}
          {info.root && <Readout label={en ? 'Ratio' : 'Cociente'} value={`${(info.root.mm / info.root.ab).toFixed(1)} ${en ? 'times fewer' : 'veces menos'}`} />}
          {status && (
            <Callout tone={status.tone}>
              <RichText text={status.text} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(3, ${size}px)`, gap: 4 }}>
          {board.map((c, i) => {
            const ci = info.cells[i];
            const col = ci ? (ci.v > 0 ? COLV.win : ci.v < 0 ? COLV.loss : COLV.draw) : 'var(--ink-3)';
            const isBest = ci && best !== undefined && ci.v === best;
            return (
              <button
                key={i}
                type="button"
                onClick={() => click(i)}
                aria-label={en ? (c ? `cell ${i}: ${SYM[c]}` : ci ? `cell ${i}: value ${sv(ci.v)}` : `cell ${i} empty`) : (c ? `casilla ${i}: ${SYM[c]}` : ci ? `casilla ${i}: valor ${sv(ci.v)}` : `casilla ${i} vacía`)}
                style={{
                  width: size,
                  height: size,
                  borderRadius: 6,
                  border: `1.5px solid ${isBest ? col : 'var(--viz-grid)'}`,
                  background: ci ? `color-mix(in srgb, ${col} 12%, var(--viz-surface))` : 'var(--viz-surface)',
                  cursor: mode === 'edit' || (!c && !terminal && p === human) ? 'pointer' : 'default',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 2,
                  minWidth: 0,
                  color: 'var(--ink)',
                }}
              >
                {c ? (
                  <span style={{ font: `700 ${Math.round(size * 0.46)}px/1 var(--font-sans)`, color: c === 1 ? VIZ(1) : VIZ(2) }}>{SYM[c]}</span>
                ) : ci ? (
                  <>
                    <span style={{ font: `700 ${narrow ? 20 : 22}px/1.1 var(--font-sans)`, color: col }}>{sv(ci.v)}</span>
                    <span style={{ font: `500 ${narrow ? 10 : 11}px/1.25 var(--font-sans)`, color: 'var(--ink-2)', marginTop: 3 }}>mm {grp(ci.mm)}</span>
                    <span style={{ font: `500 ${narrow ? 10 : 11}px/1.25 var(--font-sans)`, color: 'var(--ink-2)' }}>αβ {grp(ci.ab)}</span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: '0.6rem', width: '100%' }}>
          <Legend
            items={[
              { label: en ? '+1: player to move wins' : '+1: gana quien juega', color: COLV.win, kind: 'area' },
              { label: en ? '0: draw' : '0: tablas', color: COLV.draw, kind: 'area' },
              { label: en ? '−1: loses' : '−1: pierde', color: COLV.loss, kind: 'area' },
              { label: en ? 'mm / αβ: nodes without pruning / with alpha-beta' : 'mm / αβ: nodos sin poda / con alfa-beta', color: 'var(--ink-2)', kind: 'dot' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
