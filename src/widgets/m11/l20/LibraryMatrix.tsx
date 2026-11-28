import { useMemo, useState, type CSSProperties } from 'react';
import { Widget, Slider, Readout, Callout, RichText, Legend } from '@/widgets/kit';
import { useNarrow, useWidth, num, rng, r2, Frame, SvgText, panelTitle, scaleOf, logScaleOf, linearTicks, logTicks, pathOf, sigmoid } from './lib';
import BENCH from './bench.json';

/*
  Interactivo 1 de m11-l20: explorador de diferencias entre librerías.
  Una matriz de decisiones de diseño (filas) por librería (columnas). Al pulsar una celda, debajo aparece una mini
  simulación de esa decisión con un modelo explícito que se calcula en el navegador:
   - crecimiento: un árbol de regresión con L hojas sobre 400 puntos de [0, 1]², y = x1 + 3·[bulto circular] + N(0, 0.3²),
     crecido por niveles, por hojas o simétrico (mismo criterio de mínimos cuadrados, 32 contenedores por variable);
   - cortes: la ganancia de mínimos cuadrados de todos los umbrales de una variable lognormal frente a la de los
     umbrales de un histograma de B contenedores por cuantiles;
   - categóricas: una variable de C categorías con efecto real pequeño, codificada con estadísticos de la etiqueta
     voraces u ordenados, o partida en dos grupos ordenando las categorías por gradiente;
   - faltantes: el mejor corte de una variable con faltantes ligados a valores altos, con dirección aprendida o con los
     faltantes tratados como menores que todo (nan_mode = Min de CatBoost);
   - regularización: el factor H/(H + λ) que encoge el peso de una hoja de n ejemplos con pérdida logística y las
     zonas que vetan los tamaños mínimos de hoja por defecto;
   - GPU: los tiempos medidos en la ejecución corta del laboratorio local de la lección (bench.json).
  Los valores por defecto de la tabla se comprobaron con XGBoost 3.4.1, LightGBM 4.7.0, CatBoost 1.2.10 y
  scikit-learn 1.9.1 (get_params, save_config y get_all_params).
*/

type Lib = 'xgb' | 'lgb' | 'cat' | 'hgb';
type Row = 'grow' | 'split' | 'cat' | 'miss' | 'reg' | 'gpu';
const LIBS: { k: Lib; name: string }[] = [
  { k: 'xgb', name: 'XGBoost' },
  { k: 'lgb', name: 'LightGBM' },
  { k: 'cat', name: 'CatBoost' },
  { k: 'hgb', name: 'HistGB' },
];
const ROWS: { k: Row; name: string }[] = [
  { k: 'grow', name: 'Crecimiento' },
  { k: 'split', name: 'Cortes' },
  { k: 'cat', name: 'Categóricas' },
  { k: 'miss', name: 'Faltantes' },
  { k: 'reg', name: 'Regularización por defecto' },
  { k: 'gpu', name: 'GPU' },
];
const CELL: Record<Row, Record<Lib, string>> = {
  grow: { xgb: 'por niveles (max_depth 6); lossguide opcional', lgb: 'por hojas (num_leaves 31, sin límite de profundidad)', cat: 'simétrico: un corte por nivel (depth 6)', hgb: 'por hojas (max_leaf_nodes 31)' },
  split: { xgb: 'hist con 256 contenedores; exact y approx opcionales', lgb: 'histograma de 255 contenedores; GOSS opcional', cat: '254 fronteras en CPU, 128 en GPU', hgb: 'histograma de 255 contenedores' },
  cat: { xgb: 'enable_categorical: partición por gradiente (one-hot con menos de 4 niveles)', lgb: 'partición por gradiente con suavizado y mínimo por grupo', cat: 'estadísticos ordenados de la etiqueta y combinaciones', hgb: 'partición por gradiente; como mucho 255 categorías' },
  miss: { xgb: 'dirección por defecto aprendida en cada nodo', lgb: 'dirección aprendida (use_missing)', cat: 'nan_mode Min: faltante menor que todo', hgb: 'dirección aprendida; sin faltantes al entrenar, al hijo más poblado' },
  reg: { xgb: 'η 0.3, 100 árboles, λ 1, min_child_weight 1', lgb: 'η 0.1, 100 árboles, λ 0, min_data_in_leaf 20', cat: 'η automática, 1000 árboles, l2_leaf_reg 3', hgb: 'η 0.1, 100 iteraciones, λ 0, min_samples_leaf 20; parada automática con más de 10 000 filas' },
  gpu: { xgb: 'device="cuda"', lgb: 'device_type gpu o cuda, con un binario compilado para ello', cat: 'task_type="GPU"', hgb: 'no tiene' },
};

/* ------------------------------------------------------------------ */
const ROW_EN: Record<Row, string> = { grow: 'Growth', split: 'Splits', cat: 'Categorical features', miss: 'Missing values', reg: 'Default regularization', gpu: 'GPU' };
const CELL_EN: Record<Row, Record<Lib, string>> = {
  grow: { xgb: 'level-wise (max_depth 6); optional lossguide', lgb: 'leaf-wise (num_leaves 31, no depth limit)', cat: 'symmetric: one split per level (depth 6)', hgb: 'leaf-wise (max_leaf_nodes 31)' },
  split: { xgb: 'hist with 256 bins; optional exact and approx', lgb: '255-bin histogram; optional GOSS', cat: '254 borders on CPU, 128 on GPU', hgb: '255-bin histogram' },
  cat: { xgb: 'enable_categorical: gradient partitioning (one-hot below 4 levels)', lgb: 'gradient partitioning with smoothing and minimum per group', cat: 'ordered target statistics and combinations', hgb: 'gradient partitioning; at most 255 categories' },
  miss: { xgb: 'default direction learned at each node', lgb: 'learned direction (use_missing)', cat: 'nan_mode Min: missing less than everything', hgb: 'learned direction; with no missing values in training, to the larger child' },
  reg: { xgb: 'η 0.3, 100 trees, λ 1, min_child_weight 1', lgb: 'η 0.1, 100 trees, λ 0, min_data_in_leaf 20', cat: 'automatic η, 1000 trees, l2_leaf_reg 3', hgb: 'η 0.1, 100 iterations, λ 0, min_samples_leaf 20; automatic stopping above 10,000 rows' },
  gpu: { xgb: 'device="cuda"', lgb: 'device_type gpu or cuda, with a binary built for it', cat: 'task_type="GPU"', hgb: 'not supported' },
};
/* Mini simulación 1: crecimiento por niveles, por hojas o simétrico    */
/* ------------------------------------------------------------------ */

