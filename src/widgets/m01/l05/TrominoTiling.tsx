import { useMemo, useState } from 'react';
import { Widget, Segmented, Readout, Player, Legend, Callout, RichText, ControlGroup, useStepper, useWidth, r2 } from '@/widgets/kit';
import { tileTrominoes, pieceCells, L_OUTLINE, QUAD_NAME, type Cell, type Piece } from './lib';
import type { Locale } from '@/lib/i18n';

/*
  Interactivo 2 de m01-l05: teselado con triominós, la demostración que es un algoritmo.
  Pregunta: ¿por qué la prueba por inducción de «todo tablero 2ⁿ × 2ⁿ sin una casilla se tesela con triominós»
  construye el teselado?
  El lector pulsa cualquier casilla para quitarla y reproduce la construcción: cada paso es una llamada recursiva
  que coloca un triominó en el centro de su subtablero (cubriendo una casilla de cada cuadrante sin hueco) y deja
  cuatro subproblemas del mismo tipo. Se resaltan el subtablero de la llamada en curso, su hueco (el original o uno
  «ficticio» creado por el triominó central del padre) y la pila de llamadas.
*/

type ColorBy = 'orient' | 'depth';
const ORIENT_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)'];
const DEPTH_COLORS = ['var(--viz-5)', 'var(--viz-1)', 'var(--viz-3)', 'var(--viz-2)', 'var(--viz-7)'];
const K_OPTIONS = ['1', '2', '3', '4', '5'] as const;

