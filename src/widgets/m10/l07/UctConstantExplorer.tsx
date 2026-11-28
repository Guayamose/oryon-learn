import { useEffect, useMemo, useRef, useState } from 'react';
import { Widget, Plot, Segment, PointMark, Slider, Segmented, Readout, Callout, RichText, Legend, useWidth, useNarrow, VIZ, num, pct, r2, rng } from '@/widgets/kit';
import { MCTS, c4Game, c4New, c4Play, wilson, useMounted } from './lib';

/*
  Interactivo 2 de m10-l07: la constante de exploración.
  Pregunta: ¿qué forma tiene el árbol de UCT según c, y cuánto cambia la fuerza del jugador?
  Arriba, el árbol que construye MCTS desde el tablero vacío del Conecta 4 con la constante c y el presupuesto elegidos,
  dibujado por capas (diagrama de carámbanos): cada rectángulo es un nodo, su anchura es su proporción de visitas
  dentro de la raíz y su color, la columna de la primera jugada. Abajo, la puntuación de MCTS con esa c contra el
  mismo MCTS con c = √2 (rival fijo), en 40 partidas por punto (20 con cada color), con intervalos de Wilson al 95 %.
  Todo se calcula en el navegador con el MCTS de la lección (recompensas en [0, 1], simulaciones uniformes).
  Descubre: con c = 0 casi todas las visitas bajan por una columna hasta mucha profundidad y el jugador pierde casi todo; con c grande el
  árbol es una búsqueda en anchura de 4 o 5 niveles; entre medias está la fuerza máxima.
*/

const ROWS = 14;
const AUTO = [0, 0.5, Math.SQRT2, 3];
const GAMES = 40;
const fmtC = (c: number) => (Math.abs(c - Math.SQRT2) < 1e-9 ? '√2' : num(c, 2));

/** una partida de MCTS(cA) contra MCTS(cB), mismo presupuesto; devuelve los puntos de A */
function playGame(cA: number, cB: number, budget: number, seed: number, aFirst: boolean) {
  const s = c4New();
  const R = rng(seed);
  while (!s.w && s.n < 42) {
    const aTurn = (s.n % 2 === 0) === aFirst;
    const m = new MCTS(c4Game, c4Game.clone(s), aTurn ? cA : cB, R);
    m.run(budget);
    c4Play(s, m.bestMove());
  }
  if (!s.w) return 0.5;
  return s.w === (aFirst ? 1 : 2) ? 1 : 0;
}

interface Rect {
  x: number;
  w: number;
  d: number;
  col: number;
}

function layout(m: MCTS<ReturnType<typeof c4New>>) {
  const rects: Rect[] = [];
  const rec = (node: number, x: number, w: number, col: number) => {
    const d = m.depth[node];
    if (d > ROWS) return;
    rects.push({ x, w, d, col });
    const kids = [...m.kids[node]].sort((a, b) => m.move[a] - m.move[b]);
    const tot = m.N[node];
    let off = x;
    for (const k of kids) {
      const kw = (w * m.N[k]) / tot;
      if (kw >= 0.0004) rec(k, off, kw, d === 0 ? m.move[k] : col);
      off += kw;
    }
  };
  rec(0, 0, 1, -1);
  return rects;
}