type Policy = 'depth' | 'leaf' | 'sym';
interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  v: number;
}

const growData = (() => {
  const r = rng(3);
  const n = 400;
  const X = [new Float64Array(n), new Float64Array(n)];
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    X[0][i] = r.uniform();
    X[1][i] = r.uniform();
    const bump = (X[0][i] - 0.72) ** 2 + (X[1][i] - 0.7) ** 2 < 0.035 ? 3 : 0;
    y[i] = X[0][i] + bump + r.normal(0, 0.3);
  }
  return { X, y, n };
})();

interface Cand {
  gain: number;
  f: number;
  t: number;
}
function bestSplitLS(ids: number[], f: number): Cand {
  const { X, y } = growData;
  // 32 contenedores uniformes en [0, 1]: umbrales j/32
  const S = new Float64Array(32);
  const N = new Float64Array(32);
  let tot = 0;
  for (const i of ids) {
    const b = Math.min(31, Math.floor(X[f][i] * 32));
    S[b] += y[i];
    N[b] += 1;
    tot += y[i];
  }
  let sL = 0;
  let nL = 0;
  let best: Cand = { gain: 0, f, t: -1 };
  const n = ids.length;
  for (let j = 0; j < 31; j++) {
    sL += S[j];
    nL += N[j];
    const nR = n - nL;
    if (nL < 1 || nR < 1) continue;
    const g = (sL * sL) / nL + ((tot - sL) * (tot - sL)) / nR - (tot * tot) / n;
    if (g > best.gain + 1e-12) best = { gain: g, f, t: (j + 1) / 32 };
  }
  return best;
}
const meanOf = (ids: number[]) => ids.reduce((s, i) => s + growData.y[i], 0) / Math.max(1, ids.length);

function growTree(policy: Policy, L: number): { boxes: Box[]; sse: number; cuts: number } {
  const { X, n } = growData;
  type Leaf = { ids: number[]; box: [number, number, number, number] };
  let leaves: Leaf[] = [{ ids: Array.from({ length: n }, (_, i) => i), box: [0, 1, 0, 1] }];
  const split = (lf: Leaf, c: Cand): Leaf[] => {
    const L: number[] = [];
    const R: number[] = [];
    for (const i of lf.ids) (X[c.f][i] < c.t ? L : R).push(i);
    const [a, b, cc, d] = lf.box;
    return c.f === 0
      ? [
          { ids: L, box: [a, c.t, cc, d] },
          { ids: R, box: [c.t, b, cc, d] },
        ]
      : [
          { ids: L, box: [a, b, cc, c.t] },
          { ids: R, box: [a, b, c.t, d] },
        ];
  };
  const best2 = (lf: Leaf) => {
    const a = bestSplitLS(lf.ids, 0);
    const b = bestSplitLS(lf.ids, 1);
    return a.gain >= b.gain ? a : b;
  };
  const depth = Math.round(Math.log2(L));
  if (policy === 'leaf') {
    while (leaves.length < L) {
      let bi = -1;
      let bc: Cand | null = null;
      leaves.forEach((lf, i) => {
        const c = best2(lf);
        if (c.t > 0 && (!bc || c.gain > bc.gain)) {
          bc = c;
          bi = i;
        }
      });
      if (!bc) break;
      leaves = [...leaves.slice(0, bi), ...split(leaves[bi], bc), ...leaves.slice(bi + 1)];
    }
  } else if (policy === 'depth') {
    for (let d = 0; d < depth; d++) leaves = leaves.flatMap((lf) => {
      const c = best2(lf);
      return c.t > 0 ? split(lf, c) : [lf];
    });
  } else {
    for (let d = 0; d < depth; d++) {
      // un mismo (variable, umbral) para todo el nivel: el que más reduce la suma de cuadrados del nivel
      let bc: Cand = { gain: -1, f: 0, t: 0.5 };
      for (let f = 0; f < 2; f++)
        for (let j = 1; j < 32; j++) {
          const t = j / 32;
          let g = 0;
          for (const lf of leaves) {
            let sL = 0;
            let nL = 0;
            let tot = 0;
            for (const i of lf.ids) {
              tot += growData.y[i];
              if (X[f][i] < t) {
                sL += growData.y[i];
                nL++;
              }
            }
            const nn = lf.ids.length;
            if (nL > 0 && nn - nL > 0) g += (sL * sL) / nL + ((tot - sL) * (tot - sL)) / (nn - nL) - (tot * tot) / nn;
          }
          if (g > bc.gain) bc = { gain: g, f, t };
        }
      leaves = leaves.flatMap((lf) => split(lf, bc).filter((c) => c.ids.length > 0));
    }
  }
  let sse = 0;
  const boxes = leaves.map((lf) => {
    const m = meanOf(lf.ids);
    for (const i of lf.ids) sse += (growData.y[i] - m) ** 2;
    return { x0: lf.box[0], x1: lf.box[1], y0: lf.box[2], y1: lf.box[3], v: m };
  });
  return { boxes, sse, cuts: leaves.length };
}

const SST = (() => {
  const m = meanOf(Array.from({ length: growData.n }, (_, i) => i));
  return growData.y.reduce((s, v) => s + (v - m) ** 2, 0);
})();

