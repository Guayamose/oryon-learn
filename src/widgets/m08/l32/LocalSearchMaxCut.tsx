import { useMemo, useState } from 'react';
import { Widget, Segmented, Button, Readout, Legend, RichText, useWidth, useNarrow, rng, num } from '@/widgets/kit';
import { K44, cutSize, maxCutBrute, randomCutGraph, vertexStats, px, type CutGraph } from './lib';

/*
  Interactivo 5 de m08-l32: búsqueda local para MAX-CUT.
  Pregunta: ¿por qué un óptimo local (ningún vértice mejora el corte al cambiar de lado) corta al menos m/2 aristas,
  y cuánto puede quedarse por debajo del óptimo?
  El lector mueve vértices de lado con un clic o deja que la búsqueda local mueva el de mayor ganancia. Cada vértice
  muestra «cortadas/grado»; los que tienen ganancia positiva llevan un anillo. En un óptimo local todos cumplen
  cortadas >= grado/2, y sumando sale corte >= m/2. El óptimo se calcula por fuerza bruta en el navegador.
*/

type Key = 'azar' | 'k44';
const BLUE = 'var(--viz-1)';
const ORANGE = 'var(--viz-2)';
const MAG = 'var(--viz-5)';

function startAssign(key: Key, seed: number, n: number): number[] {
  if (key === 'k44') return [0, 0, 1, 1, 0, 0, 1, 1];
  const r = rng(seed * 31 + 5);
  return Array.from({ length: n }, () => (r.uniform() < 0.5 ? 0 : 1));
}

