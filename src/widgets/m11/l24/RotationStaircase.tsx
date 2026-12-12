import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend, useThemeTokens } from '@/widgets/kit';
import { useNarrow, useWidth, num, pct, rng, Frame, panelTitle, scaleOf, linearTicks, pathOf, divergent, heatmapURL } from './lib';

/*
  Interactivo 2 de m11-l24: rotar los datos.
  Modelo explícito: x uniforme en el disco unidad, y = 1[x1 > −0.25 y x2 > −0.1] (una esquina alineada con los ejes),
  400 ejemplos de entrenamiento y 2000 de prueba, sin ruido en las etiquetas. Se rota la entrada,
  u = R(θ) x, en entrenamiento y en prueba: la distribución de u es la misma (el disco es invariante) y solo gira la
  frontera.
  Árbol: CART con Gini y crecimiento por la mejor hoja hasta L hojas, entrenado en el navegador sobre u.
  MLP: 2-16-16-1 con tanh, entropía cruzada, descenso por gradiente de lote completo con momento 0.9 (η = 0.2, 2000
  pasos), entrenado una vez sobre x. Su predicción en u es la de la red con la primera capa W₁R(θ)ᵀ: es exactamente la
  red que se obtiene entrenando sobre los datos rotados desde la inicialización rotada, que con pesos iniciales
  gaussianos isótropos es igual de probable (la proposición de la lección y la celda «Equivariancia del MLP»). Con
  Adam no sería exacto: su normalización coordenada a coordenada no conmuta con las rotaciones.
*/

const NTR = 400;
const NTE = 2000;
const A = -0.25;
const Bc = -0.1;
const truth = (x1: number, x2: number) => (x1 > A && x2 > Bc ? 1 : 0);

function disc(n: number, r: ReturnType<typeof rng>) {
  const X = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    let a = 0;
    let b = 0;
    do {
      a = 2 * r.uniform() - 1;
      b = 2 * r.uniform() - 1;
    } while (a * a + b * b > 1);
    X[2 * i] = a;
    X[2 * i + 1] = b;
  }
  return X;
}

function makeData() {
  const r = rng(24);
  const Xtr = disc(NTR, r);
  const ytr = new Uint8Array(NTR);
  for (let i = 0; i < NTR; i++) ytr[i] = truth(Xtr[2 * i], Xtr[2 * i + 1]);
  const Xte = disc(NTE, r);
  const yte = new Uint8Array(NTE);
  for (let i = 0; i < NTE; i++) yte[i] = truth(Xte[2 * i], Xte[2 * i + 1]);
  return { Xtr, ytr, Xte, yte };
}

const rot = (X: Float64Array, th: number) => {
  const c = Math.cos(th);
  const s = Math.sin(th);
  const out = new Float64Array(X.length);
  for (let i = 0; i < X.length; i += 2) {
    out[i] = c * X[i] - s * X[i + 1];
    out[i + 1] = s * X[i] + c * X[i + 1];
  }
  return out;
};

/* ---------- CART de clasificación con crecimiento por la mejor hoja ---------- */
interface Leaf {
  ids: number[];
  p: number;
  split: { f: number; thr: number; gain: number } | null;
}
interface Split {
  f: number;
  thr: number;
  l: number;
  r: number;
}
interface Tree {
  nodes: (Split | { p: number })[];
}

function bestSplit(X: Float64Array, y: Uint8Array, ids: number[]) {
  const n = ids.length;
  let pos = 0;
  for (const i of ids) pos += y[i];
  const gini = (a: number, m: number) => (m ? 2 * a * (m - a) / m : 0); // m · Gini
  const base = gini(pos, n);
  let best: { f: number; thr: number; gain: number } | null = null;
  for (let f = 0; f < 2; f++) {
    const s = ids.slice().sort((a, b) => X[2 * a + f] - X[2 * b + f]);
    let pl = 0;
    for (let k = 0; k < n - 1; k++) {
      pl += y[s[k]];
      const v0 = X[2 * s[k] + f];
      const v1 = X[2 * s[k + 1] + f];
      if (v1 <= v0) continue;
      const gain = base - gini(pl, k + 1) - gini(pos - pl, n - k - 1);
      if (gain > 1e-12 && (!best || gain > best.gain)) best = { f, thr: 0.5 * (v0 + v1), gain };
    }
  }
  return best;
}

