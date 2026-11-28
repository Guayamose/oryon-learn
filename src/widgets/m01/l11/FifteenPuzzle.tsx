import { useMemo, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Readout, Button, Callout, RichText, ControlGroup, Legend, useWidth, r2, rng } from '@/widgets/kit';
import { type Board15, SOLVED15, LOYD15, tileInversions, blankRowFromBottom, sign16, blankDistance, neighbors, useReducedMotion } from './lib';

/*
  Interactivo 2 de m01-l11: el puzle del 15 imposible.
  Pregunta: ¿por qué ninguna secuencia de movimientos resuelve la configuración de Sam Loyd (14 y 15 cambiados)?
  El lector juega. El panel lleva dos cantidades: las inversiones de las 15 fichas leídas por filas y la fila del
  hueco contada desde abajo. Un movimiento horizontal no cambia ninguna de las dos; uno vertical cambia las
  inversiones en un número impar (la ficha salta sobre otras 3) y la fila en 1. La suma módulo 2 es invariante:
  impar en la solución y par en la configuración de Loyd. El registro inferior lo muestra movimiento a movimiento.
  «Intercambiar dos fichas» (un movimiento ilegal, levantar fichas) cambia la clase.
*/

interface Rec {
  kind: 'h' | 'v' | 'x' | 'start';
  inv: number;
  row: number;
}

const HISTORY = 24;
const rec = (b: Board15, kind: Rec['kind']): Rec => ({ kind, inv: tileInversions(b), row: blankRowFromBottom(b) });

