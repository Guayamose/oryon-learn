import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Plot, Curve, Polygon, Segment, PointMark, Draggable, Select, Segmented, Readout, Legend, RichText, clamp, type Vec2 } from '@/widgets/kit';
import { PlotText, Rect, panelTitle, useNarrow, fx, sigmoid } from './lib';

/*
  Interactivo 3 de m04-l05: Jensen con pesos arrastrables.
  Pregunta: ¿dónde queda E[φ(X)] respecto de φ(E[X])?
  X toma de 2 a 5 valores (átomos) sobre la gráfica de φ; el lector arrastra su posición y su peso. El punto
  (E X, E φ(X)) es un promedio de puntos de la gráfica, así que vive dentro de su envolvente convexa: por encima de
  la curva si φ es convexa, por debajo si es cóncava. Con la sigmoide, convexa a la izquierda de 0 y cóncava a la
  derecha, el signo de la brecha depende de dónde se coloque la masa.
*/

type FKey = 'sq' | 'exp' | 'abs' | 'log' | 'sqrt' | 'sig';

interface Phi {
  label: string;
  f: (x: number) => number;
  dom: [number, number];
  view: { x: [number, number]; y: [number, number] };
  kind: string;
}

const PHIS: Record<FKey, Phi> = {
  sq: { label: 'x² (convexa)', f: (x) => x * x, dom: [-3, 3], view: { x: [-3.3, 3.3], y: [-0.8, 10] }, kind: 'convexa' },
  exp: { label: 'eˣ (convexa)', f: Math.exp, dom: [-2.5, 2.5], view: { x: [-2.8, 2.8], y: [-1, 13.5] }, kind: 'convexa' },
  abs: { label: '|x| (convexa, con pico)', f: Math.abs, dom: [-3, 3], view: { x: [-3.3, 3.3], y: [-0.4, 3.4] }, kind: 'convexa' },
  log: { label: 'log x (cóncava)', f: Math.log, dom: [0.12, 6], view: { x: [0, 6.4], y: [-2.5, 2.4] }, kind: 'cóncava' },
  sqrt: { label: '√x (cóncava)', f: Math.sqrt, dom: [0, 6], view: { x: [-0.2, 6.4], y: [-0.25, 2.9] }, kind: 'cóncava' },
  sig: { label: 'sigmoide (ni una ni otra)', f: sigmoid, dom: [-6, 6], view: { x: [-6.5, 6.5], y: [-0.18, 1.2] }, kind: 'convexa si x < 0, cóncava si x > 0' },
};

const COLORS = ['var(--viz-2)', 'var(--viz-3)', 'var(--viz-7)', 'var(--viz-4)', 'var(--viz-6)'];
const FRACS = [0.12, 0.34, 0.9, 0.58, 0.72];
const W0 = [0.35, 0.2, 0.45, 0.2, 0.2];

const positions = (k: FKey) => FRACS.map((t) => PHIS[k].dom[0] + t * (PHIS[k].dom[1] - PHIS[k].dom[0]));
const normalize = (w: number[], n: number) => {
  const s = w.slice(0, n).reduce((a, b) => a + b, 0) || 1;
  return w.map((v, i) => (i < n ? v / s : v));
};