function GrowSim({ lib, W, narrow, english }: { lib: Lib; W: number; narrow: boolean; english: boolean }) {
  const [L, setL] = useState(8);
  const pol: Policy = lib === 'xgb' ? 'depth' : lib === 'cat' ? 'sym' : 'leaf';
  const all = useMemo(() => ({ depth: growTree('depth', L), leaf: growTree('leaf', L), sym: growTree('sym', L) }), [L]);
  const t = all[pol];
  const S = Math.min(narrow ? W - 8 : 300, 320);
  const sc = (v: number) => r2(4 + v * (S - 8));
  const vmax = 3.6;
  const names: Record<Policy, string> = english ? { depth: 'level-wise', leaf: 'leaf-wise', sym: 'symmetric' } : { depth: 'por niveles', leaf: 'por hojas', sym: 'simétrico' };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : `${S}px minmax(0, 1fr)`, gap: '0.75rem', alignItems: 'start' }}>
      <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={english ? "Square partitioned by tree leaves" : "Partición del cuadrado por las hojas del árbol"}>
        {t.boxes.map((b, i) => (
          <rect key={i} x={sc(b.x0)} y={sc(1 - b.y1)} width={r2(sc(b.x1) - sc(b.x0))} height={r2(sc(1 - b.y0) - sc(1 - b.y1))} fill="var(--viz-1)" fillOpacity={r2(0.06 + 0.8 * Math.min(1, Math.max(0, b.v / vmax)))} stroke="var(--viz-surface)" strokeWidth={1.5} />
        ))}
        {Array.from({ length: growData.n }, (_, i) =>
          i % 2 ? null : <circle key={`p${i}`} cx={sc(growData.X[0][i])} cy={sc(1 - growData.X[1][i])} r={1.4} fill="var(--ink-2)" opacity={0.45} />,
        )}
        <circle cx={sc(0.72)} cy={sc(1 - 0.7)} r={r2(Math.sqrt(0.035) * (S - 8))} fill="none" stroke="var(--viz-2)" strokeWidth={1.6} strokeDasharray="4 3" />
      </svg>
      <div style={{ minWidth: 0 }}>
        <Slider label={english ? "Leaves $L$" : "Hojas $L$"} value={Math.log2(L)} min={2} max={5} step={1} onChange={(v) => setL(2 ** v)} format={(v) => String(2 ** v)} />
        {(['depth', 'leaf', 'sym'] as Policy[]).map((p) => (
          <Readout key={p} label={english ? `${names[p]}: training $R^2$ with ${all[p].cuts} leaves` : `${names[p]}: $R^2$ de entrenamiento con ${all[p].cuts} hojas`} value={num(1 - all[p].sse / SST, 3)} emphasis={p === pol} color={p === pol ? 'var(--viz-1)' : undefined} />
        ))}
        <p style={note}>
          <RichText text={english ? `All three policies use the same criterion (least squares) and the same number of leaves. Leaf-wise growth spends splits where they reduce error most, here at the bump (orange circle); the symmetric tree uses one split per level for all leaves, so it adapts least but is very cheap to evaluate and regularizes.` : `Las tres políticas usan el mismo criterio (mínimos cuadrados) y el mismo número de hojas. Por hojas gasta los cortes donde más reducen el error, aquí en el bulto (círculo naranja); el simétrico usa un único corte por nivel para todas las hojas, así que es el que menos se adapta, pero es muy barato de evaluar y regulariza.`} />
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mini simulación 2: candidatos exactos frente a histograma            */
/* ------------------------------------------------------------------ */

const splitData = (() => {
  const r = rng(8);
  const n = 1500;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = Math.exp(r.normal(0, 0.8));
    y[i] = (x[i] > 3.1 ? 2 : 0) + 0.25 * Math.log(x[i]) + r.normal(0, 0.5);
  }
  const o = Array.from(x.keys()).sort((a, b) => x[a] - x[b]);
  return { xs: o.map((i) => x[i]), ys: o.map((i) => y[i]), n };
})();

