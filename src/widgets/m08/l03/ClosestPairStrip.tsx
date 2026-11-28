import { useMemo, useState, type ReactNode } from 'react';
import { Widget, Plot, Draggable, Segment, Slider, Segmented, Button, Readout, Callout, RichText, ControlGroup, Legend, usePlot, rng, num, type Vec2 } from '@/widgets/kit';
import { stripAnalysis, dist } from './lib';

/*
  Interactivo 3 de m08-l03: la franja del par más cercano.
  Modo «Algoritmo»: puntos arrastrables; se parte por la mediana en x, se hallan los mejores pares de cada mitad
  (δ_L, δ_R), se dibuja la franja: |x − mediana| < δ y, al elegir un punto de la franja, el rectángulo δ × 2δ que contiene a
  sus únicos candidatos (siguientes en orden de y a distancia vertical menor que δ).
  Modo «Empaquetamiento»: la prueba de que nunca caben más de ocho. El rectángulo δ × 2δ se divide en dos cuadrados δ × δ
  (las dos mitades) y cada uno en cuatro subcuadrados de lado δ/2, de diagonal δ/√2 < δ: dos puntos de una misma mitad
  en un mismo subcuadrado distarían menos de δ. Arrastra los puntos e intenta colocar el noveno.
*/

const C_L = 'var(--viz-1)';
const C_R = 'var(--viz-2)';
const C_S = 'var(--viz-5)';
const W = 12;
const H = 7.5;

function makePoints(seed: number, n: number): Vec2[] {
  const g = rng(seed);
  const pts: Vec2[] = [];
  let guard = 0;
  while (pts.length < n && guard++ < 5000) {
    const p: Vec2 = [Math.round((0.6 + g.uniform() * (W - 1.2)) * 20) / 20, Math.round((0.6 + g.uniform() * (H - 1.2)) * 20) / 20];
    if (pts.every((q) => dist(p, q) > 0.9)) pts.push(p);
  }
  return pts;
}

const INIT_ALGO: Vec2[] = [
  [1.2, 1.0], [2.5, 2.6], [0.9, 4.6], [2.9, 5.9], [4.1, 0.9], [4.4, 3.3], [5.2, 2.0], [5.3, 5.2],
  [6.1, 5.0], [6.9, 3.1], [7.4, 1.2], [8.2, 4.4], [9.0, 2.3], [9.4, 6.1], [10.6, 3.6], [11.0, 1.2],
];

const clampTo = (lo: Vec2, hi: Vec2) => (p: Vec2): Vec2 => [Math.min(hi[0], Math.max(lo[0], p[0])), Math.min(hi[1], Math.max(lo[1], p[1]))];

function Layer({ children }: { children: (c: ReturnType<typeof usePlot>) => ReactNode }) {
  return <>{children(usePlot())}</>;
}
const r2 = (v: number) => Math.round(v * 100) / 100;

/* ------------------------------------------------------------------ */
/* Modo algoritmo                                                      */
/* ------------------------------------------------------------------ */