/** Crece por la mejor hoja hasta maxLeaves; devuelve los árboles intermedios (con 1, 2, ..., maxLeaves hojas). */
function growSequence(X: Float64Array, y: Uint8Array, maxLeaves: number): Tree[] {
  const mk = (ids: number[]): Leaf => {
    let p = 0;
    for (const i of ids) p += y[i];
    return { ids, p: ids.length ? p / ids.length : 0.5, split: ids.length > 1 ? bestSplit(X, y, ids) : null };
  };
  // nodos: índice → hoja o corte
  const nodes: (Split | Leaf)[] = [mk(Array.from({ length: y.length }, (_, i) => i))];
  const leaves = new Set<number>([0]);
  const snap = (): Tree => ({ nodes: nodes.map((n) => ('ids' in n ? { p: n.p } : n)) });
  const out: Tree[] = [snap()];
  while (out.length < maxLeaves) {
    let bi = -1;
    for (const li of leaves) {
      const s = (nodes[li] as Leaf).split;
      if (s && (bi < 0 || s.gain > ((nodes[bi] as Leaf).split as { gain: number }).gain)) bi = li;
    }
    if (bi < 0) {
      out.push(out[out.length - 1]);
      continue;
    }
    const leaf = nodes[bi] as Leaf;
    const s = leaf.split as { f: number; thr: number };
    const L = leaf.ids.filter((i) => X[2 * i + s.f] < s.thr);
    const R = leaf.ids.filter((i) => X[2 * i + s.f] >= s.thr);
    const li = nodes.length;
    nodes.push(mk(L));
    nodes.push(mk(R));
    nodes[bi] = { f: s.f, thr: s.thr, l: li, r: li + 1 };
    leaves.delete(bi);
    leaves.add(li);
    leaves.add(li + 1);
    out.push(snap());
  }
  return out;
}

const treeP = (t: Tree, a: number, b: number) => {
  let i = 0;
  for (;;) {
    const n = t.nodes[i];
    if ('p' in n) return n.p;
    i = (n.f === 0 ? a : b) < n.thr ? n.l : n.r;
  }
};
const accOf = (pred: (a: number, b: number) => number, X: Float64Array, y: Uint8Array) => {
  let c = 0;
  for (let i = 0; i < y.length; i++) if ((pred(X[2 * i], X[2 * i + 1]) > 0.5 ? 1 : 0) === y[i]) c++;
  return c / y.length;
};

/* ---------- MLP 2-16-16-1 con tanh y Adam ---------- */
interface Net {
  W1: Float64Array; b1: Float64Array; W2: Float64Array; b2: Float64Array; w3: Float64Array; b3: Float64Array;
}
const H = 16;
function trainMLP(X: Float64Array, y: Uint8Array): Net {
  const r = rng(7);
  const g = (s: number) => () => s * r.normal();
  const init = (n: number, f: () => number) => Float64Array.from({ length: n }, f);
  const net: Net = { W1: init(H * 2, g(1)), b1: new Float64Array(H), W2: init(H * H, g(1 / 4)), b2: new Float64Array(H), w3: init(H, g(1 / 4)), b3: new Float64Array(1) };
  const params = [net.W1, net.b1, net.W2, net.b2, net.w3, net.b3];
  const vel = params.map((p) => new Float64Array(p.length));
  const grads = params.map((p) => new Float64Array(p.length));
  const n = y.length;
  const h1 = new Float64Array(H);
  const h2 = new Float64Array(H);
  const d2 = new Float64Array(H);
  const d1 = new Float64Array(H);
  const lr = 0.2;
  for (let t = 1; t <= 2000; t++) {
    grads.forEach((gr) => gr.fill(0));
    for (let i = 0; i < n; i++) {
      const a = X[2 * i];
      const b = X[2 * i + 1];
      for (let j = 0; j < H; j++) h1[j] = Math.tanh(net.W1[2 * j] * a + net.W1[2 * j + 1] * b + net.b1[j]);
      let z = net.b3[0];
      for (let j = 0; j < H; j++) {
        let s = net.b2[j];
        for (let k = 0; k < H; k++) s += net.W2[j * H + k] * h1[k];
        h2[j] = Math.tanh(s);
        z += net.w3[j] * h2[j];
      }
      const dz = (1 / (1 + Math.exp(-z)) - y[i]) / n;
      grads[5][0] += dz;
      for (let j = 0; j < H; j++) {
        grads[4][j] += dz * h2[j];
        d2[j] = dz * net.w3[j] * (1 - h2[j] * h2[j]);
      }
      d1.fill(0);
      for (let j = 0; j < H; j++) {
        grads[3][j] += d2[j];
        for (let k = 0; k < H; k++) {
          grads[2][j * H + k] += d2[j] * h1[k];
          d1[k] += d2[j] * net.W2[j * H + k];
        }
      }
      for (let k = 0; k < H; k++) {
        const e = d1[k] * (1 - h1[k] * h1[k]);
        grads[1][k] += e;
        grads[0][2 * k] += e * a;
        grads[0][2 * k + 1] += e * b;
      }
    }
    // descenso por gradiente con momento: lineal en los gradientes, así que conmuta con la rotación de W₁
    params.forEach((p, q) => {
      for (let i = 0; i < p.length; i++) {
        vel[q][i] = 0.9 * vel[q][i] + grads[q][i];
        p[i] -= lr * vel[q][i];
      }
    });
  }
  return net;
}
function mlpP(net: Net, a: number, b: number) {
  const h1 = new Float64Array(H);
  for (let j = 0; j < H; j++) h1[j] = Math.tanh(net.W1[2 * j] * a + net.W1[2 * j + 1] * b + net.b1[j]);
  let z = net.b3[0];
  for (let j = 0; j < H; j++) {
    let s = net.b2[j];
    for (let k = 0; k < H; k++) s += net.W2[j * H + k] * h1[k];
    z += net.w3[j] * Math.tanh(s);
  }
  return 1 / (1 + Math.exp(-z));
}

