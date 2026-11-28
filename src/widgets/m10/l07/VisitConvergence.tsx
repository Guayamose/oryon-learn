import { useMemo, useState } from 'react';
import { Widget, LineChart, Segmented, Slider, Readout, Callout, RichText, useWidth, useNarrow, VIZ, num, pct, r2, rng } from '@/widgets/kit';
import { MCTS, c4Game, c4FromString, logCheckpoints, useMounted } from './lib';

/*
  Interactivo 4 de m10-l07: convergencia de las visitas.
  Pregunta: ¿cómo se reparten las visitas de la raíz y a qué convergen las medias de sus hijos?
  Posición de Conecta 4 con 16 casillas libres (la de la celda «La posición de la figura, resuelta»), juega X.
  Valores exactos de cada jugada, calculados en esa celda con un solucionador negamax completo: columna 7 gana,
  columna 3 tablas, columnas 1, 2 y 5 pierden. El widget ejecuta en el navegador el mismo MCTS con UCT de la lección
  (simulaciones uniformes, recompensas en [0, 1]) hasta 100 000 iteraciones y guarda, en puntos de control
  logarítmicos, la proporción de visitas N_j / N y la media Q_j = W_j / N_j de cada hijo.
  Descubre: la proporción de visitas de la jugada ganadora tiende a 1, su media sube despacio hacia 1, y las medias de
  las jugadas perdedoras se congelan lejos de 0 porque dejan de visitarse.
*/

const POS = '47134413416646662452275672';
/** valor exacto en [0, 1] para X, de la celda de la lección */
const EXACT: Record<number, number> = { 0: 0, 1: 0, 2: 0.5, 4: 0, 6: 1 };
const COLS = [6, 2, 0, 1, 4];
const COLOR: Record<number, string> = { 6: VIZ(1), 2: VIZ(2), 0: VIZ(5), 1: VIZ(7), 4: VIZ(8) };
const LABEL: Record<number, string> = { 6: 'col 7 (gana)', 2: 'col 3 (tablas)', 0: 'col 1 (pierde)', 1: 'col 2 (pierde)', 4: 'col 5 (pierde)' };
const TOTAL = 100000;

type CKey = 'low' | 'std' | 'high';
const CS: Record<CKey, { c: number; label: string }> = {
  low: { c: 0.7, label: 'c = 0.7' },
  std: { c: Math.SQRT2, label: 'c = √2' },
  high: { c: 2 * Math.SQRT2, label: 'c = 2√2' },
};

interface Snap {
  it: number;
  share: Record<number, number>;
  q: Record<number, number>;
}

function runSearch(seed: number, c: number): { snaps: Snap[]; lockIn: number } {
  const m = new MCTS(c4Game, c4FromString(POS), c, rng(seed));
  const cps = logCheckpoints(TOTAL, 10).filter((x) => x >= 5);
  const snaps: Snap[] = [];
  let k = 0;
  let lastNotBest = 0;
  for (let i = 1; i <= TOTAL; i++) {
    m.iterate();
    if (m.rootKids().length === COLS.length && m.bestMove() !== 6) lastNotBest = i;
    if (i === cps[k]) {
      const share: Record<number, number> = {};
      const q: Record<number, number> = {};
      for (const kid of m.rootKids()) {
        share[m.move[kid]] = m.N[kid] / i;
        q[m.move[kid]] = m.W[kid] / m.N[kid];
      }
      snaps.push({ it: i, share, q });
      k++;
    }
  }
  return { snaps, lockIn: lastNotBest + 1 };
}

const fmtIt = (v: number) => (v >= 1000 ? `${num(v / 1000, 0)} k` : num(v, 0));