export default function UctConstantExplorer({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const mounted = useMounted();
  const narrow = useNarrow();
  const [ref, width] = useWidth<HTMLDivElement>(640, 260);
  const [c, setC] = useState(0);
  const [budget, setBudget] = useState<'300' | '1000'>('1000');
  const B = Number(budget);
  const [results, setResults] = useState<Record<string, { pts: number; n: number }>>({});
  const queue = useRef<number[]>([]);
  const [tick, setTick] = useState(0);

  const tree = useMemo(() => {
    if (!mounted) return null;
    const m = new MCTS(c4Game, c4New(), c, rng(7));
    m.run(B);
    let dsum = 0;
    for (let i = 0; i < m.size; i++) dsum += m.depth[i];
    const top = Math.max(...m.rootKids().map((k) => m.N[k]));
    return { rects: layout(m), size: m.size, maxDepth: m.maxDepth, meanDepth: dsum / m.size, top: top / m.N[0], best: m.bestMove() };
  }, [mounted, c, B]);

  const key = (cc: number) => `${B}|${cc.toFixed(4)}`;

  // cola de valores de c por evaluar: los de referencia y, tras una pausa, el que elijas
  useEffect(() => {
    if (!mounted) return;
    for (const cc of AUTO) if (!queue.current.includes(cc)) queue.current.push(cc);
    setTick((t) => t + 1);
  }, [mounted, B]);
  useEffect(() => {
    if (!mounted) return;
    const id = window.setTimeout(() => {
      if (!queue.current.some((x) => Math.abs(x - c) < 1e-9)) queue.current.push(c);
      setTick((t) => t + 1);
    }, 450);
    return () => window.clearTimeout(id);
  }, [mounted, c, B]);

  // un bloque de partidas por fotograma libre
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    const step = () => {
      if (cancelled) return;
      const pending = queue.current.filter((cc) => (results[key(cc)]?.n ?? 0) < GAMES);
      if (!pending.length) return;
      const cc = pending[0];
      const kk = key(cc);
      const done = results[kk]?.n ?? 0;
      const t0 = performance.now();
      let pts = 0;
      let n = 0;
      while (done + n < GAMES && performance.now() - t0 < 60) {
        const g = done + n;
        pts += playGame(cc, Math.SQRT2, B, 9000 + Math.floor(g / 2), g % 2 === 0);
        n++;
      }
      setResults((r) => ({ ...r, [kk]: { pts: (r[kk]?.pts ?? 0) + pts, n: (r[kk]?.n ?? 0) + n } }));
    };
    const id = window.setTimeout(step, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [mounted, results, tick, B]); // eslint-disable-line react-hooks/exhaustive-deps

  const points = Object.entries(results)
    .filter(([k]) => k.startsWith(`${B}|`))
    .map(([k, v]) => ({ c: Number(k.split('|')[1]), ...v }))
    .sort((a, b) => a.c - b.c);
  const curRes = results[key(c)];
  const running = queue.current.some((cc) => (results[key(cc)]?.n ?? 0) < GAMES);

  const H = narrow ? 220 : 260;
  const rowH = H / (ROWS + 1);
  const reset = () => {
    setC(0);
    setBudget('1000');
  };

  return (
    <Widget
      layout="bottom"
      onReset={reset}
      hint={en ? "Move c slowly from 0 to 3 and see the tree change from a single deep branch to near breadth-first search. Each value left in place plays 40 games against UCT with c = √2." : "Mueve c despacio de 0 a 3 y mira cómo pasa el árbol de una sola rama muy profunda a una búsqueda casi en anchura. Cada valor que dejes quieto juega 40 partidas contra UCT con c = √2."}
      controls={
        <>
          <Slider label={en ? "Exploration constant $c$" : "Constante de exploración $c$"} value={c} min={0} max={3} step={0.05} onChange={(v) => setC(Math.round(v * 20) / 20)} format={fmtC} />
          <Segmented label={en ? "Iterations per move" : "Iteraciones por jugada"} value={budget} onChange={setBudget} options={[{ value: '300', label: '300' }, { value: '1000', label: '1000' }]} />
        </>
      }
      readouts={
        tree ? (
          <>
            <Readout label={en ? "Maximum tree depth" : "Profundidad máxima del árbol"} value={String(tree.maxDepth)} emphasis />
            <Readout label={en ? "Mean node depth" : "Profundidad media de los nodos"} value={num(tree.meanDepth, 2)} />
            <Readout label={en ? "Visits to most visited child" : "Visitas al hijo más visitado"} value={pct(tree.top, 0)} />
            <Readout label={en ? "Chosen column (most visited)" : "Columna elegida (la más visitada)"} value={String(tree.best + 1)} />
            <Readout
              label={`${en ? 'Points versus UCT with c = √2' : 'Puntos frente a UCT con c = √2'} (${curRes?.n ?? 0} ${en ? 'of' : 'de'} ${GAMES} ${en ? 'games' : 'partidas'})`}
              value={curRes && curRes.n > 0 ? `${pct(curRes.pts / curRes.n, 0)} [${pct(wilson(curRes.pts, curRes.n)[0], 0)}, ${pct(wilson(curRes.pts, curRes.n)[1], 0)}]` : (en ? "playing…" : 'jugando…')}
            />
            {tree.maxDepth >= 12 && (
              <Callout tone="warn">
                <RichText text={en ? `With $c = ${fmtC(c)}$ the tree goes ${tree.maxDepth} moves deep along one line: the algorithm has fixated on the first branch that looked good.` : `Con $c = ${fmtC(c)}$ el árbol baja hasta ${tree.maxDepth} jugadas por una sola línea: el algoritmo se ha obsesionado con la primera rama que le pareció buena.`} />
              </Callout>
            )}
            {tree.maxDepth <= 5 && c >= 1.5 && (
              <Callout tone="info">
                <RichText text={en ? "The layers of 7, 49 and 343 nodes are almost complete: with so much exploration UCT resembles breadth-first search." : "Las capas de 7, 49 y 343 nodos están casi completas: con tanta exploración UCT se parece a una búsqueda en anchura."} />
              </Callout>
            )}
          </>
        ) : (
          <Readout label={en ? "Status" : "Estado"} value={en ? "calculating…" : "calculando…"} />
        )
      }
    >
      <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
        <div style={{ font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 4px 0.25rem' }}>
          {en ? 'Tree by depth: width = visit share; color = first move column' : 'El árbol por profundidades: anchura = proporción de visitas; color = columna de la primera jugada'}
        </div>
        <svg width={width} height={H + 4} role="img" aria-label={en ? "MCTS tree by depth" : "Árbol de MCTS por profundidades"}>
          {Array.from({ length: ROWS + 1 }, (_, d) => (
            <text key={d} x={2} y={r2(d * rowH + rowH * 0.7)} style={{ font: '500 10px var(--font-sans)', fill: 'var(--ink-2)' }}>
              {d}
            </text>
          ))}
          {tree?.rects.map((rc, i) => {
            const x0 = 18 + rc.x * (width - 22);
            const w = rc.w * (width - 22);
            if (w < 0.4) return null;
            return (
              <rect
                key={i}
                x={r2(x0)}
                y={r2(rc.d * rowH + 1)}
                width={r2(Math.max(0.4, w - (w > 3 ? 1 : 0)))}
                height={r2(rowH - 2)}
                fill={rc.col < 0 ? 'var(--ink-3)' : VIZ(rc.col + 1)}
                fillOpacity={rc.col < 0 ? 0.6 : Math.max(0.25, 0.95 - rc.d * 0.05)}
              />
            );
          })}
          {tree?.rects
            .filter((rc) => rc.d === 1 && rc.w * (width - 22) > 16)
            .map((rc, i) => (
              <text key={`l${i}`} x={r2(18 + (rc.x + rc.w / 2) * (width - 22))} y={r2(rowH + rowH * 0.72)} textAnchor="middle" style={{ font: '700 10px var(--font-sans)', fill: 'var(--viz-surface)' }}>
                {rc.col + 1}
              </text>
            ))}
        </svg>
        <div style={{ marginTop: '0.75rem', font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0.75rem 0 0 0.25rem' }}>
          {en ? `MCTS with c versus MCTS with c = √2, ${B} iterations per move${running ? ' (playing…)' : ''}` : `Puntos de MCTS con c frente a MCTS con c = √2, ${B} iteraciones por jugada${running ? ' (jugando…)' : ''}`}
        </div>
        <Plot x={[-0.1, 3.1]} y={[0, 1]} equal={false} height={narrow ? 180 : 200} grid="major" xStep={0.5} yStep={0.25} ticks xLabel="c" ariaLabel={en ? "Score versus exploration constant" : "Puntuación frente a la constante de exploración"}>
          <Segment from={[-0.1, 0.5]} to={[3.1, 0.5]} color="var(--ink-3)" width={1.25} dashed />
          <Segment from={[c, 0]} to={[c, 1]} color="var(--accent)" width={1.5} opacity={0.6} />
          {points.map((p) => {
            const [lo, hi] = wilson(p.pts, p.n);
            return (
              <g key={p.c}>
                <Segment from={[p.c, lo]} to={[p.c, hi]} color={VIZ(1)} width={2} opacity={p.n < GAMES ? 0.4 : 0.85} />
                <PointMark at={[p.c, p.pts / p.n]} color={VIZ(1)} r={4.5} hollow={p.n < GAMES} />
              </g>
            );
          })}
        </Plot>
        <div style={{ marginTop: 4 }}>
          <Legend
            items={[
              { label: (en ? "points per game (win 1, draw ½) and 95% Wilson interval" : 'puntos por partida (victoria 1, tablas ½) e intervalo de Wilson al 95 %'), color: VIZ(1), kind: 'dot' },
              { label: (en ? "50%: as strong as the opponent" : '50 %: tan fuerte como el rival'), color: 'var(--ink-3)', kind: 'dash' },
              { label: (en ? "current c" : 'c actual'), color: 'var(--accent)', kind: 'line' },
            ]}
          />
        </div>
      </div>
    </Widget>
  );
}
