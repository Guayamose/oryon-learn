import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, LineChart, Player, useStepper } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, Frame, SvgText, scaleOf, panelTitle } from './lib';

/*
  Interactivo 2 de m11-l19: crecimiento por hojas frente a por niveles.
  Pregunta: con el mismo número de hojas, ¿qué árbol reduce más la pérdida y a qué precio?
  Modelo explícito (descrito en el pie): x ~ U([0, 1]²), y = f(x) + ε con ε ~ N(0, 0.35²) y
  f(x) = 1.6 exp(−‖x − (0.72, 0.68)‖² / (2 · 0.09²)) + 0.6 · 1[x₁ < 0.3]: un pico estrecho que exige muchos cortes y un
  escalón que se resuelve con uno. Se ajusta un único árbol de regresión por mínimos cuadrados (lo que hace la
  primera ronda de boosting desde la media) con búsqueda exacta y min_data_in_leaf. El árbol por niveles parte los nodos
  en orden de anchura (todos los de un nivel antes de bajar); el árbol por hojas parte siempre la hoja de mayor
  reducción del error. Validación: 2000 puntos nuevos del mismo modelo.
*/

const NVAL = 2000;
const KMAX = 48;
const SIG = 0.35;
const C_LEV = 'var(--viz-2)';
const C_LEAF = 'var(--viz-1)';
const NS = [100, 200, 400, 800];
const K0 = 12;

const f = (a: number, b: number) => 1.6 * Math.exp(-((a - 0.72) ** 2 + (b - 0.68) ** 2) / (2 * 0.09 ** 2)) + (a < 0.3 ? 0.6 : 0);

function sample(n: number, seed: number) {
  const r = rng(seed);
  const X: [number, number][] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = r.uniform();
    const b = r.uniform();
    X.push([a, b]);
    y.push(f(a, b) + SIG * r.normal());
  }
  return { X, y };
}

interface Node {
  rows: number[];
  box: [number, number, number, number]; // x0, x1, y0, y1
  depth: number;
  mean: number;
  split: { k: number; t: number; gain: number } | null;
}

function bestSplit(rows: number[], X: [number, number][], y: number[], minLeaf: number) {
  let best: { k: number; t: number; gain: number } | null = null;
  const n = rows.length;
  if (n < 2 * minLeaf) return null;
  let S = 0;
  for (const i of rows) S += y[i];
  for (let k = 0; k < 2; k++) {
    const o = [...rows].sort((i, j) => X[i][k] - X[j][k]);
    let sl = 0;
    for (let m = 0; m < n - 1; m++) {
      sl += y[o[m]];
      const nl = m + 1;
      if (nl < minLeaf || n - nl < minLeaf) continue;
      const a = X[o[m]][k];
      const b = X[o[m + 1]][k];
      if (b <= a) continue;
      const gain = (sl * sl) / nl + ((S - sl) * (S - sl)) / (n - nl) - (S * S) / n;
      if (!best || gain > best.gain + 1e-12) best = { k, t: (a + b) / 2, gain };
    }
  }
  return best && best.gain > 1e-12 ? best : null;
}

function grow(X: [number, number][], y: number[], minLeaf: number, policy: 'level' | 'leaf') {
  const mk = (rows: number[], box: Node['box'], depth: number): Node => ({
    rows,
    box,
    depth,
    mean: rows.reduce((s, i) => s + y[i], 0) / Math.max(1, rows.length),
    split: bestSplit(rows, X, y, minLeaf),
  });
  const root = mk(
    X.map((_, i) => i),
    [0, 1, 0, 1],
    0,
  );
  let leaves: Node[] = [root];
  const history: Node[][] = [leaves];
  const queue: Node[] = [root];
  while (leaves.length < KMAX) {
    let nd: Node | undefined;
    if (policy === 'level') {
      while (queue.length && !queue[0].split) queue.shift();
      nd = queue.shift();
    } else {
      let b: Node | undefined;
      for (const l of leaves) if (l.split && (!b || l.split.gain > b.split!.gain)) b = l;
      nd = b;
    }
    if (!nd || !nd.split) break;
    const { k, t } = nd.split;
    const L = nd.rows.filter((i) => X[i][k] <= t);
    const R = nd.rows.filter((i) => X[i][k] > t);
    const bl: Node['box'] = [...nd.box];
    const br: Node['box'] = [...nd.box];
    if (k === 0) {
      bl[1] = t;
      br[0] = t;
    } else {
      bl[3] = t;
      br[2] = t;
    }
    const a = mk(L, bl, nd.depth + 1);
    const c = mk(R, br, nd.depth + 1);
    leaves = leaves.flatMap((l) => (l === nd ? [a, c] : [l]));
    history.push(leaves);
    if (policy === 'level') queue.push(a, c);
  }
  return history;
}

