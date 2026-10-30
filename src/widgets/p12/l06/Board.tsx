import { COLS, ROWS, PLAYER_COLOR, replay, winningLine, r2 } from './lib';

/*
  Tablero de Conecta 4 en SVG, para incrustar dentro de otro <svg>.
  (x0, y0) es la esquina superior izquierda del marco; cell es el lado de cada casilla.
  Columnas desde 0 a la izquierda; filas desde abajo. Primer jugador en azul, segundo en naranja.
*/
export function BoardSVG({
  moves,
  x0 = 0,
  y0 = 0,
  cell = 40,
  numbered = false,
  ghost,
  dimFrom,
}: {
  moves: number[];
  x0?: number;
  y0?: number;
  cell?: number;
  /** escribe el número de jugada (desde 1) en cada ficha */
  numbered?: boolean;
  /** columna en la que dibujar una ficha fantasma del jugador que mueve */
  ghost?: { col: number; color: string };
  /** atenúa las fichas con índice >= dimFrom (para ver posiciones anteriores) */
  dimFrom?: number;
}) {
  const g = replay(moves);
  const win = new Set(winningLine(g).map(([c, r]) => `${c}-${r}`));
  const last = moves.length - 1;
  const cx = (c: number) => r2(x0 + (c + 0.5) * cell);
  const cy = (r: number) => r2(y0 + (ROWS - r - 0.5) * cell);
  const rad = r2(cell * 0.4);
  const heights = g.map((col) => col.filter(Boolean).length);
  return (
    <g>
      <rect x={x0} y={y0} width={r2(COLS * cell)} height={r2(ROWS * cell)} rx={r2(cell * 0.18)} fill="var(--surface-sunken)" stroke="var(--line-strong)" />
      {g.map((col, c) =>
        col.map((v, r) => {
          const key = `${c}-${r}`;
          if (!v)
            return <circle key={key} cx={cx(c)} cy={cy(r)} r={rad} fill="var(--surface)" stroke="var(--line)" />;
          const dim = dimFrom !== undefined && v.index >= dimFrom;
          return (
            <g key={key} opacity={dim ? 0.18 : 1}>
              <circle cx={cx(c)} cy={cy(r)} r={rad} fill={PLAYER_COLOR[v.player]} />
              {win.has(key) && <circle cx={cx(c)} cy={cy(r)} r={r2(rad + 3)} fill="none" stroke="var(--status-good)" strokeWidth={3} />}
              {v.index === last && !win.has(key) && (
                <circle cx={cx(c)} cy={cy(r)} r={r2(rad + 3)} fill="none" stroke="var(--ink)" strokeWidth={2} />
              )}
              {numbered && (
                <text x={cx(c)} y={r2(cy(r) + cell * 0.12)} textAnchor="middle" fontSize={r2(cell * 0.32)} fontWeight={650} fill="var(--viz-surface)" style={{ fontFamily: 'var(--font-sans)' }}>
                  {v.index + 1}
                </text>
              )}
            </g>
          );
        }),
      )}
      {ghost && heights[ghost.col] < ROWS && (
        <circle cx={cx(ghost.col)} cy={cy(heights[ghost.col])} r={rad} fill={ghost.color} opacity={0.35} stroke={ghost.color} strokeWidth={2} strokeDasharray="4 3" />
      )}
    </g>
  );
}