export default function FifteenPuzzle({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [board, setBoard] = useState<Board15>(LOYD15);
  const [moves, setMoves] = useState(0);
  const [hist, setHist] = useState<Rec[]>([rec(LOYD15, 'start')]);
  const [swapMode, setSwapMode] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [illegal, setIllegal] = useState(0);
  const seed = useRef(11);
  const reduced = useReducedMotion();
  const [ref, width] = useWidth<HTMLDivElement>(300, 260);

  const S = Math.min(width, 340);
  const pad = 6;
  const cell = (S - 2 * pad) / 4;

  const inv = tileInversions(board);
  const row = blankRowFromBottom(board);
  const sum = inv + row;
  const solvableClass = sum % 2 === 1;
  const solved = board.every((v, i) => v === SOLVED15[i]);
  const s16 = sign16(board);
  const dist = blankDistance(board);
  const blank = board.indexOf(0);

  const push = (b: Board15, kind: Rec['kind']) => setHist((h) => [...h, rec(b, kind)].slice(-HISTORY));

  const reset = (b: Board15) => {
    setBoard(b);
    setMoves(0);
    setHist([rec(b, 'start')]);
    setSwapMode(false);
    setPicked(null);
    setIllegal(0);
  };

  const slide = (k: number) => {
    if (!neighbors(blank).includes(k)) return;
    const b = [...board];
    [b[k], b[blank]] = [b[blank], b[k]];
    setBoard(b);
    setMoves((m) => m + 1);
    push(b, Math.abs(k - blank) === 1 ? 'h' : 'v');
  };

  const clickTile = (k: number) => {
    if (swapMode) {
      if (board[k] === 0) return;
      if (picked === null) setPicked(k);
      else if (picked === k) setPicked(null);
      else {
        const b = [...board];
        [b[k], b[picked]] = [b[picked], b[k]];
        setBoard(b);
        setPicked(null);
        setSwapMode(false);
        setIllegal((x) => x + 1);
        push(b, 'x');
      }
      return;
    }
    slide(k);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const r = Math.floor(blank / 4);
    const c = blank % 4;
    // la flecha indica hacia dónde se mueve la ficha
    const map: Record<string, number | null> = {
      ArrowUp: r < 3 ? blank + 4 : null,
      ArrowDown: r > 0 ? blank - 4 : null,
      ArrowLeft: c < 3 ? blank + 1 : null,
      ArrowRight: c > 0 ? blank - 1 : null,
    };
    if (e.key in map) {
      e.preventDefault();
      const k = map[e.key];
      if (k !== null) slide(k);
    }
  };

  const shuffle = () => {
    const g = rng(++seed.current);
    let b = [...board];
    let prev = -1;
    for (let s = 0; s < 200; s++) {
      const z = b.indexOf(0);
      const opts = neighbors(z).filter((x) => x !== prev);
      const k = opts[Math.floor(g.uniform() * opts.length)];
      [b[k], b[z]] = [b[z], b[k]];
      prev = z;
      b = [...b];
    }
    setBoard(b);
    setMoves((m) => m + 200);
    push(b, 'start');
  };

  // posición (fila, col) de cada ficha por valor, para animar con transform
  const posOf = useMemo(() => {
    const m = new Map<number, number>();
    board.forEach((v, i) => m.set(v, i));
    return m;
  }, [board]);

  const parityColor = (x: number) => (x % 2 === 0 ? 'var(--viz-3)' : 'var(--viz-2)');

  const status = (() => {
    if (solved) return { tone: 'good' as const, text: en ? 'Solved! The sum is odd, as in the solution.' : '¡Resuelto! La suma es impar, como en la solución.' };
    if (!solvableClass)
      return {
        tone: 'warn' as const,
        text: en ? 'Inversions + blank row is **even**. In the solution it is odd (0 + 1), and no move changes its parity: the solution is unreachable from here.' : 'Inversiones + fila del hueco es **par**. En la solución es impar (0 + 1) y ningún movimiento cambia su paridad: desde aquí la solución es inalcanzable.',
      };
    return { tone: 'info' as const, text: en ? 'Inversions + blank row is **odd**, as in the solution: this configuration can be solved.' : 'Inversiones + fila del hueco es **impar**, como en la solución: esta configuración sí se puede resolver.' };
  })();

  const kindLabel: Record<Rec['kind'], string> = { h: '↔', v: '↕', x: '✕', start: '·' };

  return (
    <Widget
      locale={locale}
      onReset={() => reset(LOYD15)}
      hint={en ? 'Select a tile next to the blank (or focus the board and use the arrow keys). Try to place 14 before 15.' : 'Pulsa una ficha junto al hueco (o usa las flechas del teclado con el tablero seleccionado). Intenta poner el 14 antes que el 15.'}
      controls={
        <>
          <ControlGroup title={en ? 'Configuration' : 'Configuración'}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button onClick={() => reset(LOYD15)}>{en ? 'Loyd (14 and 15 swapped)' : 'Loyd (14 y 15 cambiados)'}</Button>
              <Button onClick={() => reset(SOLVED15)}>{en ? 'Solved' : 'Resuelta'}</Button>
              <Button onClick={shuffle}>{en ? 'Shuffle 200 moves' : 'Mezclar 200 movimientos'}</Button>
            </div>
          </ControlGroup>
          <ControlGroup title={en ? 'Cheat' : 'Trampa'}>
            <Button variant={swapMode ? 'primary' : 'default'} onClick={() => { setSwapMode(!swapMode); setPicked(null); }}>
              {swapMode ? (en ? 'Choose two tiles…' : 'Elige dos fichas…') : en ? 'Swap two tiles by hand' : 'Intercambiar dos fichas a mano'}
            </Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Legal moves' : 'Movimientos legales'} value={String(moves)} />
          <Readout label={en ? 'Inversions (15 tiles)' : 'Inversiones (15 fichas)'} value={`${inv}, ${inv % 2 === 0 ? (en ? 'even' : 'par') : en ? 'odd' : 'impar'}`} color={parityColor(inv)} />
          <Readout label={en ? 'Blank row (from bottom)' : 'Fila del hueco (desde abajo)'} value={`${row}, ${row % 2 === 0 ? (en ? 'even' : 'par') : en ? 'odd' : 'impar'}`} color={parityColor(row)} />
          <Readout label={en ? 'Sum (invariant)' : 'Suma (invariante)'} value={`${sum} ≡ ${sum % 2} ${en ? 'mod' : 'mód'} 2`} emphasis color={parityColor(sum)} />
          <Readout
            label={en ? 'Another form: $\\operatorname{sgn}(\\pi_{16})\\cdot(-1)^{d}$' : 'Otra forma: $\\operatorname{sgn}(\\pi_{16})\\cdot(-1)^{d}$'}
            value={`${s16 > 0 ? '+1' : '-1'} \\cdot (-1)^{${dist}} = ${s16 * (dist % 2 === 0 ? 1 : -1) > 0 ? '+1' : '-1'}`}
            tex
          />
          {illegal > 0 && <Readout label={en ? 'Illegal swaps' : 'Intercambios ilegales'} value={String(illegal)} />}
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div
          role="grid"
          aria-label={en ? '15-puzzle board' : 'Tablero del puzle del 15'}
          tabIndex={0}
          onKeyDown={onKey}
          style={{ position: 'relative', width: S, height: S, maxWidth: '100%', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--line-strong)', outlineOffset: 3 }}
        >
          {board
            .filter((v) => v !== 0)
            .sort((a, b) => a - b)
            .map((v) => {
              const k = posOf.get(v)!;
              const r = Math.floor(k / 4);
              const c = k % 4;
              const movable = !swapMode && neighbors(blank).includes(k);
              const home = SOLVED15[k] === v;
              const isPicked = picked === k;
              const special = v === 14 || v === 15;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => clickTile(k)}
                  aria-label={`${en ? 'tile' : 'ficha'} ${v}${movable ? (en ? ', movable' : ', se puede mover') : ''}`}
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: r2(cell - 6),
                    height: r2(cell - 6),
                    transform: `translate(${r2(pad + c * cell + 3)}px, ${r2(pad + r * cell + 3)}px)`,
                    transition: reduced ? 'none' : 'transform 160ms ease-out',
                    borderRadius: 8,
                    border: isPicked ? '2.5px solid var(--accent)' : movable ? '1.5px solid var(--ink-2)' : '1px solid var(--line-strong)',
                    background: special ? 'color-mix(in srgb, var(--viz-5) 22%, var(--viz-surface))' : home ? 'var(--viz-surface)' : 'color-mix(in srgb, var(--viz-1) 12%, var(--viz-surface))',
                    color: 'var(--ink)',
                    font: `650 ${cell > 70 ? 1.45 : 1.15}rem var(--font-sans)`,
                    cursor: movable || swapMode ? 'pointer' : 'default',
                    boxShadow: '0 1px 0 var(--line)',
                    padding: 0,
                  }}
                >
                  {v}
                </button>
              );
            })}
        </div>
        {/* registro de paridades */}
        <div style={{ width: '100%', maxWidth: 400, marginTop: '0.75rem', minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: '0.3rem' }}>{en ? 'Parity history (recent moves, newest on the right)' : 'Registro de paridades (últimos movimientos, el más reciente a la derecha)'}</div>
          <div style={{ display: 'grid', gridTemplateColumns: `5.6rem repeat(${HISTORY}, minmax(0, 1fr))`, gap: 2, alignItems: 'center' }}>
            {(['kind', 'inv', 'row', 'sum'] as const).map((rowKey) => (
              <Row key={rowKey} rowKey={rowKey} hist={hist} parityColor={parityColor} kindLabel={kindLabel} locale={locale} />
            ))}
          </div>
          <div style={{ marginTop: '0.4rem' }}>
            <Legend
              items={[
                { label: en ? 'even' : 'par', color: 'var(--viz-3)', kind: 'area' },
                { label: en ? 'odd' : 'impar', color: 'var(--viz-2)', kind: 'area' },
                { label: en ? '↔ horizontal, ↕ vertical, ✕ cheat, · start or shuffle' : '↔ horizontal, ↕ vertical, ✕ trampa, · inicio o mezcla', color: 'var(--ink-3)', kind: 'dot' },
              ]}
            />
          </div>
        </div>
      </div>
    </Widget>
  );
}