const NG = 90;
const ANGLES = Array.from({ length: 19 }, (_, i) => i * 5);
const MAXL = 64;

export default function RotationStaircase({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(640, 260);
  const [deg, setDeg] = useState(30);
  const [L, setL] = useState(6);
  const tok = useThemeTokens();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const color = useMemo(() => divergent(tok.divNeg, tok.divMid, tok.divPos), [tok]);
  const data = useMemo(makeData, []);
  const net = useMemo(() => (ready ? trainMLP(data.Xtr, data.ytr) : null), [ready, data]);
  const th = (deg * Math.PI) / 180;

  // MLP en coordenadas rotadas: p(u) = MLP(R(θ)ᵀ u)
  const mlpRot = useMemo(() => {
    if (!net) return null;
    const c = Math.cos(th);
    const s = Math.sin(th);
    return (a: number, b: number) => mlpP(net, c * a + s * b, -s * a + c * b);
  }, [net, th]);
  const seqAt = (thr: number) => growSequence(rot(data.Xtr, thr), data.ytr, MAXL);
  const seq = useMemo(() => (ready ? seqAt(th) : null), [ready, th]); // eslint-disable-line react-hooks/exhaustive-deps
  const XteR = useMemo(() => rot(data.Xte, th), [data, th]);
  const tree = seq ? seq[L - 1] : null;
  const accT = tree ? accOf((a, b) => treeP(tree, a, b), XteR, data.yte) : NaN;
  const accM = mlpRot ? accOf(mlpRot, XteR, data.yte) : NaN;
  const need = useMemo(() => {
    if (!seq) return NaN;
    for (let k = 0; k < seq.length; k++) if (accOf((a, b) => treeP(seq[k], a, b), XteR, data.yte) >= 0.95) return k + 1;
    return Infinity;
  }, [seq, XteR, data]);
  const curve = useMemo(() => {
    if (!ready || !net) return null;
    return ANGLES.map((d) => {
      const t = (d * Math.PI) / 180;
      const tr = growSequence(rot(data.Xtr, t), data.ytr, L)[L - 1];
      return accOf((a, b) => treeP(tr, a, b), rot(data.Xte, t), data.yte);
    });
  }, [ready, net, L, data]);

  const grid = (p: (a: number, b: number) => number) => {
    const v = new Float64Array(NG * NG);
    for (let j = 0; j < NG; j++)
      for (let i = 0; i < NG; i++) {
        const a = -1 + (2 * (i + 0.5)) / NG;
        const b = -1 + (2 * (j + 0.5)) / NG;
        v[j * NG + i] = a * a + b * b > 1.0 ? NaN : 0.8 * (2 * p(a, b) - 1);
      }
    return v;
  };
  const colorNaN = useMemo(() => (t: number): [number, number, number] => (Number.isNaN(t) ? color(0) : color(t)), [color]);
  const urlT = useMemo(() => (tree ? heatmapURL(grid((a, b) => treeP(tree, a, b)), NG, NG, colorNaN) : ''), [tree, colorNaN]); // eslint-disable-line react-hooks/exhaustive-deps
  const urlM = useMemo(() => (mlpRot ? heatmapURL(grid(mlpRot), NG, NG, colorNaN) : ''), [mlpRot, colorNaN]); // eslint-disable-line react-hooks/exhaustive-deps

  const W = Math.max(260, w);
  const size = narrow ? Math.min(W, 320) : Math.floor((W - 12) / 2);
  const Xr = useMemo(() => rot(data.Xtr, th), [data, th]);
  const c = Math.cos(th);
  const s = Math.sin(th);
  // frontera verdadera rotada: semirrectas x1 = A (x2 > Bc) y x2 = Bc (x1 > A), en coordenadas u = R x
  const seg = (x1a: number, x2a: number, x1b: number, x2b: number) => [
    [c * x1a - s * x2a, s * x1a + c * x2a],
    [c * x1b - s * x2b, s * x1b + c * x2b],
  ];
  const yTop = Math.sqrt(1 - A * A);
  const xRight = Math.sqrt(1 - Bc * Bc);
  const boundary = [seg(A, yTop, A, Bc), seg(A, Bc, xRight, Bc)];

  const panel = (url: string, title: string) => {
    const m = { l: 28, r: 6, t: 6, b: 24 };
    const sx = scaleOf(-1, 1, m.l, size - m.r);
    const sy = scaleOf(-1, 1, size - m.b, m.t);
    return (
      <div style={{ minWidth: 0 }}>
        <div style={panelTitle}>
          <RichText text={title} />
        </div>
        <Frame
          width={size}
          height={size}
          m={m}
          sx={sx}
          sy={sy}
          xTicks={[-1, 0, 1].map((v) => ({ v, label: String(v).replace('-', '−') }))}
          yTicks={[-1, 0, 1].map((v) => ({ v, label: String(v).replace('-', '−') }))}
          ariaLabel={title}
          under={url ? <image href={url} x={m.l} y={m.t} width={size - m.l - m.r} height={size - m.t - m.b} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }} /> : null}
        >
          {Array.from({ length: NTR }, (_, i) => (
            data.ytr[i]
              ? <rect key={i} x={sx(Xr[2 * i]) - 2.3} y={sy(Xr[2 * i + 1]) - 2.3} width={4.6} height={4.6} fill="var(--div-pos)" stroke="var(--viz-surface)" strokeWidth={0.6} />
              : <circle key={i} cx={sx(Xr[2 * i])} cy={sy(Xr[2 * i + 1])} r={2.1} fill="var(--div-neg)" stroke="var(--viz-surface)" strokeWidth={0.6} />
          ))}
          {boundary.map((b, i) => (
            <path key={i} d={pathOf(b.map(([u, v]) => [sx(u), sy(v)] as [number, number]))} stroke="var(--ink)" strokeWidth={1.6} strokeDasharray="5 3" fill="none" />
          ))}
        </Frame>
      </div>
    );
  };

  const H2 = narrow ? 170 : 180;
  const mg = { l: 44, r: 12, t: 10, b: 34 };
  const sx2 = scaleOf(0, 90, mg.l, W - mg.r);
  const sy2 = scaleOf(0.8, 1, H2 - mg.b, mg.t);
  const clampA = (v: number) => Math.max(0.8, Math.min(1, v));

  const msg = english ? (!seq ? 'Calculating…' : deg === 0 || deg === 90 ? `With the corner aligned to the axes, ${need} leaves suffice for 95% accuracy: two splits describe it. Rotate the data.` : `Rotated ${deg}°, the tree needs ${Number.isFinite(need) ? need : `more than ${MAXL}`} leaves to reach 95%: each oblique edge is approximated by a staircase of axis-parallel splits. The MLP gets ${pct(accM, 1)} at any angle.`) : !seq
    ? 'Entrenando…'
    : deg === 0 || deg === 90
      ? `Con la esquina alineada con los ejes, ${need} hojas bastan para el 95 % de exactitud: dos cortes la describen. Gira los datos.`
      : `Rotados ${deg}°, el árbol necesita ${Number.isFinite(need) ? need : `más de ${MAXL}`} hojas para llegar al 95 %: cada borde oblicuo se aproxima con una escalera de cortes paralelos a los ejes. El MLP da ${pct(accM, 1)} con cualquier ángulo.`;

  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setDeg(30);
        setL(6);
      }}
      hint={english ? "Rotate the data by changing the angle and change the tree’s number of leaves. The dashed line is the true boundary; the points are the 400 training examples." : "Gira los datos con el ángulo y cambia el número de hojas del árbol. La línea discontinua es la frontera verdadera; los puntos, los 400 ejemplos de entrenamiento."}
      controls={
        <>
          <Slider label={english ? "Rotation angle θ (degrees)" : "Ángulo de rotación θ (grados)"} value={deg} min={0} max={90} step={5} onChange={(v) => setDeg(Math.round(v))} format={(v) => `${Math.round(v)}°`} />
          <Slider label={english ? "Tree leaves L" : "Hojas del árbol L"} value={L} min={2} max={32} step={1} onChange={(v) => setL(Math.round(v))} format={(v) => String(Math.round(v))} />
        </>
      }
      readouts={
        <>
          <Readout label={english ? `Tree test accuracy (${L} leaves)` : `Exactitud de prueba del árbol (${L} hojas)`} value={pct(accT, 1)} color="var(--viz-2)" />
          <Readout label={english ? "MLP test accuracy" : "Exactitud de prueba del MLP"} value={pct(accM, 1)} color="var(--viz-1)" />
          <Readout label={english ? "Tree leaves needed for 95%" : "Hojas que necesita el árbol para el 95 %"} value={!seq ? '…' : Number.isFinite(need) ? String(need) : `> ${MAXL}`} emphasis />
          <Callout tone="info">
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: 10, justifyItems: 'center' }}>
          {panel(urlT, english ? `Tree with ${L} leaves, data rotated ${deg}°` : `Árbol con ${L} hojas, datos rotados ${deg}°`)}
          {panel(urlM, english ? `MLP, data rotated ${deg}°` : `MLP, datos rotados ${deg}°`)}
        </div>
        <div style={{ ...panelTitle, marginTop: 8 }}>
          <RichText text={english ? `Test accuracy versus angle (${L}-leaf tree retrained at each angle)` : `Exactitud de prueba frente al ángulo (árbol de ${L} hojas reentrenado en cada ángulo)`} />
        </div>
        <Frame width={W} height={H2} m={mg} sx={sx2} sy={sy2} xTicks={[0, 15, 30, 45, 60, 75, 90].map((v) => ({ v, label: `${v}°` }))} yTicks={linearTicks(0.8, 1, 4).map((t) => ({ v: t.v, label: `${Math.round(t.v * 100)} %` }))} xLabel={english ? "angle θ" : "ángulo θ"} ariaLabel={english ? "Tree and MLP test accuracy versus rotation angle" : "Exactitud de prueba del árbol y del MLP en función del ángulo de rotación"}>
          {curve && <path d={pathOf(ANGLES.map((d, i) => [sx2(d), sy2(clampA(curve[i]))]))} fill="none" stroke="var(--viz-2)" strokeWidth={2} />}
          {curve && ANGLES.map((d, i) => <circle key={d} cx={sx2(d)} cy={sy2(clampA(curve[i]))} r={2.2} fill="var(--viz-2)" />)}
          {Number.isFinite(accM) && <line x1={mg.l} x2={W - mg.r} y1={sy2(clampA(accM))} y2={sy2(clampA(accM))} stroke="var(--viz-1)" strokeWidth={2} strokeDasharray="4 3" />}
          <line x1={sx2(deg)} x2={sx2(deg)} y1={mg.t} y2={H2 - mg.b} stroke="var(--ink-3)" strokeDasharray="2 3" />
        </Frame>
      </div>
      <Legend
        items={[
          { label: english ? 'tree (CART, Gini)' : 'árbol (CART, Gini)', color: 'var(--viz-2)', kind: 'line' },
          { label: english ? 'MLP 2-16-16-1 (dashed)' : 'MLP 2-16-16-1 (guiones)', color: 'var(--viz-1)', kind: 'dash' },
          { label: english ? 'class 1: squares' : 'clase 1: cuadrados', color: 'var(--div-pos)', kind: 'area' },
          { label: english ? 'class 0: circles' : 'clase 0: círculos', color: 'var(--div-neg)', kind: 'dot' },
          { label: english ? 'true boundary' : 'frontera verdadera', color: 'var(--ink)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