function SplitSim({ lib, W, narrow, english }: { lib: Lib; W: number; narrow: boolean; english: boolean }) {
  const def = lib === 'xgb' ? 256 : lib === 'cat' ? 254 : 255;
  const [B, setB] = useState(16);
  const { xs, ys, n } = splitData;
  const exact = useMemo(() => {
    let tot = 0;
    ys.forEach((v) => (tot += v));
    const out: [number, number][] = [];
    let s = 0;
    for (let i = 0; i < n - 1; i++) {
      s += ys[i];
      if (xs[i + 1] > xs[i]) {
        const nl = i + 1;
        out.push([(xs[i] + xs[i + 1]) / 2, (s * s) / nl + ((tot - s) * (tot - s)) / (n - nl) - (tot * tot) / n]);
      }
    }
    return out;
  }, [xs, ys, n]);
  const gmax = Math.max(...exact.map((p) => p[1]));
  const hist = useMemo(() => {
    // umbrales en los cuantiles j/B; la ganancia de un umbral es la del corte exacto que separa igual los datos
    const out: [number, number][] = [];
    for (let j = 1; j < B; j++) {
      const t = xs[Math.floor((j / B) * n)];
      let best: [number, number] | null = null;
      for (const p of exact) if (p[0] < t && (!best || p[0] > best[0])) best = p;
      if (best && (!out.length || out[out.length - 1][0] !== best[0])) out.push([t, best[1]]);
    }
    return out;
  }, [B, exact, xs, n]);
  const hmax = Math.max(0, ...hist.map((p) => p[1]));
  const H = narrow ? 200 : 220;
  const mg = { l: 40, r: 10, t: 10, b: 34 };
  const sx = logScaleOf(0.15, 12, mg.l, W - mg.r);
  const sy = scaleOf(0, gmax * 1.08, H - mg.b, mg.t);
  return (
    <div>
      <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={[0.2, 0.5, 1, 2, 5, 10].map((v) => ({ v, label: String(v) }))} yTicks={linearTicks(0, gmax, 3)} xLabel={english ? "threshold (log scale)" : "umbral (escala log)"} ariaLabel={english ? "Gain at each exact threshold and histogram threshold" : "Ganancia de cada umbral exacto y de los umbrales del histograma"}>
        <path d={pathOf(exact.filter((p) => p[0] > 0.15 && p[0] < 12).map((p) => [sx(p[0]), sy(p[1])]))} fill="none" stroke="var(--ink-3)" strokeWidth={1.2} />
        {hist.map((p, i) => (
          <line key={i} x1={sx(p[0])} x2={sx(p[0])} y1={sy(0)} y2={sy(p[1])} stroke="var(--viz-1)" strokeWidth={1.6} opacity={0.75} />
        ))}
        <line x1={sx(3.1)} x2={sx(3.1)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-2)" strokeWidth={1.4} strokeDasharray="4 3" />
        <SvgText x={sx(3.1) + 4} y={mg.t + 12} size={10} color="var(--viz-2)">
          {english ? 'true jump at 3.1' : 'salto real en 3.1'}
        </SvgText>
      </Frame>
      <Slider label={english ? "Histogram bins $B$" : "Contenedores $B$ del histograma"} value={Math.log2(B)} min={2} max={8} step={1} onChange={(v) => setB(2 ** v)} format={(v) => String(2 ** v)} />
      <Readout label={english ? "Gain recovered by the best histogram threshold" : "Ganancia recuperada por el mejor umbral del histograma"} value={`${num((100 * hmax) / gmax, 1)} %`} emphasis color="var(--viz-1)" />
      <p style={note}>
        <RichText text={english ? `Grey: least-squares gain of the ${exact.length} exact thresholds. Blue: thresholds of a quantile histogram with $B$ bins. The jump is in the tail, where few data points fall, so many bins are needed to place one nearby. ${LIBS.find((l) => l.k === lib)?.name} uses ${def} by default${lib === 'cat' ? ' (128 on GPU)' : ''}: the loss of gain is negligible except for very long-tailed variables.` : `Gris: ganancia de mínimos cuadrados de los ${exact.length} umbrales exactos. Azul: los umbrales de un histograma por cuantiles con $B$ contenedores. El salto está en la cola, donde caen pocos datos, así que hacen falta bastantes contenedores para poner uno cerca. ${LIBS.find((l) => l.k === lib)?.name} usa ${def} por defecto${lib === 'cat' ? ' (128 en GPU)' : ''}: con eso la pérdida de ganancia es despreciable salvo en variables con colas muy largas.`} />
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mini simulación 3: categóricas de alta cardinalidad                  */
/* ------------------------------------------------------------------ */

function catSim(C: number) {
  const r = rng(21);
  const n = 2000;
  const eff = Array.from({ length: C }, () => r.normal(0, 0.4));
  const gen = () => {
    const c = new Int32Array(n);
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      c[i] = Math.floor(r.uniform() * C);
      y[i] = r.uniform() < sigmoid(-0.8 + eff[c[i]]) ? 1 : 0;
    }
    return { c, y };
  };
  const tr = gen();
  const te = gen();
  let prior = 0;
  tr.y.forEach((v) => (prior += v / n));
  const ll = (p: number, yv: number) => -(yv * Math.log(p) + (1 - yv) * Math.log(1 - p));
  const S = new Float64Array(C);
  const N = new Float64Array(C);
  for (let i = 0; i < n; i++) {
    S[tr.c[i]] += tr.y[i];
    N[tr.c[i]] += 1;
  }
  const a = 1;
  const enc = (s: number, m: number) => Math.min(0.999, Math.max(0.001, (s + a * prior) / (m + a)));
  // estadístico voraz: incluye la etiqueta del propio ejemplo
  let gTr = 0;
  for (let i = 0; i < n; i++) gTr += ll(enc(S[tr.c[i]], N[tr.c[i]]), tr.y[i]) / n;
  let gTe = 0;
  for (let i = 0; i < n; i++) gTe += ll(enc(S[te.c[i]], N[te.c[i]]), te.y[i]) / n;
  // estadístico ordenado: cada ejemplo solo ve a los anteriores en una permutación aleatoria
  const perm = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r.uniform() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const So = new Float64Array(C);
  const No = new Float64Array(C);
  let oTr = 0;
  for (const i of perm) {
    oTr += ll(enc(So[tr.c[i]], No[tr.c[i]]), tr.y[i]) / n;
    So[tr.c[i]] += tr.y[i];
    No[tr.c[i]] += 1;
  }
  const oTe = gTe; // en prueba los dos usan todo el entrenamiento
  // partición por gradiente: ordena categorías por media de la etiqueta (con suavizado s) y elige el mejor corte en dos grupos
  const part = (smooth: number, minGroup: number) => {
    const cats = Array.from({ length: C }, (_, k) => k).filter((k) => N[k] >= minGroup);
    cats.sort((u, v) => (S[u] + smooth * prior) / (N[u] + smooth) - (S[v] + smooth * prior) / (N[v] + smooth));
    let tS = 0;
    let tN = 0;
    cats.forEach((k) => {
      tS += S[k];
      tN += N[k];
    });
    let best = { g: -Infinity, j: -1 };
    let sL = 0;
    let nL = 0;
    for (let j = 0; j < cats.length - 1; j++) {
      sL += S[cats[j]];
      nL += N[cats[j]];
      const g = (sL * sL) / nL + ((tS - sL) * (tS - sL)) / (tN - nL);
      if (g > best.g) best = { g, j };
    }
    const left = new Set(cats.slice(0, best.j + 1));
    let sl = 0;
    let nl = 0;
    let sr = 0;
    let nr = 0;
    for (let i = 0; i < n; i++) {
      if (left.has(tr.c[i])) {
        sl += tr.y[i];
        nl++;
      } else {
        sr += tr.y[i];
        nr++;
      }
    }
    const pl = Math.min(0.999, Math.max(0.001, sl / Math.max(1, nl)));
    const pr = Math.min(0.999, Math.max(0.001, sr / Math.max(1, nr)));
    let lTr = 0;
    let lTe = 0;
    for (let i = 0; i < n; i++) {
      lTr += ll(left.has(tr.c[i]) ? pl : pr, tr.y[i]) / n;
      lTe += ll(left.has(te.c[i]) ? pl : pr, te.y[i]) / n;
    }
    return { tr: lTr, te: lTe };
  };
  const pRaw = part(0, 1);
  const pLgb = part(10, Math.min(100, Math.floor(n / C)));
  let base = 0;
  for (let i = 0; i < n; i++) base += ll(prior, te.y[i]) / n;
  return { greedy: { tr: gTr, te: gTe }, ordered: { tr: oTr, te: oTe }, pRaw, pLgb, base };
}

function CatSim({ lib, W, narrow, english }: { lib: Lib; W: number; narrow: boolean; english: boolean }) {
  const [C, setC] = useState(400);
  const s = useMemo(() => catSim(C), [C]);
  const items: { k: string; label: string; v: { tr: number; te: number }; libs: Lib[] }[] = [
    { k: 'g', label: english ? 'greedy statistic (manual)' : 'estadístico voraz (a mano)', v: s.greedy, libs: [] },
    { k: 'o', label: english ? 'ordered statistic (CatBoost)' : 'estadístico ordenado (CatBoost)', v: s.ordered, libs: ['cat'] },
    { k: 'p', label: english ? 'unsmoothed partition (XGBoost, HistGB)' : 'partición sin suavizar (XGBoost, HistGB)', v: s.pRaw, libs: ['xgb', 'hgb'] },
    { k: 'l', label: english ? 'smoothed partition (LightGBM)' : 'partición suavizada (LightGBM)', v: s.pLgb, libs: ['lgb'] },
  ];
  const H = narrow ? 230 : 200;
  const mg = { l: 8, r: 10, t: 8, b: 26 };
  const lo = 0.3;
  const hi = 0.75;
  const sx = scaleOf(lo, hi, narrow ? 8 : 300, W - mg.r);
  const rowH = (H - mg.t - mg.b) / items.length;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={english ? "Training and test loss for each encoding" : "Pérdida de entrenamiento y de prueba de cada codificación"}>
        {linearTicks(lo, hi, 4).map((t, i) => (
          <g key={i}>
            <line x1={sx(t.v)} x2={sx(t.v)} y1={mg.t} y2={H - mg.b} stroke="var(--viz-grid)" />
            <text x={sx(t.v)} y={H - mg.b + 14} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {t.label}
            </text>
          </g>
        ))}
        <line x1={sx(s.base)} x2={sx(s.base)} y1={mg.t} y2={H - mg.b} stroke="var(--ink-2)" strokeDasharray="4 3" />
        {items.map((it, i) => {
          const y = mg.t + i * rowH;
          const mine = it.libs.includes(lib);
          return (
            <g key={it.k}>
              {narrow ? (
                <SvgText x={8} y={y + 11} size={10.5} weight={mine ? 700 : 500} color={mine ? 'var(--ink-1)' : 'var(--ink-2)'}>
                  {it.label}
                </SvgText>
              ) : (
                <text x={8} y={y + rowH / 2 + 4} style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: mine ? 700 : 400, fill: mine ? 'var(--ink-1)' : 'var(--ink-2)' }}>
                  {it.label.length > 46 ? `${it.label.slice(0, 45)}…` : it.label}
                </text>
              )}
              <rect x={sx(lo)} y={r2(y + (narrow ? 16 : 5))} width={r2(Math.max(1, sx(Math.min(hi, it.v.tr)) - sx(lo)))} height={r2(rowH / 2 - (narrow ? 9 : 4))} fill="var(--viz-7)" opacity={mine ? 1 : 0.55} />
              <rect x={sx(lo)} y={r2(y + rowH / 2 + (narrow ? 8 : 1))} width={r2(Math.max(1, sx(Math.min(hi, it.v.te)) - sx(lo)))} height={r2(rowH / 2 - (narrow ? 9 : 4))} fill="var(--viz-5)" opacity={mine ? 1 : 0.55} />
            </g>
          );
        })}
      </svg>
      <Legend
        items={[
          { label: english ? 'training log-loss' : 'log-loss de entrenamiento', color: 'var(--viz-7)', kind: 'area' },
          { label: english ? 'test log-loss' : 'log-loss de prueba', color: 'var(--viz-5)', kind: 'area' },
          { label: english ? 'baseline (without the feature)' : 'tasa base (sin la variable)', color: 'var(--ink-2)', kind: 'dash' },
        ]}
      />
      <Slider label={english ? "Categories $C$ (2000 rows)" : "Categorías $C$ (2000 filas)"} value={C} min={20} max={1000} step={20} onChange={setC} format={(v) => String(v)} />
      <p style={note}>
        <RichText text={english ? `With ${C} categories there are about ${num(2000 / C, 1)} rows per category. The greedy statistic includes the example’s own label: it looks excellent in training (${num(s.greedy.tr, 3)}) but tests worse than omitting the variable (${num(s.greedy.te, 3)} versus ${num(s.base, 3)}). The ordered statistic does not see its own label; its training loss (${num(s.ordered.tr, 3)}) no longer misleads: it exceeds the baseline because early rows in each category see very little data, and the receiving tree will know the feature is of little value.` : `Con ${C} categorías hay unas ${num(2000 / C, 1)} filas por categoría. El estadístico voraz incluye la etiqueta del propio ejemplo: en entrenamiento parece un predictor excelente (${num(s.greedy.tr, 3)}) y en prueba es peor que no usar la variable (${num(s.greedy.te, 3)} frente a ${num(s.base, 3)}). El ordenado no ve su propia etiqueta y su pérdida de entrenamiento (${num(s.ordered.tr, 3)}) ya no engaña: está por encima de la tasa base porque las primeras filas de cada categoría ven muy pocos datos, y el árbol que reciba esa variable sabrá que vale poco.`} />
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mini simulación 4: faltantes                                         */
/* ------------------------------------------------------------------ */