export default function TrominoTiling({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [k, setK] = useState(3);
  const [hole, setHole] = useState<Cell>([1, 5]);
  const [colorBy, setColorBy] = useState<ColorBy>('orient');
  const pieces = useMemo(() => tileTrominoes(k, hole), [k, hole]);
  const total = pieces.length;
  const stepper = useStepper(total + 1, { interval: k >= 4 ? 140 : 520, startAtEnd: true });
  const step = Math.min(stepper.step, total);
  const [ref, width] = useWidth<HTMLDivElement>(520, 260);

  const n = 2 ** k;
  const boardPx = Math.min(width, 520);
  const pad = 2;
  const cs = (boardPx - 2 * pad) / n;
  const X = (c: number) => r2(pad + c * cs);
  const Y = (r: number) => r2(pad + r * cs);

  const current: Piece | null = step > 0 ? pieces[step - 1] : null;
  const frame = current ? current.path[current.path.length - 1] : null;

  const placeHole = (cell: Cell) => {
    setHole(cell);
    stepper.setPlaying(false);
    stepper.setStep(0);
  };

  const onBoardClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = boardPx / rect.width;
    const x = (e.clientX - rect.left) * scale - pad;
    const y = (e.clientY - rect.top) * scale - pad;
    const c = Math.floor(x / cs);
    const r = Math.floor(y / cs);
    if (r >= 0 && r < n && c >= 0 && c < n) placeHole([r, c]);
  };

  const colorOf = (p: Piece) => (colorBy === 'orient' ? ORIENT_COLORS[p.missing] : DEPTH_COLORS[Math.min(p.depth, DEPTH_COLORS.length - 1)]);

  const stack = current
    ? current.path.map((f, i) => (i === 0 ? `${f.size}×${f.size}` : `${en ? ({ NO: 'NW', NE: 'NE', SO: 'SW', SE: 'SE' } as Record<string, string>)[QUAD_NAME[f.q]] ?? QUAD_NAME[f.q] : QUAD_NAME[f.q]} ${f.size}×${f.size}`)).join('  →  ')
    : en ? 'none (empty board)' : 'ninguna (tablero vacío)';

  const covered = 3 * step;
  const holeIsFake = current?.fake ?? false;
  const strokeW = Math.max(0.8, Math.min(2, cs / 14));

  return (
    <Widget
      locale={locale}
      layout="side"
      onReset={() => {
        setK(3);
        setHole([1, 5]);
        setColorBy('orient');
        stepper.setPlaying(false);
        stepper.setStep(21);
      }}
      hint={en ? 'Select a cell to remove it and play the construction: each step is a recursive call.' : 'Pulsa una casilla para quitarla y reproduce la construcción: cada paso es una llamada recursiva.'}
      controls={
        <>
          <Segmented
            label={en ? 'Board size $2^n \\times 2^n$' : 'Tamaño del tablero $2^n \\times 2^n$'}
            options={K_OPTIONS.map((v) => ({ value: v, label: `$n = ${v}$` }))}
            value={String(k) as (typeof K_OPTIONS)[number]}
            onChange={(v) => {
              const kk = Number(v);
              const m = 2 ** kk;
              setK(kk);
              setHole([Math.min(hole[0], m - 1), Math.min(hole[1], m - 1)]);
              stepper.setPlaying(false);
              stepper.setStep((4 ** kk - 1) / 3);
            }}
          />
          <Player locale={locale} stepper={stepper} label={(s) => en ? `piece ${Math.min(s, total)} of ${total}` : `pieza ${Math.min(s, total)} de ${total}`} />
          <ControlGroup>
            <Segmented
              label={en ? 'Piece colors' : 'Color de las piezas'}
              options={[
                { value: 'orient', label: en ? 'Orientation' : 'Orientación' },
                { value: 'depth', label: en ? 'Depth' : 'Profundidad' },
              ]}
              value={colorBy}
              onChange={(v) => setColorBy(v as ColorBy)}
            />
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Trominoes placed' : 'Triominós colocados'} value={String.raw`${step} \text{ ${en ? 'of' : 'de'} } ${total} = \tfrac{4^{${k}} - 1}{3}`} tex emphasis />
          <Readout label={en ? 'Covered cells' : 'Casillas cubiertas'} value={`${covered} ${en ? 'of' : 'de'} ${n * n - 1}`} />
          <Readout label={en ? 'Current call' : 'Llamada en curso'} value={frame ? `${frame.size}×${frame.size}, ${en ? 'depth' : 'profundidad'} ${current!.depth}` : en ? 'none yet' : 'ninguna todavía'} />
          <Readout label={en ? 'Hole for this call' : 'Hueco de esa llamada'} value={current ? (holeIsFake ? (en ? 'artificial (from parent)' : 'ficticio (del padre)') : en ? 'original' : 'el original') : en ? 'no call' : 'sin llamada'} />
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
            <strong style={{ color: 'var(--ink)' }}>{en ? 'Call stack:' : 'Pila de llamadas:'}</strong> {stack}
          </div>
          {step === total && total > 0 && (
            <Callout tone="good">
              <RichText text={en ? `Board complete: ${total} trominoes cover the ${n * n - 1} cells, each exactly once.` : `Tablero completo: ${total} triominós cubren las ${n * n - 1} casillas, cada una exactamente una vez.`} />
            </Callout>
          )}
          {current && holeIsFake && step < total && (
            <Callout tone="info">
              <RichText text={en ? 'This sub-board did not contain the original hole: its “hole” is the cell already covered by the parent call’s central tromino. Thus the subproblem has the same shape as the original.' : 'Este subtablero no contenía el hueco original: su «hueco» es la casilla que ya cubrió el triominó central de la llamada padre. Así el subproblema tiene la misma forma que el original.'} />
            </Callout>
          )}
        </>
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0, display: 'flex', justifyContent: 'center' }}>
        <svg
          width={boardPx}
          height={boardPx}
          viewBox={`0 0 ${boardPx} ${boardPx}`}
          role="img"
          aria-label={en ? `${n} by ${n} board with the cell at row ${hole[0] + 1} and column ${hole[1] + 1} removed` : `Tablero de ${n} por ${n} con la casilla de la fila ${hole[0] + 1} y columna ${hole[1] + 1} eliminada`}
          onClick={onBoardClick}
          style={{ cursor: 'pointer', maxWidth: '100%', height: 'auto', touchAction: 'manipulation' }}
        >
          <rect x={pad} y={pad} width={r2(n * cs)} height={r2(n * cs)} fill="var(--surface-2)" stroke="var(--line-strong)" />
          {/* rejilla */}
          {Array.from({ length: n - 1 }, (_, i) => (
            <g key={i}>
              <line x1={X(i + 1)} y1={Y(0)} x2={X(i + 1)} y2={Y(n)} stroke="var(--line)" strokeWidth={0.6} />
              <line x1={X(0)} y1={Y(i + 1)} x2={X(n)} y2={Y(i + 1)} stroke="var(--line)" strokeWidth={0.6} />
            </g>
          ))}
          {/* piezas colocadas */}
          {pieces.slice(0, step).map((p, i) => {
            const pts = L_OUTLINE[p.missing].map(([x, y]) => `${X(p.c + x)},${Y(p.r + y)}`).join(' ');
            const isCur = i === step - 1;
            return (
              <polygon
                key={i}
                points={pts}
                fill={colorOf(p)}
                fillOpacity={isCur ? 0.95 : 0.62}
                stroke="var(--viz-surface)"
                strokeWidth={isCur ? strokeW * 1.6 : strokeW}
                strokeLinejoin="round"
              />
            );
          })}
          {/* hueco original */}
          <rect x={X(hole[1])} y={Y(hole[0])} width={r2(cs)} height={r2(cs)} fill="var(--ink)" />
          <g stroke="var(--surface)" strokeWidth={Math.max(1, cs / 10)} strokeLinecap="round">
            <line x1={r2(X(hole[1]) + cs * 0.28)} y1={r2(Y(hole[0]) + cs * 0.28)} x2={r2(X(hole[1]) + cs * 0.72)} y2={r2(Y(hole[0]) + cs * 0.72)} />
            <line x1={r2(X(hole[1]) + cs * 0.72)} y1={r2(Y(hole[0]) + cs * 0.28)} x2={r2(X(hole[1]) + cs * 0.28)} y2={r2(Y(hole[0]) + cs * 0.72)} />
          </g>
          {/* subtablero de la llamada en curso, con sus cuadrantes */}
          {frame && (
            <g pointerEvents="none">
              <rect x={X(frame.c0)} y={Y(frame.r0)} width={r2(frame.size * cs)} height={r2(frame.size * cs)} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
              {frame.size > 2 && (
                <g stroke="var(--ink)" strokeWidth={1.4} strokeDasharray="5 4">
                  <line x1={X(frame.c0 + frame.size / 2)} y1={Y(frame.r0)} x2={X(frame.c0 + frame.size / 2)} y2={Y(frame.r0 + frame.size)} />
                  <line x1={X(frame.c0)} y1={Y(frame.r0 + frame.size / 2)} x2={X(frame.c0 + frame.size)} y2={Y(frame.r0 + frame.size / 2)} />
                </g>
              )}
              {current && current.fake && (
                <rect
                  x={r2(X(current.hole[1]) + 1.5)}
                  y={r2(Y(current.hole[0]) + 1.5)}
                  width={r2(cs - 3)}
                  height={r2(cs - 3)}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth={2}
                  strokeDasharray="3 2"
                />
              )}
              {current &&
                pieceCells(current).map(([r, c]) => (
                  <circle key={`${r}-${c}`} cx={r2(X(c) + cs / 2)} cy={r2(Y(r) + cs / 2)} r={r2(Math.max(1.5, cs * 0.12))} fill="var(--viz-surface)" />
                ))}
            </g>
          )}
        </svg>
      </div>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={
            colorBy === 'orient'
              ? [
                  { label: en ? 'NW missing' : 'falta NO', color: ORIENT_COLORS[0], kind: 'area' },
                  { label: en ? 'NE missing' : 'falta NE', color: ORIENT_COLORS[1], kind: 'area' },
                  { label: en ? 'SW missing' : 'falta SO', color: ORIENT_COLORS[2], kind: 'area' },
                  { label: en ? 'SE missing' : 'falta SE', color: ORIENT_COLORS[3], kind: 'area' },
                ]
              : Array.from({ length: Math.min(k, DEPTH_COLORS.length) }, (_, d) => ({
                  label: `${en ? 'depth' : 'profundidad'} ${d} (${2 ** (k - d)}×${2 ** (k - d)})`,
                  color: DEPTH_COLORS[d],
                  kind: 'area' as const,
                }))
          }
        />
      </div>
    </Widget>
  );
}
