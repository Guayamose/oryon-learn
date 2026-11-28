import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button, Legend, Readout, Segmented, Widget, num, pct, r2, rng, useWidth } from '@/widgets/kit';

const SIDE = 21;
const COUNT = SIDE * SIDE;
const REPLICAS = 600;
const MAX_STEPS = 4000;
const DISPLAY_PATHS = 3;
const DISPLAY_STEPS = 60;
const INITIAL_SEED = 2628;
const TOLERANCE = 1e-8;
const MAX_SWEEPS = 12000;
type Mode = 'start' | 'domain' | 'target';
type Board = { domain: boolean[]; target: boolean[] };
type Solution = { values: number[]; residual: number; sweeps: number };
type MonteCarlo = { successes: number; failures: number; censored: number; lower: number; upper: number; paths: number[][] };

const index = (x: number, y: number) => y * SIDE + x;
const xOf = (i: number) => i % SIDE;
const yOf = (i: number) => Math.floor(i / SIDE);
const neighbors = (i: number) => [i - 1, i + 1, i - SIDE, i + SIDE];
const onFrame = (i: number) => xOf(i) === 0 || xOf(i) === SIDE - 1 || yOf(i) === 0 || yOf(i) === SIDE - 1;
const adjacent = (domain: boolean[], i: number) => !domain[i] && neighbors(i).some((j) => j >= 0 && j < COUNT && Math.abs(xOf(i) - xOf(j)) + Math.abs(yOf(i) - yOf(j)) === 1 && domain[j]);

export function initialBoard(): Board {
  const domain = Array(COUNT).fill(false) as boolean[], target = Array(COUNT).fill(false) as boolean[];
  for (let y = 3; y <= 17; y++) for (let x = 3; x <= 17; x++) domain[index(x, y)] = true;
  for (let x = 6; x <= 14; x++) target[index(x, 2)] = true;
  return { domain, target };
}

/** Gauss-Seidel sobrerrelajado para uᵢ = promedio de sus cuatro vecinos. */
export function solve(board: Board): Solution {
  const values = board.target.map((isTarget, i) => !board.domain[i] && isTarget ? 1 : 0);
  let residual = Infinity, sweeps = 0;
  for (let sweep = 1; sweep <= MAX_SWEEPS; sweep++) {
    for (let i = 0; i < COUNT; i++) if (board.domain[i]) {
      const [left, right, up, down] = neighbors(i);
      const mean = (values[left] + values[right] + values[up] + values[down]) / 4;
      values[i] += 1.6 * (mean - values[i]);
    }
    if (sweep % 10 === 0 || sweep === MAX_SWEEPS) {
      residual = 0;
      for (let i = 0; i < COUNT; i++) if (board.domain[i]) {
        const [left, right, up, down] = neighbors(i);
        residual = Math.max(residual, Math.abs(values[i] - (values[left] + values[right] + values[up] + values[down]) / 4));
      }
      if (residual < TOLERANCE) { sweeps = sweep; break; }
    }
    sweeps = sweep;
  }
  return { values, residual, sweeps };
}

/** Paseos simétricos hasta la frontera discreta o la censura fijada. */
export function simulate(board: Board, start: number, seed: number): MonteCarlo {
  const random = rng(seed);
  let successes = 0, failures = 0, censored = 0;
  const paths: number[][] = [];
  for (let run = 0; run < REPLICAS; run++) {
    let current = start, finished = false;
    const trace = [current];
    for (let step = 1; step <= MAX_STEPS; step++) {
      current = neighbors(current)[Math.floor(random.uniform() * 4)];
      if (run < DISPLAY_PATHS && step <= DISPLAY_STEPS) trace.push(current);
      if (!board.domain[current]) {
        if (board.target[current]) successes++; else failures++;
        finished = true; break;
      }
    }
    if (!finished) censored++;
    if (run < DISPLAY_PATHS) paths.push(trace);
  }
  // Hoeffding para las dos cotas de éxito, con probabilidad total de error ≤ 0,05.
  const epsilon = Math.sqrt(Math.log(40) / (2 * REPLICAS));
  return { successes, failures, censored, lower: Math.max(0, successes / REPLICAS - epsilon), upper: Math.min(1, (successes + censored) / REPLICAS + epsilon), paths };
}