function mse(leaves: Node[], X: [number, number][], y: number[]) {
  let s = 0;
  for (let i = 0; i < X.length; i++) {
    const [a, b] = X[i];
    const l = leaves.find((q) => a >= q.box[0] && a <= q.box[1] && b >= q.box[2] && b <= q.box[3]);
    s += (y[i] - (l ? l.mean : 0)) ** 2;
  }
  return s / X.length;
}

export default function LeafwiseLevelwise({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [ref, wpx] = useWidth<HTMLDivElement>(640, 260);
  const [nIdx, setNIdx] = useState(1);
  const [minLeaf, setMinLeaf] = useState(5);
  const stepper = useStepper(KMAX, { interval: 380 });
  // estado inicial con K0 hojas: ya se ven las dos maneras de gastar el presupuesto
  useEffect(() => stepper.setStep(K0 - 1), []); // eslint-disable-line react-hooks/exhaustive-deps
  const K = stepper.step + 1;
  const n = NS[nIdx];

  const D = useMemo(() => sample(n, 31), [n]);
  const V = useMemo(() => sample(NVAL, 977), []);
  const res = useMemo(() => {
    const hl = grow(D.X, D.y, minLeaf, 'level');
    const hf = grow(D.X, D.y, minLeaf, 'leaf');
    const curve = (h: Node[][], data: { X: [number, number][]; y: number[] }) => h.map((ls, j) => [j + 1, mse(ls, data.X, data.y)] as [number, number]);
    return { hl, hf, lt: curve(hl, D), lv: curve(hl, V), ft: curve(hf, D), fv: curve(hf, V) };
  }, [D, V, minLeaf]);

  const at = <T,>(h: T[]) => h[Math.min(K, h.length) - 1];
  const lev = at(res.hl);
  const leaf = at(res.hf);
  const depth = (ls: Node[]) => Math.max(...ls.map((l) => l.depth));
  const bestV = (c: [number, number][]) => c.reduce((b, p) => (p[1] < b[1] ? p : b), c[0]);
  const bl = bestV(res.lv);
  const bf = bestV(res.fv);

  const W = Math.max(260, wpx);
  const side = narrow ? Math.min(W, 340) : Math.min(320, Math.floor((W - 16) / 2));
  const m = { l: 8, r: 8, t: 8, b: 8 };
  const sx = scaleOf(0, 1, m.l, side - m.r);
  const sy = scaleOf(0, 1, side - m.b, m.t);
  const allMeans = [...lev, ...leaf].map((l) => l.mean);
  const lo = Math.min(...allMeans, 0);
  const hi = Math.max(...allMeans, 1.6);
  const op = (v: number) => Math.round((0.06 + (0.8 * (v - lo)) / (hi - lo)) * 100) / 100;

  const panel = (ls: Node[], color: string, title: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...panelTitle, color }}>{title}</div>
      <Frame width={side} height={side} m={m} sx={sx} sy={sy} xTicks={[]} yTicks={[]} grid={false} clip={false} ariaLabel={title}>
        {ls.map((l, j) => (
          <rect
            key={j}
            x={sx(l.box[0])}
            y={sy(l.box[3])}
            width={Math.max(0, Math.round((sx(l.box[1]) - sx(l.box[0])) * 100) / 100)}
            height={Math.max(0, Math.round((sy(l.box[2]) - sy(l.box[3])) * 100) / 100)}
            fill={color}
            fillOpacity={op(l.mean)}
            stroke="var(--viz-surface)"
            strokeWidth={1.2}
          />
        ))}
        <circle cx={sx(0.72)} cy={sy(0.68)} r={Math.round((sx(0.09 * 2) - sx(0)) * 100) / 100} fill="none" stroke="var(--ink-2)" strokeDasharray="3 3" strokeWidth={1.2} />
        <line x1={sx(0.3)} x2={sx(0.3)} y1={sy(0)} y2={sy(1)} stroke="var(--ink-2)" strokeDasharray="3 3" strokeWidth={1.2} />
        <SvgText x={side - m.r - 4} y={side - m.b - 6} anchor="end" size={10.5}>
          {`profundidad ${depth(ls)}`}
        </SvgText>
      </Frame>
    </div>
  );

  const ymax = Math.max(0.45, Math.min(0.75, res.lv[0][1] * 1.02));
  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setNIdx(1);
        setMinLeaf(5);
        stepper.setPlaying(false);
        stepper.setStep(K0 - 1);
      }}
      hint={en ? "Play leaf-wise growth. Then lower min_data_in_leaf to 1 and change the number of samples." : "Reproduce el crecimiento hoja a hoja. Después baja min_data_in_leaf a 1 y cambia el número de muestras."}
      controls={
        <>
          <Player stepper={stepper} label={(s) => `${s + 1} ${en ? 'leaves' : (en ? "leaves" : 'hojas')}`} />
          <Slider label={en ? "Training samples $n$" : "Muestras de entrenamiento $n$"} value={nIdx} min={0} max={NS.length - 1} step={1} onChange={(v) => setNIdx(Math.round(v))} format={(v) => String(NS[Math.round(v)])} />
          <Slider label="min_data_in_leaf" value={minLeaf} min={1} max={40} step={1} onChange={(v) => setMinLeaf(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Leaves" : "Hojas"} value={String(K)} emphasis />
          <Readout label={en ? "Depth: level-wise / leaf-wise" : "Profundidad: por niveles / por hojas"} value={`${depth(lev)} / ${depth(leaf)}`} />
          <Readout label={en ? "Training MSE: level-wise / leaf-wise" : "MSE de entrenamiento: niveles / hojas"} value={`${num(res.lt[Math.min(K, res.lt.length) - 1][1], 3)} / ${num(res.ft[Math.min(K, res.ft.length) - 1][1], 3)}`} />
          <Readout label={en ? "Validation MSE: level-wise / leaf-wise" : "MSE de validación: niveles / hojas"} value={`${num(res.lv[Math.min(K, res.lv.length) - 1][1], 3)} / ${num(res.fv[Math.min(K, res.fv.length) - 1][1], 3)}`} emphasis />
          <Readout label={en ? "Best validation: level-wise / leaf-wise" : "Mejor validación: niveles / hojas"} value={`${num(bl[1], 3)} (${bl[0]} h.) / ${num(bf[1], 3)} (${bf[0]} h.)`} />
          <Callout tone="info">
            <RichText
              text={en ? `With ${K} leaf${K > 1 ? 's' : ''}, a complete level-wise tree has depth at most $\\lceil\\log_2 ${K}\\rceil = ${Math.ceil(Math.log2(Math.max(K, 1)))}$; the leaf-wise tree reached ${depth(leaf)}. Noise sets the validation-error floor at $\\sigma^2 = ${num(SIG * SIG, 4)}$.` : `Con ${K} hoja${K > 1 ? 's' : ''}, el árbol por niveles tendría como mucho profundidad $\\lceil\\log_2 ${K}\\rceil = ${Math.ceil(Math.log2(Math.max(K, 1)))}$ si fuera completo; el de hojas ha llegado a ${depth(leaf)}. El ruido fija el suelo del error de validación en $\\sigma^2 = ${num(SIG * SIG, 4)}$.`}
            />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, justifyItems: 'center' }}>
          {panel(lev, C_LEV, en ? 'Level-wise (depth-wise)' : 'Por niveles (depth-wise)')}
          {panel(leaf, C_LEAF, en ? 'Leaf-wise' : 'Por hojas (leaf-wise)')}
        </div>
        <Legend items={[{ label: en ? 'peak and step of $f$; each rectangle is a leaf, darker for larger values' : 'pico y escalón de $f$; cada rectángulo es una hoja, de color más intenso cuanto mayor es su valor', color: 'var(--ink-2)', kind: 'dash' }]} />
        <div style={{ ...panelTitle, marginTop: 8 }}>{en ? 'Mean squared error versus number of leaves' : 'Error cuadrático medio frente al número de hojas'}</div>
        <LineChart
          height={narrow ? 220 : 250}
          marker={K}
          series={[
            { name: (en ? "validation, level-wise" : 'validación, por niveles'), points: res.lv, color: C_LEV },
            { name: (en ? "validation, leaf-wise" : 'validación, por hojas'), points: res.fv, color: C_LEAF },
            { name: (en ? "training, level-wise" : 'entrenamiento, por niveles'), points: res.lt, color: C_LEV, dashed: true },
            { name: (en ? "training, leaf-wise" : 'entrenamiento, por hojas'), points: res.ft, color: C_LEAF, dashed: true },
            { name: (en ? "noise σ²" : 'ruido σ²'), points: [[1, SIG * SIG], [KMAX, SIG * SIG]], color: 'var(--ink-3)', dashed: true },
          ]}
          x={{ label: (en ? "leaves" : 'hojas'), domain: [1, KMAX] }}
          y={{ label: 'MSE', domain: [0, ymax] }}
        />
      </div>
    </Widget>
  );
}