export default function LocalSearchMaxCut({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [key, setKey] = useState<Key>('azar');
  const [gseed, setGseed] = useState(3);
  const [aseed, setAseed] = useState(1);
  const g: CutGraph = useMemo(() => (key === 'k44' ? K44 : randomCutGraph(gseed, 10, 0.4)), [key, gseed]);
  const [x, setX] = useState<number[]>(() => startAssign('azar', 1, 10));
  const [moves, setMoves] = useState(0);
  const [wrapRef, W] = useWidth<HTMLDivElement>(640, 280);
  const narrow = useNarrow();

  const opt = useMemo(() => maxCutBrute(g), [g]);
  const st = vertexStats(g, x);
  const c = cutSize(g, x);
  const m = g.edges.length;
  const bestGain = Math.max(...st.gain);
  const local = bestGain <= 0;

  const load = (k: Key) => {
    setKey(k);
    const n = k === 'k44' ? 8 : 10;
    setX(startAssign(k, aseed, n));
    setMoves(0);
  };
  const step = (xs: number[]) => {
    const s = vertexStats(g, xs);
    let best = -1;
    for (let i = 0; i < g.n; i++) if (s.gain[i] > 0 && (best < 0 || s.gain[i] > s.gain[best])) best = i;
    if (best < 0) return null;
    const nx = [...xs];
    nx[best] ^= 1;
    return nx;
  };
  const oneStep = () => {
    const nx = step(x);
    if (nx) {
      setX(nx);
      setMoves((k) => k + 1);
    }
  };
  const toLocal = () => {
    let cur = x;
    let k = 0;
    for (;;) {
      const nx = step(cur);
      if (!nx) break;
      cur = nx;
      k++;
    }
    setX(cur);
    setMoves((q) => q + k);
  };
  const flip = (i: number) => {
    const nx = [...x];
    nx[i] ^= 1;
    setX(nx);
    setMoves((k) => k + 1);
  };

  const H = narrow ? 300 : 330;
  const S = Math.min(W, narrow ? W : 560);
  const ox = (W - S) / 2;
  const P = (i: number) => [px(ox + 24 + (S - 48) * g.pos[i][0]), px(20 + (H - 40) * g.pos[i][1])] as const;
  const R = narrow ? 13 : 15;

  const explain = local
    ? (en ? `Local optimum: no vertex gains by switching sides, so each has at least half its edges cut. Summing over vertices, $2 \\cdot \\text{cut} \\ge \\sum_v d(v) = 2m$: cut $= ${c} \\ge m/2 = ${num(m / 2, 1)}$. The optimum is ${opt.value}${c < opt.value ? `, so this local optimum achieves ${num((100 * c) / opt.value, 1)}% of the maximum` : ': local search found it here'}.` : `Óptimo local: ningún vértice gana al cambiar de lado, así que cada uno tiene al menos la mitad de sus aristas cortadas. Sumando sobre los vértices, $2 \\cdot \\text{corte} \\ge \\sum_v d(v) = 2m$: corte $= ${c} \\ge m/2 = ${num(m / 2, 1)}$. El óptimo es ${opt.value}${c < opt.value ? `, así que este óptimo local se queda en el ${num((100 * c) / opt.value, 1)} % del máximo` : ': aquí la búsqueda local lo ha encontrado'}.`)
    : (en ? `Ringed vertices have more uncut than cut edges, and moving them increases the cut by their gain $d(v) - 2\\,c(v)$. Each move adds at least 1, so on an unweighted graph the search stops after at most $m = ${m}$ moves.` : `Hay vértices con anillo: tienen más aristas no cortadas que cortadas, y moverlos sube el corte en su ganancia $d(v) - 2\\,c(v)$. Cada movimiento suma al menos 1, así que en un grafo sin pesos la búsqueda para tras $m = ${m}$ movimientos como mucho.`);

  return (
    <Widget
      locale={locale}
      onReset={() => {
        setGseed(3);
        setAseed(1);
        setKey('azar');
        setX(startAssign('azar', 1, 10));
        setMoves(0);
      }}
      hint={en ? "Click a vertex to switch sides, or let local search move the one with the greatest gain. In K₄,₄ the starting point is already a local optimum." : "Pulsa un vértice para cambiarlo de lado, o deja que la búsqueda local mueva el de mayor ganancia. En K₄,₄ el punto de partida ya es un óptimo local."}
      controls={
        <>
          <Segmented<Key>
            label={en ? "Graph" : "Grafo"}
            value={key}
            onChange={(k) => load(k)}
            options={[
              { value: 'azar', label: 'G(10, 0.4)' },
              { value: 'k44', label: 'K₄,₄' },
            ]}
          />
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="primary" onClick={oneStep} disabled={local}>
              {en ? 'One move' : 'Un movimiento'}
            </Button>
            <Button onClick={toLocal} disabled={local}>
              {en ? 'Until a local optimum' : 'Hasta un óptimo local'}
            </Button>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button
              onClick={() => {
                const s = aseed + 1;
                setAseed(s);
                setX(startAssign(key === 'k44' ? 'azar' : key, s, g.n));
                setMoves(0);
              }}
            >
              {en ? 'Another random partition' : 'Otro reparto al azar'}
            </Button>
            {key === 'azar' && (
              <Button
                onClick={() => {
                  const s = gseed + 1;
                  setGseed(s);
                  setX(startAssign('azar', aseed, 10));
                  setMoves(0);
                }}
              >
                {en ? 'Another graph' : 'Otro grafo'}
              </Button>
            )}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Cut edges" : "Aristas cortadas"} value={`${c}`} color={MAG} emphasis />
          <Readout label="$m/2$" value={num(m / 2, 1)} />
          <Readout label={en ? "Optimum (brute force)" : "Óptimo (fuerza bruta)"} value={`${opt.value}`} />
          <Readout label={en ? "Largest gain" : "Mayor ganancia"} value={bestGain > 0 ? `+${bestGain}` : `${bestGain}`} />
          <Readout label={en ? "Moves" : "Movimientos"} value={`${moves}`} />
        </>
      }
    >
      <div ref={wrapRef} style={{ minWidth: 0 }}>
        <svg width={W} height={H} role="img" aria-label={en ? "Graph with vertices on two sides and cut edges highlighted" : "Grafo con los vértices repartidos en dos lados y las aristas cortadas resaltadas"} style={{ display: 'block', maxWidth: '100%' }}>
          {g.edges.map(([u, v], k) => {
            const [ax, ay] = P(u);
            const [bx, by] = P(v);
            const cut = x[u] !== x[v];
            return <line key={k} x1={ax} y1={ay} x2={bx} y2={by} stroke={cut ? MAG : 'var(--ink-3)'} strokeWidth={cut ? 2.4 : 1.2} strokeOpacity={cut ? 0.9 : 0.5} strokeDasharray={cut ? undefined : '4 3'} />;
          })}
          {Array.from({ length: g.n }, (_, i) => {
            const [cx, cy] = P(i);
            const col = x[i] ? ORANGE : BLUE;
            const ring = st.gain[i] > 0;
            return (
              <g key={i} onClick={() => flip(i)} style={{ cursor: 'pointer' }}>
                {ring && <circle cx={cx} cy={cy} r={R + 5} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="3 2" />}
                <circle cx={cx} cy={cy} r={R} fill={col} stroke="var(--surface)" strokeWidth={2} />
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" style={{ font: `700 ${narrow ? 9.5 : 10.5}px var(--font-sans)`, fill: 'var(--surface)', pointerEvents: 'none' }}>
                  {`${st.cut[i]}/${st.deg[i]}`}
                </text>
              </g>
            );
          })}
        </svg>
        <Legend
          items={[
            { label: en ? 'side 0' : 'lado 0', color: BLUE, kind: 'dot' },
            { label: en ? 'side 1' : 'lado 1', color: ORANGE, kind: 'dot' },
            { label: en ? 'cut edge' : 'arista cortada', color: MAG, kind: 'line' },
            { label: en ? 'moving improves the cut (ring)' : 'mejora al moverlo (anillo)', color: 'var(--ink)', kind: 'line' },
          ]}
        />
        <div style={{ marginTop: '0.4rem', minHeight: '4.6em', font: '0.86rem/1.45 var(--font-sans)', color: 'var(--ink-2)' }} aria-live="polite">
          <RichText text={`${en ? 'Each vertex shows cut edges / degree.' : 'Cada vértice muestra cortadas/grado.'} ${explain}`} />
        </div>
      </div>
    </Widget>
  );
}