const missData = (() => {
  const r = rng(31);
  const n = 600;
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < n; i++) {
    const v = 10 * r.uniform();
    const yy = r.uniform() < sigmoid(0.9 * (v - 5)) ? 1 : 0;
    // faltan sobre todo los valores altos (quien gana mucho no lo declara)
    const miss = r.uniform() < (v > 6 ? 0.45 : 0.03);
    x.push(miss ? NaN : v);
    y.push(yy);
  }
  return { x, y, n };
})();

function MissSim({ lib, W, narrow, english }: { lib: Lib; W: number; narrow: boolean; english: boolean }) {
  const { x, y, n } = missData;
  const res = useMemo(() => {
    // pérdida cuadrática sobre y (equivale a la ganancia con p = media), umbrales en 0.25, 0.5, ..., 9.75
    let tot = 0;
    y.forEach((v) => (tot += v));
    let sm = 0;
    let nm = 0;
    x.forEach((v, i) => {
      if (Number.isNaN(v)) {
        sm += y[i];
        nm++;
      }
    });
    const gain = (sL: number, nL: number) => (nL > 0 && n - nL > 0 ? (sL * sL) / nL + ((tot - sL) * (tot - sL)) / (n - nL) - (tot * tot) / n : 0);
    const ts: number[] = [];
    const gl: number[] = [];
    const gr: number[] = [];
    for (let t = 0.25; t < 10; t += 0.25) {
      let s = 0;
      let c = 0;
      x.forEach((v, i) => {
        if (!Number.isNaN(v) && v < t) {
          s += y[i];
          c++;
        }
      });
      ts.push(t);
      gl.push(gain(s + sm, c + nm));
      gr.push(gain(s, c));
    }
    const gIso = gain(sm, nm); // corte «faltante frente a presente»
    return { ts, gl, gr, gIso, nm, rate: sm / nm };
  }, [x, y, n]);
  const bestL = Math.max(...res.gl);
  const bestR = Math.max(...res.gr);
  const learned = Math.max(bestL, bestR);
  const minMode = Math.max(bestL, res.gIso);
  const H = narrow ? 200 : 220;
  const mg = { l: 40, r: 10, t: 10, b: 34 };
  const sx = scaleOf(0, 10, mg.l, W - mg.r);
  const top = Math.max(...res.gl, ...res.gr) * 1.1;
  const sy = scaleOf(0, top, H - mg.b, mg.t);
  return (
    <div>
      <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={linearTicks(0, 10, 5)} yTicks={linearTicks(0, top, 3)} xLabel={english ? "threshold" : "umbral"} ariaLabel={english ? "Gain at each threshold by destination of missing values" : "Ganancia de cada umbral según adónde vayan los faltantes"}>
        <path d={pathOf(res.ts.map((t, i) => [sx(t), sy(res.gr[i])]))} fill="none" stroke="var(--viz-3)" strokeWidth={2} />
        <path d={pathOf(res.ts.map((t, i) => [sx(t), sy(res.gl[i])]))} fill="none" stroke="var(--viz-2)" strokeWidth={2} />
        <line x1={mg.l} x2={W - mg.r} y1={sy(res.gIso)} y2={sy(res.gIso)} stroke="var(--ink-3)" strokeDasharray="4 3" />
        <SvgText x={mg.l + 6} y={sy(res.gIso) - 4} size={10}>
          {english ? 'isolate missing values' : 'aislar los faltantes'}
        </SvgText>
      </Frame>
      <Legend
        items={[
          { label: english ? 'missing right (with high values)' : 'faltantes a la derecha (con los altos)', color: 'var(--viz-3)', kind: 'line' },
          { label: english ? 'missing left (with low values; Min policy)' : 'faltantes a la izquierda (con los bajos; es lo que hace Min)', color: 'var(--viz-2)', kind: 'line' },
        ]}
      />
      <Readout label={english ? "Best gain with learned direction" : "Mejor ganancia con dirección aprendida"} value={num(learned, 2)} emphasis={lib !== 'cat'} color={lib !== 'cat' ? 'var(--viz-1)' : undefined} />
      <Readout label={english ? "Best gain with nan_mode = Min" : "Mejor ganancia con nan_mode = Min"} value={num(minMode, 2)} emphasis={lib === 'cat'} color={lib === 'cat' ? 'var(--viz-1)' : undefined} />
      <p style={note}>
        <RichText text={english ? `There are ${res.nm} missing values out of 600, almost all with $x > 6$, and their rate of ones is ${num(res.rate, 2)}. A learned direction sends missing values with high values, which they resemble. With Min, missing values always go with low values; a single split can at best isolate them (dashed line), and grouping them with high values takes another split. This is a different policy, not a CatBoost error, and it matters for shallow trees.` : `Faltan ${res.nm} de 600 valores, casi todos de $x > 6$, y su tasa de unos es ${num(res.rate, 2)}. Con dirección aprendida el corte manda los faltantes con los valores altos, que es donde se parecen. Con Min, los faltantes van siempre con los valores bajos; un solo corte puede, como mucho, aislarlos (línea discontinua), y juntarlos con los altos exige otro corte más. No es un error de CatBoost: es una política distinta, y con árboles poco profundos se nota.`} />
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mini simulación 5: regularización por defecto                         */
/* ------------------------------------------------------------------ */

function RegSim({ lib, W, narrow, english }: { lib: Lib; W: number; narrow: boolean; english: boolean }) {
  const [p, setP] = useState(0.9);
  const hh = p * (1 - p);
  const cfg: Record<Lib, { lam: number; minN: number; color: string; name: string }> = {
    xgb: { lam: 1, minN: Math.ceil(1 / hh), color: 'var(--viz-1)', name: 'XGBoost: λ = 1, Σh ≥ 1' },
    lgb: { lam: 0, minN: 20, color: 'var(--viz-3)', name: 'LightGBM: λ = 0, n ≥ 20' },
    cat: { lam: 3, minN: 1, color: 'var(--viz-2)', name: english ? 'CatBoost: λ = 3 (Newton formula)' : 'CatBoost: λ = 3 (fórmula de Newton)' },
    hgb: { lam: 0, minN: 20, color: 'var(--viz-7)', name: 'HistGB: λ = 0, n ≥ 20' },
  };
  const H = narrow ? 210 : 230;
  const mg = { l: 40, r: 10, t: 10, b: 34 };
  const sx = logScaleOf(1, 300, mg.l, W - mg.r);
  const sy = scaleOf(0, 1.05, H - mg.b, mg.t);
  const ns = Array.from({ length: 120 }, (_, i) => Math.exp((Math.log(300) * i) / 119));
  const c = cfg[lib];
  return (
    <div>
      <Frame width={W} height={H} m={mg} sx={sx} sy={sy} xTicks={logTicks(1, 300)} yTicks={linearTicks(0, 1, 4)} xLabel={english ? "examples per leaf (log scale)" : "ejemplos en la hoja (escala log)"} ariaLabel={english ? "Leaf weight shrinkage factor versus leaf size" : "Factor de encogimiento del peso de la hoja frente a su tamaño"}>
        <rect x={mg.l} y={mg.t} width={r2(Math.max(0, sx(Math.max(1, c.minN)) - mg.l))} height={H - mg.t - mg.b} fill={c.color} opacity={0.12} />
        {(Object.keys(cfg) as Lib[]).map((k) => (
          <path key={k} d={pathOf(ns.map((n) => [sx(n), sy((n * hh) / (n * hh + cfg[k].lam))]))} fill="none" stroke={cfg[k].color} strokeWidth={k === lib ? 2.8 : 1.3} opacity={k === lib ? 1 : 0.6} strokeDasharray={k === 'hgb' ? '6 4' : undefined} />
        ))}
        {c.minN > 1 && (
          <SvgText x={sx(Math.max(1, c.minN)) - 4} y={mg.t + 14} anchor="end" size={10} color={c.color}>
            {english ? 'forbidden leaves' : 'hojas vetadas'}
          </SvgText>
        )}
      </Frame>
      <Legend items={(Object.keys(cfg) as Lib[]).map((k) => ({ label: cfg[k].name, color: cfg[k].color, kind: k === 'hgb' ? 'dash' : 'line' }))} />
      <Slider label={english ? "Model probability $p$ in the leaf" : "Probabilidad $p$ que el modelo da en la hoja"} value={p} min={0.5} max={0.99} step={0.01} onChange={setP} format={(v) => num(v, 2)} />
      <Readout label={english ? "Factor $H/(H+\\lambda)$ with 10 examples" : "Factor $H/(H+\\lambda)$ con 10 ejemplos"} value={num((10 * hh) / (10 * hh + c.lam), 3)} emphasis color={c.color} />
      <p style={note}>
        <RichText text={english ? `A leaf’s Newton weight is -G/(H + λ): the unregularized step multiplied by H/(H + λ), with H = n p(1 - p) for logistic loss. With p = ${num(p, 2)}, each example contributes h = ${num(hh, 3)}. XGBoost shrinks with λ = 1 and forbids leaves with H < 1, here fewer than ${Math.ceil(1 / hh)} examples. LightGBM and HistGB do not shrink (λ = 0) but forbid leaves with fewer than 20 examples. CatBoost estimates leaves using its own Newton iterations, so its curve is indicative. Even on the same data, default settings produce different models.` : `El peso de Newton de una hoja es $-G/(H + \\lambda)$: el paso sin regularizar multiplicado por $H/(H + \\lambda)$, con $H = n\\,p(1 - p)$ en la logística. Con $p = ${num(p, 2)}$, cada ejemplo aporta $h = ${num(hh, 3)}$. XGBoost encoge con $\\lambda = 1$ y veta hojas con $H < 1$, es decir, con menos de ${Math.ceil(1 / hh)} ejemplos aquí; LightGBM e HistGB no encogen ($\\lambda = 0$) pero vetan hojas de menos de 20 ejemplos. CatBoost estima las hojas con sus propias iteraciones de Newton, así que su curva es orientativa. Con los mismos datos, los valores por defecto ya son modelos distintos.`} />
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mini simulación 6: GPU (tiempos del laboratorio local)               */
/* ------------------------------------------------------------------ */

interface BenchT {
  lib: string;
  cpu: number;
  gpu: number | null;
}
const TIMES = (BENCH as { times: BenchT[]; rows: number; trees: number; threads: number }) ;

function GpuSim({ lib, W, narrow, english }: { lib: Lib; W: number; narrow: boolean; english: boolean }) {
  const name = LIBS.find((l) => l.k === lib)!.name;
  const H = narrow ? 200 : 180;
  const tmax = Math.max(...TIMES.times.flatMap((t) => [t.cpu, t.gpu ?? 0])) * 1.1;
  const lab = narrow ? 70 : 90;
  const sx = scaleOf(0, tmax, lab, W - 14);
  const rowH = (H - 30) / TIMES.times.length;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: 'block', maxWidth: '100%' }} role="img" aria-label={english ? "CPU and GPU training times" : "Tiempos de entrenamiento en CPU y en GPU"}>
        {linearTicks(0, tmax, 4).map((t, i) => (
          <g key={i}>
            <line x1={sx(t.v)} x2={sx(t.v)} y1={4} y2={H - 26} stroke="var(--viz-grid)" />
            <text x={sx(t.v)} y={H - 12} textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontSize: 10.5, fill: 'var(--viz-text)' }}>
              {t.label} s
            </text>
          </g>
        ))}
        {TIMES.times.map((t, i) => {
          const y = 4 + i * rowH;
          const mine = t.lib === name;
          return (
            <g key={t.lib} opacity={mine ? 1 : 0.55}>
              <text x={lab - 6} y={y + rowH / 2 + 4} textAnchor="end" style={{ fontFamily: 'var(--font-sans)', fontSize: 11, fontWeight: mine ? 700 : 400, fill: 'var(--ink-1)' }}>
                {t.lib}
              </text>
              <rect x={sx(0)} y={r2(y + 3)} width={r2(sx(t.cpu) - sx(0))} height={r2(rowH / 2 - 4)} fill="var(--viz-7)" />
              {t.gpu !== null ? (
                <rect x={sx(0)} y={r2(y + rowH / 2 + 1)} width={r2(Math.max(1, sx(t.gpu) - sx(0)))} height={r2(rowH / 2 - 4)} fill="var(--viz-3)" />
              ) : (
                <text x={sx(0) + 4} y={r2(y + rowH / 2 + 10)} style={{ fontFamily: 'var(--font-sans)', fontSize: 10, fill: 'var(--ink-3)' }}>
                  {english ? 'no GPU here' : 'sin GPU aquí'}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <Legend
        items={[
          { label: english ? `CPU (${TIMES.threads} threads)` : `CPU (${TIMES.threads} hilos)`, color: 'var(--viz-7)', kind: 'area' },
          { label: 'GPU (RTX 4060)', color: 'var(--viz-3)', kind: 'area' },
        ]}
      />
      <p style={note}>
        <RichText text={english ? `Time to train ${TIMES.trees} trees of about 64 leaves on ${String(TIMES.rows).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Higgs rows, measured once in a short local laboratory run on a shared machine: treat it as an order of magnitude, not a fine measurement. LightGBM has no GPU in this environment’s pip binary; HistGB has no GPU.` : `Tiempo de entrenar ${TIMES.trees} árboles de unas 64 hojas con ${String(TIMES.rows).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} filas de Higgs, medido una vez en la ejecución corta del laboratorio local, con la máquina compartida: tómalo como un orden de magnitud, no como una medida fina. LightGBM no tiene GPU en el binario de pip de este entorno; HistGB no tiene GPU.`} />
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const note: CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: '0.8rem', color: 'var(--ink-2)', lineHeight: 1.45, margin: '0.4rem 0.2rem 0' };

export default function LibraryMatrix({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const narrow = useNarrow();
  const [ref, w] = useWidth<HTMLDivElement>(680, 260);
  const [row, setRow] = useState<Row>('grow');
  const [lib, setLib] = useState<Lib>('lgb');
  const W = Math.max(260, w);
  const cellStyle = (r: Row, l: Lib): CSSProperties => {
    const sel = r === row && l === lib;
    const inRow = r === row;
    return {
      textAlign: 'left',
      padding: narrow ? '0.3rem 0.3rem' : '0.4rem 0.45rem',
      fontFamily: 'var(--font-sans)',
      fontSize: narrow ? '0.68rem' : '0.74rem',
      lineHeight: 1.3,
      color: 'var(--ink-1)',
      background: sel ? 'color-mix(in srgb, var(--viz-1) 22%, var(--viz-surface))' : inRow ? 'color-mix(in srgb, var(--viz-1) 7%, var(--viz-surface))' : 'var(--viz-surface)',
      border: sel ? '1.5px solid var(--viz-1)' : '1px solid var(--viz-grid)',
      borderRadius: 6,
      cursor: 'pointer',
      minWidth: 0,
      overflowWrap: 'anywhere',
    };
  };
  const Sim = { grow: GrowSim, split: SplitSim, cat: CatSim, miss: MissSim, reg: RegSim, gpu: GpuSim }[row];
  return (
    <Widget
      layout="bottom"
      onReset={() => {
        setRow('grow');
        setLib('lgb');
      }}
      hint={english ? "Select a cell to show a simulation of that decision below, highlighting the selected column’s library." : "Pulsa una celda: debajo aparece una simulación de esa decisión, con la librería de la columna resaltada."}
    >
      <div ref={ref} style={{ minWidth: 0 }}>
        <div role="grid" aria-label={english ? "Design decisions by library" : "Decisiones de diseño por librería"} style={{ display: 'grid', gridTemplateColumns: `${narrow ? '4.6rem' : '8.5rem'} repeat(4, minmax(0, 1fr))`, gap: 4 }}>
          <div />
          {LIBS.map((l) => (
            <div key={l.k} style={{ fontFamily: 'var(--font-sans)', fontWeight: 700, fontSize: narrow ? '0.7rem' : '0.8rem', color: l.k === lib ? 'var(--viz-1)' : 'var(--ink-1)', padding: '0.2rem 0.3rem', minWidth: 0 }}>
              {l.name}
            </div>
          ))}
          {ROWS.map((r) => (
            <div key={r.k} style={{ display: 'contents' }} role="row">
              <div style={{ fontFamily: 'var(--font-sans)', fontWeight: 600, fontSize: narrow ? '0.68rem' : '0.76rem', color: r.k === row ? 'var(--viz-1)' : 'var(--ink-2)', padding: '0.4rem 0.2rem', minWidth: 0, overflowWrap: 'anywhere' }}>
                {english ? ROW_EN[r.k] : r.name}
              </div>
              {LIBS.map((l) => (
                <button
                  key={l.k}
                  type="button"
                  role="gridcell"
                  aria-selected={r.k === row && l.k === lib}
                  style={cellStyle(r.k, l.k)}
                  onClick={() => {
                    setRow(r.k);
                    setLib(l.k);
                  }}
                >
                  {english ? CELL_EN[r.k][l.k] : CELL[r.k][l.k]}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div style={{ ...panelTitle, marginTop: '0.9rem' }}>
          <RichText text={english ? `${ROW_EN[row]} in ${LIBS.find((l) => l.k === lib)!.name}: ${CELL_EN[row][lib]}` : `${ROWS.find((r) => r.k === row)!.name} en ${LIBS.find((l) => l.k === lib)!.name}: ${CELL[row][lib]}`} />
        </div>
        <Sim lib={lib} W={W} narrow={narrow} english={english} />
      </div>
    </Widget>
  );
}