/** Envolvente convexa (cadena monótona de Andrew). */
function hull(pts: Vec2[]): Vec2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Vec2[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Vec2[] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export default function JensenChord({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [fk, setFk] = useState<FKey>('exp');
  const [k, setK] = useState(3);
  const [xs, setXs] = useState<number[]>(positions('exp'));
  const [ws, setWs] = useState<number[]>(normalize(W0, 3));
  const narrow = useNarrow();
  const phi = PHIS[fk];
  const f = phi.f;

  const pick = (key: FKey) => {
    setFk(key);
    setXs(positions(key));
  };
  const setCount = (n: number) => {
    setK(n);
    setWs(normalize(W0, n));
  };
  const setX = (i: number, x: number) => setXs((a) => a.map((v, j) => (j === i ? clamp(x, phi.dom[0], phi.dom[1]) : v)));
  const setW = (i: number, h: number) =>
    setWs((w) => {
      const cur = w[i];
      const hh = clamp(h, 0.03, 0.94);
      const rest = 1 - cur;
      const next = w.map((v, j) => (j >= k ? v : j === i ? hh : rest < 1e-9 ? (1 - hh) / (k - 1) : (v * (1 - hh)) / rest));
      return normalize(next.map((v, j) => (j < k ? Math.max(0.02, v) : v)), k);
    });

  const idx = Array.from({ length: k }, (_, i) => i);
  const m = idx.reduce((s, i) => s + ws[i] * xs[i], 0);
  const EF = idx.reduce((s, i) => s + ws[i] * f(xs[i]), 0);
  const Fm = f(m);
  const gap = EF - Fm;
  const variance = idx.reduce((s, i) => s + ws[i] * (xs[i] - m) ** 2, 0);
  const pts = idx.map((i) => [xs[i], f(xs[i])] as Vec2);
  const H = hull(pts);
  const curve = Array.from({ length: 241 }, (_, i) => {
    const x = phi.dom[0] + ((phi.dom[1] - phi.dom[0]) * i) / 240;
    return [x, f(x)] as Vec2;
  });
  const barW = (phi.view.x[1] - phi.view.x[0]) * 0.035;
  const margin = { left: 34, right: 12, top: 10, bottom: 24 };
  const verdict = Math.abs(gap) < 1e-3 ? (en ? "zero gap" : 'brecha nula') : gap > 0 ? 'E φ(X) > φ(E X)' : 'E φ(X) < φ(E X)';

  return (
    <Widget locale={localeOverride}
      layout="bottom"
      onReset={() => {
        setFk('exp');
        setK(3);
        setXs(positions('exp'));
        setWs(normalize(W0, 3));
      }}
      hint={en ? "Drag points on the graph to move values of $X$, and drag bar handles to change their weights. Change $\\varphi$: what happens to the gap if it is concave? What about the sigmoid?" : "Arrastra los puntos de la gráfica para mover los valores de $X$, y las asas de las barras para cambiar sus pesos. Cambia $\\varphi$: ¿qué pasa con la brecha si es cóncava? ¿Y con la sigmoide?"}
      controls={
        <>
          <Select label={en ? "Function $\\varphi$" : "Función $\\varphi$"} value={fk} options={(Object.keys(PHIS) as FKey[]).map((key) => ({ value: key, label: en ? ({ sq: 'x² (convex)', exp: 'eˣ (convex)', abs: '|x| (convex, with kink)', log: 'log x (concave)', sqrt: '√x (concave)', sig: 'sigmoid (neither)' } as Record<FKey, string>)[key] : PHIS[key].label }))} onChange={pick} />
          <Segmented label={en ? "Possible values of $X$" : "Valores posibles de $X$"} value={String(k)} onChange={(v) => setCount(Number(v))} options={['2', '3', '4', '5'].map((v) => ({ value: v, label: v }))} />
        </>
      }
      readouts={
        <>
          <Readout label="$\E[X]$" value={fx(m, 3)} />
          <Readout label={String.raw`$\varphi(\E[X])$`} value={fx(Fm, 3)} color="var(--ink)" />
          <Readout label={String.raw`$\E[\varphi(X)]$`} value={fx(EF, 3)} color="var(--viz-5)" />
          <Readout label={en ? String.raw`Gap $\E[\varphi(X)] - \varphi(\E[X])$` : String.raw`Brecha $\E[\varphi(X)] - \varphi(\E[X])$`} value={fx(gap, 4)} emphasis />
          <Readout label={en ? "Sign" : "Signo"} value={verdict} />
          {fk === 'sq' && <Readout label={en ? String.raw`$\Var(X)$ (equal to the gap)` : String.raw`$\Var(X)$ (coincide con la brecha)`} value={fx(variance, 4)} />}
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={en ? `Graph of $\\varphi$ (${({convexa: "convex", "cóncava": "concave", "convexa si x < 0, cóncava si x > 0": "convex if x < 0, concave if x > 0"} as Record<string, string>)[phi.kind]}); points are values of $X$, sized in proportion to their weights` : `Gráfica de $\\varphi$ (${phi.kind}); los puntos son los valores de $X$, de tamaño proporcional a su peso`} />
        </div>
        <Plot x={phi.view.x} y={phi.view.y} equal={false} height={narrow ? 280 : 330} grid="major" margin={margin} ariaLabel={en ? "Function graph and weighted average of its points" : "Gráfica de la función y promedio ponderado de sus puntos"}>
          {H.length >= 3 && <Polygon points={H} fill="var(--viz-5)" fillOpacity={0.14} stroke="var(--viz-5)" width={1.25} />}
          {H.length === 2 && <Segment from={H[0]} to={H[1]} color="var(--viz-5)" width={1.5} />}
          <Curve points={curve} color="var(--viz-1)" width={2.5} />
          <Segment from={[m, phi.view.y[0]]} to={[m, Math.max(EF, Fm)]} color="var(--ink-3)" width={1} dashed />
          <Segment from={[m, Fm]} to={[m, EF]} color="var(--viz-5)" width={5} />
          <PointMark at={[m, Fm]} color="var(--ink)" r={5} />
          <PointMark at={[m, EF]} color="var(--viz-5)" r={6.5} />
          {idx.map((i) => (
            <Draggable key={i} value={[xs[i], f(xs[i])]} onChange={(p) => setX(i, p[0])} constrain={(p) => { const x = clamp(p[0], phi.dom[0], phi.dom[1]); return [x, f(x)]; }} color={COLORS[i]} r={4 + 9 * ws[i]} name={en ? `value ${i + 1} of X, weight ${fx(ws[i], 2)}` : `valor ${i + 1} de X, peso ${fx(ws[i], 2)}`} />
          ))}
        </Plot>
      </div>
      <div style={{ minWidth: 0, marginTop: '0.2rem' }}>
        <div style={panelTitle}>
          <RichText text={en ? "Weights $p_i = \\Pr(X = x_i)$ (sum to 1: increasing one shares the remainder among the others)" : "Pesos $p_i = \\Pr(X = x_i)$ (suman 1: al subir uno, los demás se reparten el resto)"} />
        </div>
        <Plot x={phi.view.x} y={[0, 1.08]} equal={false} height={narrow ? 120 : 130} grid={false} margin={{ left: 34, right: 12, top: 6, bottom: 8 }} ticks={false} ariaLabel={en ? "Weights of each value" : "Pesos de cada valor"}>
          <Segment from={[phi.view.x[0], 0]} to={[phi.view.x[1], 0]} color="var(--ink-3)" width={1} />
          {idx.map((i) => (
            <g key={i}>
              <Rect x0={xs[i] - barW} x1={xs[i] + barW} y0={0} y1={ws[i]} fill={COLORS[i]} opacity={0.7} />
              <PlotText at={[xs[i], ws[i]]} offset={[0, -16]} style={{ fontSize: 11 }}>{fx(ws[i], 2)}</PlotText>
            </g>
          ))}
          {idx.map((i) => (
            <Draggable key={`w${i}`} value={[xs[i], ws[i]]} onChange={(p) => setW(i, p[1])} constrain={(p) => [xs[i], clamp(p[1], 0.03, 0.94)]} color={COLORS[i]} r={5} name={en ? `weight of value ${i + 1}` : `peso del valor ${i + 1}`} />
          ))}
        </Plot>
      </div>
      <div style={{ marginTop: '0.25rem' }}>
        <Legend
          items={[
            { label: (en ? "graph of $\\varphi$" : 'gráfica de $\\varphi$'), color: 'var(--viz-1)', kind: 'line' },
            { label: '$(\\E[X], \\varphi(\\E[X]))$', color: 'var(--ink)', kind: 'dot' },
            { label: '$(\\E[X], \\E[\\varphi(X)])$', color: 'var(--viz-5)', kind: 'dot' },
            { label: (en ? "convex hull of the points" : 'envolvente convexa de los puntos'), color: 'var(--viz-5)', kind: 'area' },
          ]}
        />
      </div>
    </Widget>
  );
}