function BoardView({ board, solution, monte, cursor, mode, apply, moveCursor, locale }: { board: Board; solution: Solution; monte: MonteCarlo; cursor: number; mode: Mode; apply: (i: number, paint?: boolean) => void; moveCursor: (i: number) => void; locale: Locale }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const drag = useRef<{ active: boolean; paint: boolean; last: number }>({ active: false, paint: true, last: -1 });
  const size = Math.max(200, Math.min(width, 520));
  const position = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.floor((event.clientX - box.left) / box.width * SIDE);
    const y = Math.floor((event.clientY - box.top) / box.height * SIDE);
    return x < 0 || x >= SIDE || y < 0 || y >= SIDE ? null : index(x, y);
  };
  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const x = xOf(cursor), y = yOf(cursor);
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      moveCursor(index(Math.max(0, Math.min(SIDE - 1, x + dx)), Math.max(0, Math.min(SIDE - 1, y + dy))));
    } else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); apply(cursor); }
  };
  return <div ref={ref} style={{ width: '100%', minWidth: 0, textAlign: 'center' }}>
    <svg width={size} height={size} viewBox={`0 0 ${SIDE} ${SIDE}`} role="application" tabIndex={0} aria-label={locale === "en" ? `Board ${SIDE} by ${SIDE}. Mode ${mode}. Use arrow keys and press space to act on cell ${xOf(cursor) + 1}, ${yOf(cursor) + 1}.` : `Tablero ${SIDE} por ${SIDE}. Modo ${mode}. Usa flechas y pulsa espacio para actuar sobre la casilla ${xOf(cursor) + 1}, ${yOf(cursor) + 1}.`} onKeyDown={keyDown}
      style={{ display: 'block', maxWidth: '100%', margin: '0 auto', touchAction: 'none', cursor: 'crosshair' }}
      onPointerDown={(event) => {
        const i = position(event); if (i === null) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const paint = mode === 'domain' ? !board.domain[i] : mode === 'target' ? !board.target[i] : true;
        drag.current = { active: true, paint, last: i }; moveCursor(i); apply(i, paint);
      }}
      onPointerMove={(event) => { if (!drag.current.active || mode === 'start') return; const i = position(event); if (i !== null && i !== drag.current.last) { drag.current.last = i; moveCursor(i); apply(i, drag.current.paint); } }}
      onPointerUp={() => { drag.current.active = false; }} onPointerCancel={() => { drag.current.active = false; }}>
      {board.domain.map((inside, i) => <g key={i}>
        <rect x={xOf(i)} y={yOf(i)} width={1} height={1} fill="var(--surface)" stroke="var(--line)" strokeWidth={0.025} />
        {inside && <rect x={xOf(i)} y={yOf(i)} width={1} height={1} fill="var(--viz-1)" opacity={r2(0.12 + 0.75 * Math.max(0, Math.min(1, solution.values[i])))} />}
        {!inside && board.target[i] && adjacent(board.domain, i) && <rect x={xOf(i)} y={yOf(i)} width={1} height={1} fill="var(--viz-3)" />}
      </g>)}
      {monte.paths.map((path, i) => <polyline key={i} points={path.map((cell) => `${xOf(cell) + 0.5},${yOf(cell) + 0.5}`).join(' ')} fill="none" stroke="var(--viz-4)" strokeWidth={0.075} opacity={0.8} />)}
      <circle cx={xOf(monte.paths[0]?.[0] ?? cursor) + 0.5} cy={yOf(monte.paths[0]?.[0] ?? cursor) + 0.5} r={0.3} fill="var(--ink)" stroke="var(--surface)" strokeWidth={0.09} />
      <rect x={xOf(cursor) + 0.08} y={yOf(cursor) + 0.08} width={0.84} height={0.84} fill="none" stroke="var(--ink)" strokeWidth={0.1} strokeDasharray="0.2 0.12" />
    </svg>
  </div>;
}