function Row({
  rowKey,
  hist,
  parityColor,
  kindLabel,
  locale,
}: {
  rowKey: 'kind' | 'inv' | 'row' | 'sum';
  hist: Rec[];
  parityColor: (x: number) => string;
  kindLabel: Record<Rec['kind'], string>;
  locale: Locale;
}) {
  const labels = locale === 'en' ? { kind: 'move', inv: 'inversions', row: 'blank row', sum: 'sum' } : { kind: 'movimiento', inv: 'inversiones', row: 'fila hueco', sum: 'suma' };
  const cells = Array.from({ length: HISTORY }, (_, i) => hist[hist.length - HISTORY + i] ?? null);
  return (
    <>
      <span style={{ font: `${rowKey === 'sum' ? 650 : 500} 0.72rem var(--font-sans)`, color: rowKey === 'sum' ? 'var(--ink)' : 'var(--ink-2)', whiteSpace: 'nowrap' }}>{labels[rowKey]}</span>
      {cells.map((h, i) => {
        if (!h) return <span key={i} style={{ height: 12 }} />;
        if (rowKey === 'kind')
          return (
            <span key={i} style={{ font: '500 0.68rem var(--font-sans)', color: 'var(--ink-3)', textAlign: 'center', lineHeight: '12px', overflow: 'hidden' }}>
              {kindLabel[h.kind]}
            </span>
          );
        const val = rowKey === 'inv' ? h.inv : rowKey === 'row' ? h.row : h.inv + h.row;
        return <span key={i} title={String(val)} style={{ height: rowKey === 'sum' ? 14 : 11, borderRadius: 2, background: parityColor(val), opacity: rowKey === 'sum' ? 1 : 0.75 }} />;
      })}
    </>
  );
}