export default function VisitConvergence({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels: Record<number, string> = en ? {6:'col 7 (win)', 2:'col 3 (draw)', 0:'col 1 (loss)', 1:'col 2 (loss)', 4:'col 5 (loss)'} : LABEL;
  const mounted = useMounted();
  const [seed, setSeed] = useState<'1' | '2' | '3'>('1');
  const [ck, setCk] = useState<CKey>('std');
  const [idx, setIdx] = useState<number | null>(null);
  const narrow = useNarrow();
  const [bref, bw] = useWidth<HTMLDivElement>(220, 160);

  const data = useMemo(() => (mounted ? runSearch(Number(seed) * 7919, CS[ck].c) : null), [mounted, seed, ck]);
  const snaps = data?.snaps ?? [];
  const cur = snaps.length ? snaps[Math.min(idx ?? snaps.length - 1, snaps.length - 1)] : null;

  const shareSeries = COLS.map((c) => ({
    name: labels[c],
    color: COLOR[c],
    points: snaps.filter((s) => s.share[c] !== undefined).map((s) => [s.it, s.share[c]] as [number, number]),
  }));
  const qSeries = [
    ...COLS.map((c) => ({
      name: labels[c],
      color: COLOR[c],
      points: snaps.filter((s) => s.q[c] !== undefined).map((s) => [s.it, s.q[c]] as [number, number]),
    })),
    { name: (en ? "minimax: win" : 'minimax: gana'), color: VIZ(1), dashed: true, points: [[5, 1], [TOTAL, 1]] as [number, number][] },
    { name: (en ? "minimax: draw" : 'minimax: tablas'), color: VIZ(2), dashed: true, points: [[5, 0.5], [TOTAL, 0.5]] as [number, number][] },
    { name: (en ? "minimax: loss" : 'minimax: pierde'), color: 'var(--ink-2)', dashed: true, points: [[5, 0], [TOTAL, 0]] as [number, number][] },
  ];

  // tablero de la posición
  const cell = Math.max(14, Math.min(26, Math.floor((bw - 8) / 7)));
  const bwPx = cell * 7;
  const board = c4FromString(POS);

  const reset = () => {
    setSeed('1');
    setCk('std');
    setIdx(null);
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Move the iteration slider to see how visits were distributed over time; change the seed and constant c." : "Mueve el deslizador de iteraciones para ver cómo estaban repartidas las visitas en cada momento; cambia la semilla y la constante c."}
      controls={
        <>
          <Segmented label={en ? "Seed" : "Semilla"} value={seed} onChange={(v) => { setSeed(v); setIdx(null); }} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
          <Segmented label={en ? "Exploration constant" : "Constante de exploración"} value={ck} onChange={(v) => { setCk(v); setIdx(null); }} options={(Object.keys(CS) as CKey[]).map((k) => ({ value: k, label: CS[k].label }))} />
          {snaps.length > 0 && (
            <Slider
              label={en ? "Iterations" : "Iteraciones"}
              value={idx ?? snaps.length - 1}
              min={0}
              max={snaps.length - 1}
              step={1}
              onChange={(v) => setIdx(Math.round(v))}
              format={(v) => fmtIt(snaps[Math.round(v)]?.it ?? 0)}
            />
          )}
        </>
      }
      readouts={
        cur ? (
          <>
            <Readout label={en ? "Iterations" : "Iteraciones"} value={num(cur.it, 0)} />
            <Readout label={en ? "Visits to column 7" : "Visitas a la columna 7"} value={pct(cur.share[6] ?? 0, 1)} emphasis />
            <Readout label={en ? "Column 7 mean Q" : "Media Q de la columna 7"} value={num(cur.q[6] ?? 0, 3)} />
            <Readout label={en ? "Column 3 mean Q (draw)" : "Media Q de la columna 3 (tablas)"} value={num(cur.q[2] ?? 0, 3)} />
            <Readout label={en ? "Column 7 is most visited since" : "La columna 7 es la más visitada desde"} value={data && data.lockIn <= TOTAL ? `${en ? 'iteration' : 'la iteración'} ${num(data.lockIn, 0)}` : (en ? "never" : 'nunca')} />
            {cur.it >= 3000 && <Callout tone="info">
              <RichText text={(en ? `Losing moves have means between ${num(Math.min(cur.q[0] ?? 1, cur.q[1] ?? 1, cur.q[4] ?? 1), 2)} and ${num(Math.max(cur.q[0] ?? 0, cur.q[1] ?? 0, cur.q[4] ?? 0), 2)}, far from their exact value of 0: once they appear worse, UCT nearly stops visiting them.` : `Las jugadas perdedoras se quedan con medias entre ${num(Math.min(cur.q[0] ?? 1, cur.q[1] ?? 1, cur.q[4] ?? 1), 2)} y ${num(Math.max(cur.q[0] ?? 0, cur.q[1] ?? 0, cur.q[4] ?? 0), 2)}, lejos de su valor exacto 0: en cuanto se ve que son peores, UCT casi deja de visitarlas.`)} />
            </Callout>}
          </>
        ) : (
          <Readout label={en ? "Status" : "Estado"} value={en ? "calculating…" : "calculando…"} />
        )
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 13rem) minmax(0, 1fr)', gap: '0.75rem', alignItems: 'start' }}>
        <div ref={bref} style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', marginBottom: 4 }}>{en ? "X to play. Exact value of each column" : "Juega X. Valor exacto de cada columna"}</div>
          <svg width={bwPx} height={cell * 6 + 34} role="img" aria-label={en ? "Connect Four position with exact move values" : "Posición de Conecta 4 con los valores exactos de cada jugada"}>
            <rect x={0} y={0} width={bwPx} height={cell * 6} rx={4} fill="var(--viz-surface)" stroke="var(--viz-grid)" />
            {Array.from({ length: 42 }, (_, i) => {
              const c = Math.floor(i / 6);
              const f = i % 6;
              const v = board.b[i];
              const cx = r2(c * cell + cell / 2);
              const cy = r2((5 - f) * cell + cell / 2);
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={r2(cell * 0.4)}
                  fill={v === 1 ? 'var(--ink)' : v === 2 ? 'var(--viz-surface)' : 'transparent'}
                  stroke={v === 0 ? 'var(--viz-grid)' : 'var(--ink)'}
                  strokeWidth={v === 2 ? 2 : 1}
                />
              );
            })}
            {COLS.map((c) => (
              <g key={c}>
                <rect x={r2(c * cell + 2)} y={cell * 6 + 4} width={cell - 4} height={12} rx={3} fill={COLOR[c]} />
                <text x={r2(c * cell + cell / 2)} y={cell * 6 + 30} textAnchor="middle" style={{ font: '600 11px var(--font-sans)', fill: 'var(--ink)' }}>
                  {EXACT[c] === 1 ? '+1' : EXACT[c] === 0.5 ? '½' : '0'}
                </text>
              </g>
            ))}
          </svg>
          <div style={{ font: '400 0.72rem var(--font-sans)', color: 'var(--ink-2)', marginTop: 2 }}>{en ? "X: filled pieces. O: hollow pieces. Under each playable column are its chart color and exact value (+1 win, ½ draw, 0 loss)." : "X: fichas rellenas. O: huecas. Bajo cada columna jugable, su color en las gráficas y su valor exacto (+1 gana, ½ tablas, 0 pierde)."}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 2px 0.25rem' }}>{en ? "Visit share for each root child" : "Proporción de visitas de cada hijo de la raíz"}</div>
          <LineChart
            series={shareSeries}
            x={{ label: (en ? "iterations" : 'iteraciones'), log: true, domain: [5, TOTAL], format: fmtIt }}
            y={{ domain: [0, 1], format: (v) => pct(v, 0) }}
            height={narrow ? 190 : 210}
            marker={cur?.it}
          />
        </div>
      </div>
      <div style={{ marginTop: '0.5rem', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 2px 0.25rem' }}>{en ? "Mean Q = W/N for each child and exact minimax value (dashed)" : "Media Q = W/N de cada hijo y su valor minimax exacto (discontinuo)"}</div>
        <LineChart series={qSeries} x={{ label: (en ? "iterations" : 'iteraciones'), log: true, domain: [5, TOTAL], format: fmtIt }} y={{ domain: [0, 1], format: (v) => num(v, 1) }} height={narrow ? 200 : 230} marker={cur?.it} endDots={false} />
      </div>
    </Widget>
  );
}