export default function ExitProbabilityPDE({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
  const [board, setBoard] = useState<Board>(initialBoard);
  const [start, setStart] = useState(index(10, 10));
  const [cursor, setCursor] = useState(index(10, 10));
  const [mode, setMode] = useState<Mode>('start');
  const [seed, setSeed] = useState(INITIAL_SEED);
  const solution = useMemo(() => solve(board), [board]);
  const monte = useMemo(() => simulate(board, start, seed), [board, start, seed]);
  const activeTargets = board.target.filter((v, i) => v && adjacent(board.domain, i)).length;
  const paragraph = { color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0.6rem 0.3rem' };
  const apply = (i: number, paint?: boolean) => {
    if (mode === 'start') { if (board.domain[i]) setStart(i); return; }
    if (mode === 'domain') {
      if (onFrame(i)) return;
      const add = paint ?? !board.domain[i];
      if (!add && board.domain.filter(Boolean).length === 1 && board.domain[i]) return;
      const domain = board.domain.slice(); domain[i] = add;
      const target = board.target.map((v, j) => v && adjacent(domain, j));
      setBoard({ domain, target });
      if (!domain[start]) setStart(domain.findIndex(Boolean));
      return;
    }
    if (!adjacent(board.domain, i)) return;
    const target = board.target.slice(); target[i] = paint ?? !target[i]; setBoard({ domain: board.domain, target });
  };
  return <Widget locale={locale} layout="bottom" hint={tr("Elige inicio, dibuja el dominio o marca la frontera objetivo. También puedes mover el cursor del tablero con flechas y pulsar espacio.")} onReset={() => { setBoard(initialBoard()); setStart(index(10, 10)); setCursor(index(10, 10)); setMode('start'); setSeed(INITIAL_SEED); }} controls={<>
    <Segmented label={tr("Herramienta")} value={mode} onChange={setMode} options={[{ value: 'start', label: tr("Elegir inicio") }, { value: 'domain', label: tr("Dibujar dominio") }, { value: 'target', label: tr("Marcar objetivo") }]} />
    <Button onClick={() => setSeed((previous) => previous + 1)}>{""}{tr("Nuevos paseos")}{""}</Button>
  </>} readouts={<>
    <Readout label={tr("Solución discreta en inicio")} value={num(solution.values[start], 3)} />
    <Readout label={tr("Salidas al objetivo")} value={`${monte.successes} / ${REPLICAS}`} />
    <Readout label={tr("Censurados")} value={String(monte.censored)} />
    <Readout label={tr("Banda Monte Carlo, 95 %")} value={`${pct(monte.lower, 1)} ${en ? "to" : "a"} ${pct(monte.upper, 1)}`} />
    <Readout label={tr("Residuo máximo")} value={solution.residual.toExponential(2)} />
    <Readout label={tr("Barridos del solver")} value={String(solution.sweeps)} />
    <Readout label={tr("Casillas objetivo activas")} value={String(activeTargets)} />
    <Readout label={tr("Semilla")} value={String(seed)} />
  </>}>
    <p style={paragraph}>{""}{tr("En azul está el dominio de la retícula; la intensidad indica la probabilidad calculada. Las casillas verdes exteriores adyacentes son la frontera objetivo, las demás exteriores son salida no deseada. El punto oscuro es el inicio.")}{""}</p>
    <BoardView locale={locale} board={board} solution={solution} monte={monte} cursor={cursor} mode={mode} apply={apply} moveCursor={setCursor} />
    <Legend items={[{ label: tr("Dominio, intensidad = probabilidad"), color: 'var(--viz-1)', kind: 'area' }, { label: tr("Frontera objetivo"), color: 'var(--viz-3)', kind: 'area' }, { label: tr("Primeros pasos de tres paseos"), color: 'var(--viz-4)' }]} />
    <p style={paragraph}>{""}{tr("Toca una casilla interior para elegir el inicio. En modo dominio, arrastra para añadir o borrar casillas; la banda exterior queda libre. En modo objetivo, toca o arrastra sobre casillas exteriores que compartan un lado con el dominio. Las líneas muestran solo los primeros")}{" "}{DISPLAY_STEPS} {""}{tr("pasos de tres paseos; cada recorrido completo se usa en la estimación.")}{""}</p>
    <p style={paragraph}>{""}{tr("Para browniano estándar, L = Δ/2 y la probabilidad de salida u satisface Lu = 0 con valor 1 en la frontera objetivo y 0 en el resto, bajo las hipótesis habituales del problema de Dirichlet. Aquí resolvemos su aproximación en una retícula de")}{" "}{SIDE} × {SIDE}{""}{tr(": cada casilla interior vale el promedio de sus cuatro vecinas, y la frontera discreta son casillas exteriores adyacentes. La discretización desplaza la frontera y la rugosidad de los píxeles importa; el resultado no es una solución continua exacta.")}{""}</p>
    <p style={paragraph}>{""}{tr("Los")}{" "}{REPLICAS} {""}{tr("paseos saltan con igual probabilidad a cualquiera de las cuatro vecinas y usan exactamente la misma frontera que el sistema lineal. Un paseo que no ha salido tras")}{" "}{MAX_STEPS} {""}{tr("pasos queda censurado, no se cuenta como fracaso. La banda conservadora al 95 % combina las posibles salidas futuras de los censurados con una cota de Hoeffding; depende de las simulaciones. El residuo mide la ecuación discreta, no el error frente al dominio continuo.")}{""}</p>
    {solution.residual >= TOLERANCE && <p style={paragraph}>{""}{tr("El solver alcanzó el máximo de barridos antes de la tolerancia: interpreta el mapa como una aproximación y revisa el residuo.")}{""}</p>}
  </Widget>;
}