function AlgoMode({ en }: { en: boolean }) {
  const [seed, setSeed] = useState(7);
  const [pts, setPts] = useState<Vec2[]>(INIT_ALGO);
  const [which, setWhich] = useState(0);

  const info = useMemo(() => stripAnalysis(pts), [pts]);
  const m = info.strip.length;
  const w = Math.min(which, Math.max(0, m - 1));
  const sIdx = m > 0 ? info.strip[w] : -1;
  const ys = sIdx >= 0 ? pts[sIdx][1] : 0;
  const cands = sIdx >= 0 ? info.strip.slice(w + 1).filter((i) => pts[i][1] - ys < info.delta) : [];
  const n = pts.length;
  const brute = (n * (n - 1)) / 2;
  const set = (i: number, p: Vec2) => setPts((q) => q.map((v, k) => (k === i ? p : v)));
  const rank = new Map(info.order.map((idx, r) => [idx, r]));
  const bestIsStrip = info.stripBest.d < Math.min(info.left.d, info.right.d);

  return (
    <Widget
      layout="side"
      onReset={() => {
        setSeed(7);
        setPts(INIT_ALGO);
        setWhich(0);
      }}
      hint={en ? "Drag the points. Choose a strip point with the slider: it is compared only with points in the $\\delta \\times 2\\delta$ rectangle above it." : "Arrastra los puntos. Elige un punto de la franja con el deslizador: solo se compara con los del rectángulo $\\delta \\times 2\\delta$ que tiene encima."}
      controls={
        <>
          <ControlGroup title={en ? "Strip point" : "Punto de la franja"}>
            <Slider label={en ? "Point (bottom to top)" : "Punto (de abajo arriba)"} value={m > 0 ? w + 1 : 0} min={1} max={Math.max(1, m)} step={1} onChange={(v) => setWhich(v - 1)} format={(v) => (m > 0 ? `${v} ${en ? 'of' : 'de'} ${m}` : '0')} color={C_S} disabled={m === 0} />
            <Button
              onClick={() => {
                setSeed(seed + 1);
                setPts(makePoints(seed + 1, 16));
                setWhich(0);
              }}
            >
              {en ? 'Other points' : 'Otros puntos'}
            </Button>
          </ControlGroup>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "$\\delta_L$ (left half)" : "$\\delta_L$ (mitad izquierda)"} value={num(info.left.d, 2)} color={C_L} />
          <Readout label={en ? "$\\delta_R$ (right half)" : "$\\delta_R$ (mitad derecha)"} value={num(info.right.d, 2)} color={C_R} />
          <Readout label="$\delta = \min(\delta_L, \delta_R)$" value={num(info.delta, 2)} emphasis />
          <Readout label={en ? "Points in strip" : "Puntos en la franja"} value={`${m} ${en ? 'of' : 'de'} ${n}`} />
          <Readout label={en ? "Candidates for selected point" : "Candidatos del punto elegido"} value={`${cands.length} (${en ? 'maximum' : 'máximo'} 7)`} color={C_S} />
          <Readout label={en ? "Strip comparisons" : "Comparaciones en la franja"} value={String(info.comps)} />
          <Readout label={en ? "Brute force" : "Fuerza bruta"} value={String(brute)} />
          <Readout label={en ? "Closest pair" : "Par más cercano"} value={num(info.best.d, 2)} />
          {bestIsStrip && (
            <Callout tone="good">
              <RichText text={en ? "The best pair crosses the median: without the strip it would have been missed." : "El mejor par cruza la mediana: sin la franja se habría perdido."} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[0, W]} y={[0, H]} grid={false} ticks={false} axes={false} ariaLabel={en ? "Points in the plane with median, strip and candidate rectangle" : "Puntos en el plano con la mediana, la franja y el rectángulo de candidatos"}>
        <Layer>
          {({ sx, sy }) => {
            const xm = info.xm;
            const d = info.delta;
            const stripX0 = sx(Math.max(0, xm - d));
            const stripX1 = sx(Math.min(W, xm + d));
            return (
              <g>
                <rect x={r2(stripX0)} y={r2(sy(H))} width={r2(stripX1 - stripX0)} height={r2(sy(0) - sy(H))} fill={C_S} fillOpacity={0.09} />
                <line x1={r2(sx(xm))} x2={r2(sx(xm))} y1={r2(sy(H))} y2={r2(sy(0))} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="5 4" />
                <text x={r2(sx(xm) + 4)} y={r2(sy(H) + 12)} textAnchor="start" fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  {en ? 'median' : 'mediana'}
                </text>
                <text x={r2(stripX0 + 3)} y={r2(sy(0) - 6)} fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                  {en ? 'strip of width 2' : 'franja de anchura 2'}<tspan fontFamily="var(--font-serif)" fontStyle="italic">δ</tspan>
                </text>
                {sIdx >= 0 && (
                  <rect
                    x={r2(sx(Math.max(0, xm - d)))}
                    y={r2(sy(ys + d))}
                    width={r2(sx(Math.min(W, xm + d)) - sx(Math.max(0, xm - d)))}
                    height={r2(sy(ys) - sy(ys + d))}
                    fill="none"
                    stroke="var(--ink)"
                    strokeWidth={1.8}
                  />
                )}
              </g>
            );
          }}
        </Layer>
        <Segment from={pts[info.left.i] ?? [0, 0]} to={pts[info.left.j] ?? [0, 0]} color={C_L} width={3} />
        <Segment from={pts[info.right.i] ?? [0, 0]} to={pts[info.right.j] ?? [0, 0]} color={C_R} width={3} />
        {bestIsStrip && <Segment from={pts[info.stripBest.i]} to={pts[info.stripBest.j]} color={C_S} width={3.2} />}
        <Layer>
          {({ sx, sy }) => (
            <g>
              {sIdx >= 0 &&
                cands.map((i) => <circle key={`c${i}`} cx={r2(sx(pts[i][0]))} cy={r2(sy(pts[i][1]))} r={10} fill="none" stroke="var(--ink)" strokeWidth={1.8} />)}
              {sIdx >= 0 && <circle cx={r2(sx(pts[sIdx][0]))} cy={r2(sy(pts[sIdx][1]))} r={12} fill={C_S} fillOpacity={0.28} stroke={C_S} strokeWidth={2} />}
            </g>
          )}
        </Layer>
        {pts.map((p, i) => (
          <Draggable key={i} value={p} onChange={(v) => set(i, v)} constrain={clampTo([0.15, 0.15], [W - 0.15, H - 0.15])} color={(rank.get(i) ?? 0) < info.half ? C_L : C_R} r={5.5} name={`${en ? 'point' : 'punto'} ${i + 1}`} />
        ))}
      </Plot>
      <div style={{ marginTop: '0.3rem' }}>
        <Legend
          items={[
            { label: en ? 'left half and its best pair' : 'mitad izquierda y su mejor par', color: C_L, kind: 'dot' },
            { label: en ? 'right half and its best pair' : 'mitad derecha y su mejor par', color: C_R, kind: 'dot' },
            { label: en ? 'selected point and its rectangle' : 'punto elegido y su rectángulo', color: C_S, kind: 'dot' },
          ]}
        />
      </div>
    </Widget>
  );
}

/* ------------------------------------------------------------------ */
/* Modo empaquetamiento                                                */
/* ------------------------------------------------------------------ */

const TOL = 0.04;
const INIT: Vec2[] = [
  [0, 0],
  [0.97, 0],
  [0, 0.97],
  [0.97, 0.97],
  [1, 0],
  [2, 0],
  [1, 1],
  [2, 1],
  [0.5, 0.5],
];

function PackMode({ en }: { en: boolean }) {
  const [k, setK] = useState(8);
  const [pts, setPts] = useState<Vec2[]>(INIT);
  const use = pts.slice(0, k);
  const side = (p: Vec2) => (p[0] < 1 ? 0 : 1);

  let viol = 0;
  const bad = new Set<number>();
  for (let i = 0; i < use.length; i++)
    for (let j = i + 1; j < use.length; j++)
      if (side(use[i]) === side(use[j]) && dist(use[i], use[j]) < 1 - TOL) {
        viol++;
        bad.add(i);
        bad.add(j);
      }
  const cell = (p: Vec2) => `${Math.min(3, Math.floor(p[0] / 0.5))}-${Math.min(1, Math.floor(p[1] / 0.5))}`;
  const count = new Map<string, number>();
  use.forEach((p) => count.set(cell(p), (count.get(cell(p)) ?? 0) + 1));
  const crowded = [...count.entries()].filter(([, v]) => v >= 2).map(([key]) => key);
  const left = use.filter((p) => side(p) === 0).length;
  const set = (i: number, p: Vec2) => setPts((q) => q.map((v, t) => (t === i ? p : v)));

  return (
    <Widget
      layout="side"
      onReset={() => {
        setK(8);
        setPts(INIT);
      }}
      hint={en ? "Two points in the same half (same color) must be at least $\\delta = 1$ apart. Each subsquare of side $\\delta/2$ has a diagonal shorter than $\\delta$, so it cannot hold two." : "Dos puntos de la misma mitad (mismo color) deben distar al menos $\\delta = 1$. Cada subcuadrado de lado $\\delta/2$ tiene diagonal menor que $\\delta$: no admite dos."}
      controls={
        <ControlGroup title={en ? "Points in the rectangle" : "Puntos en el rectángulo"}>
          <Slider label={en ? "Number of points" : "Número de puntos"} value={k} min={3} max={9} step={1} onChange={setK} format={(v) => String(v)} />
          <Button onClick={() => setPts(INIT)}>{en ? 'Initial arrangement' : 'Colocación inicial'}</Button>
        </ControlGroup>
      }
      readouts={
        <>
          <Readout label={en ? "Points left / right" : "Puntos a la izquierda / derecha"} value={`${left} / ${use.length - left}`} />
          <Readout label={en ? "Pairs in same half at distance $< \\delta$" : "Pares de la misma mitad a distancia $< \\delta$"} value={String(viol)} emphasis />
          <Readout label={en ? "Subsquares with 2 or more points" : "Subcuadrados con 2 o más puntos"} value={String(crowded.length)} />
          {k === 9 && viol > 0 && (
            <Callout tone="warn">
              <RichText text={en ? "With 9 points and 8 subsquares, the pigeonhole principle puts two in the same subsquare; being in the same half, they are less than $\\delta$ apart. Impossible." : "Con 9 puntos hay 8 subcuadrados y 9 puntos: por el principio del palomar dos comparten subcuadrado, y siendo de la misma mitad distan menos de $\\delta$. Imposible."} />
            </Callout>
          )}
          {k <= 8 && viol === 0 && (
            <Callout tone="good">
              <RichText text={en ? "Valid arrangement. With eight points there is only one: the four corners of each square." : "Colocación válida. Con ocho puntos solo cabe una: las cuatro esquinas de cada cuadrado."} />
            </Callout>
          )}
        </>
      }
    >
      <Plot x={[-0.3, 2.3]} y={[-0.3, 1.3]} grid={false} ticks={false} axes={false} ariaLabel={en ? "Rectangle delta by two delta divided into eight subsquares" : "Rectángulo de lado delta por dos delta dividido en ocho subcuadrados"}>
        <Layer>
          {({ sx, sy }) => (
            <g>
              {[0, 1, 2, 3].flatMap((i) =>
                [0, 1].map((j) => (
                  <rect key={`${i}-${j}`} x={r2(sx(i * 0.5))} y={r2(sy((j + 1) * 0.5))} width={r2(sx(0.5) - sx(0))} height={r2(sy(0) - sy(0.5))} fill={crowded.includes(`${i}-${j}`) ? 'var(--viz-8)' : 'none'} fillOpacity={0.3} stroke="var(--ink-3)" strokeWidth={0.8} />
                )),
              )}
              <rect x={r2(sx(0))} y={r2(sy(1))} width={r2(sx(2) - sx(0))} height={r2(sy(0) - sy(1))} fill="none" stroke="var(--ink)" strokeWidth={1.8} />
              <line x1={r2(sx(1))} x2={r2(sx(1))} y1={r2(sy(1.12))} y2={r2(sy(-0.12))} stroke="var(--ink-2)" strokeWidth={1.3} strokeDasharray="5 4" />
              <text x={r2(sx(0.5))} y={r2(sy(1.12) - 2)} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                {en ? 'left half, ' : 'mitad izquierda, '}<tspan fontFamily="var(--font-serif)" fontStyle="italic">δ</tspan> × <tspan fontFamily="var(--font-serif)" fontStyle="italic">δ</tspan>
              </text>
              <text x={r2(sx(1.5))} y={r2(sy(1.12) - 2)} textAnchor="middle" fontSize={10.5} fill="var(--ink-2)" fontFamily="var(--font-sans)">
                {en ? 'right half, ' : 'mitad derecha, '}<tspan fontFamily="var(--font-serif)" fontStyle="italic">δ</tspan> × <tspan fontFamily="var(--font-serif)" fontStyle="italic">δ</tspan>
              </text>
              {use.map((p, i) =>
                use.slice(i + 1).map((q, jj) =>
                  side(p) === side(q) && dist(p, q) < 1 - TOL ? <line key={`v${i}-${jj}`} x1={r2(sx(p[0]))} y1={r2(sy(p[1]))} x2={r2(sx(q[0]))} y2={r2(sy(q[1]))} stroke="var(--viz-8)" strokeWidth={2.2} /> : null,
                ),
              )}
            </g>
          )}
        </Layer>
        {use.map((p, i) => (
          <Draggable key={i} value={p} onChange={(v) => set(i, v)} constrain={clampTo([0, 0], [2, 1])} color={side(p) === 0 ? C_L : C_R} r={6} name={`${en ? 'point' : 'punto'} ${i + 1}`} />
        ))}
      </Plot>
    </Widget>
  );
}

export default function ClosestPairStrip({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [mode, setMode] = useState<'algo' | 'pack'>('algo');
  return (
    <div>
      <div style={{ marginBottom: '0.6rem' }}>
        <Segmented
          options={[
            { value: 'algo', label: en ? 'Algorithm' : 'Algoritmo' },
            { value: 'pack', label: en ? 'Packing' : 'Empaquetamiento' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      {mode === 'algo' ? <AlgoMode en={en} /> : <PackMode en={en} />}
    </div>
  );
}
