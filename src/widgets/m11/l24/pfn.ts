/*
  Modelos del interactivo «Aprendizaje en contexto tabular» de m11-l24, sin dependencias de React:
  - la pasada hacia delante del PFN 2D que entrena la celda local «Un PFN de juguete» (pesos en float16, base64);
  - un clasificador con proceso gaussiano y aproximación de Laplace (Rasmussen y Williams, 2006, alg. 3.1 y 3.2)
    con el mismo núcleo que el prior del PFN y predictiva por la aproximación probit;
  - un GBDT logístico pequeño (árboles de profundidad 2 con pasos de Newton en las hojas, como scikit-learn).
*/

export interface PfnFile {
  d: number;
  heads: number;
  layers: number;
  dff: number;
  shapes: [string, number[]][];
  weights: string;
  prior: { sf: number; sb: number; ellMin: number; ellMax: number };
}

export type Pfn = { cfg: PfnFile; W: Record<string, Float32Array> };

function half2float(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * 2 ** -14 * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * 2 ** (e - 15) * (1 + f / 1024);
}

function b64bytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // Node (pruebas)
  const B = (globalThis as unknown as { Buffer: { from: (s: string, e: string) => Uint8Array } }).Buffer;
  return Uint8Array.from(B.from(b64, 'base64'));
}

export function loadPfn(cfg: PfnFile): Pfn {
  const bytes = b64bytes(cfg.weights);
  const n = bytes.length / 2;
  const flat = new Float32Array(n);
  for (let i = 0; i < n; i++) flat[i] = half2float(bytes[2 * i] | (bytes[2 * i + 1] << 8));
  const W: Record<string, Float32Array> = {};
  let o = 0;
  for (const [name, shape] of cfg.shapes) {
    const k = shape.reduce((a, b) => a * b, 1);
    W[name] = flat.subarray(o, o + k);
    o += k;
  }
  return { cfg, W };
}

function erf(x: number): number {
  // Abramowitz y Stegun 7.1.26 (error absoluto < 1.5e−7)
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
const gelu = (x: number) => 0.5 * x * (1 + erf(x / Math.SQRT2));

/** y = W x + b para una matriz W de forma (out, in) guardada por filas. */
function linear(W: Float32Array, b: Float32Array | null, x: Float64Array, nout: number, nin: number, out: Float64Array) {
  for (let i = 0; i < nout; i++) {
    let s = b ? b[i] : 0;
    const o = i * nin;
    for (let j = 0; j < nin; j++) s += W[o + j] * x[j];
    out[i] = s;
  }
}
function layerNorm(x: Float64Array, g: Float32Array, b: Float32Array, out: Float64Array) {
  const d = x.length;
  let m = 0;
  for (let i = 0; i < d; i++) m += x[i];
  m /= d;
  let v = 0;
  for (let i = 0; i < d; i++) v += (x[i] - m) ** 2;
  v /= d;
  const r = 1 / Math.sqrt(v + 1e-5);
  for (let i = 0; i < d; i++) out[i] = (x[i] - m) * r * g[i] + b[i];
}

/**
  Pr(y = 1 | x, contexto) para cada consulta: una sola pasada hacia delante, sin ajustar nada.
  ctx: puntos [x1, x2] con etiquetas y ∈ {0, 1}; q: consultas aplanadas [x1, x2, x1, x2, ...].
*/
export function pfnPredict(model: Pfn, ctx: [number, number][], ys: number[], q: Float64Array): Float64Array {
  const { d, heads, layers, dff } = model.cfg;
  const W = model.W;
  const n = ctx.length;
  const m = q.length / 2;
  const out = new Float64Array(m);
  if (n === 0) return out.fill(NaN);
  const N = n + m;
  const Z = Array.from({ length: N }, () => new Float64Array(d));
  for (let i = 0; i < N; i++) {
    const a = i < n ? ctx[i][0] : q[2 * (i - n)];
    const b = i < n ? ctx[i][1] : q[2 * (i - n) + 1];
    for (let k = 0; k < d; k++) Z[i][k] = W['ex.weight'][2 * k] * a + W['ex.weight'][2 * k + 1] * b + W['ex.bias'][k];
    if (i < n) for (let k = 0; k < d; k++) Z[i][k] += W['ey.weight'][ys[i] * d + k];
  }
  const dh = d / heads;
  const scale = 1 / Math.sqrt(dh);
  const u = new Float64Array(d);
  const qkv = Array.from({ length: N }, () => new Float64Array(3 * d));
  const att = new Float64Array(d);
  const tmp = new Float64Array(d);
  const hid = new Float64Array(dff);
  const sc = new Float64Array(n);
  for (let l = 0; l < layers; l++) {
    const p = `capas.${l}.`;
    for (let i = 0; i < N; i++) {
      layerNorm(Z[i], W[p + 'ln1.weight'], W[p + 'ln1.bias'], u);
      linear(W[p + 'qkv.weight'], W[p + 'qkv.bias'], u, 3 * d, d, qkv[i]);
    }
    for (let i = 0; i < N; i++) {
      for (let hh = 0; hh < heads; hh++) {
        const o = hh * dh;
        let mx = -Infinity;
        for (let j = 0; j < n; j++) {
          let s = 0;
          for (let k = 0; k < dh; k++) s += qkv[i][o + k] * qkv[j][d + o + k];
          sc[j] = s * scale;
          if (sc[j] > mx) mx = sc[j];
        }
        let den = 0;
        for (let j = 0; j < n; j++) {
          sc[j] = Math.exp(sc[j] - mx);
          den += sc[j];
        }
        for (let k = 0; k < dh; k++) {
          let s = 0;
          for (let j = 0; j < n; j++) s += sc[j] * qkv[j][2 * d + o + k];
          att[o + k] = s / den;
        }
      }
      linear(W[p + 'o.weight'], W[p + 'o.bias'], att, d, d, tmp);
      for (let k = 0; k < d; k++) Z[i][k] += tmp[k];
    }
    for (let i = 0; i < N; i++) {
      layerNorm(Z[i], W[p + 'ln2.weight'], W[p + 'ln2.bias'], u);
      linear(W[p + 'ff1.weight'], W[p + 'ff1.bias'], u, dff, d, hid);
      for (let k = 0; k < dff; k++) hid[k] = gelu(hid[k]);
      linear(W[p + 'ff2.weight'], W[p + 'ff2.bias'], hid, d, dff, tmp);
      for (let k = 0; k < d; k++) Z[i][k] += tmp[k];
    }
  }
  for (let i = 0; i < m; i++) {
    layerNorm(Z[n + i], W['lnf.weight'], W['lnf.bias'], u);
    let s = W['sal.bias'][0];
    for (let k = 0; k < d; k++) s += W['sal.weight'][k] * u[k];
    out[i] = 1 / (1 + Math.exp(-s));
  }
  return out;
}

/* ---------------- Proceso gaussiano con aproximación de Laplace ---------------- */

function cholesky(A: Float64Array, n: number): Float64Array {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      L[i * n + j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j * n + j];
    }
  return L;
}
function solveL(L: Float64Array, n: number, b: Float64Array): Float64Array {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = b[i];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * x[k];
    x[i] = s / L[i * n + i];
  }
  return x;
}
function solveLT(L: Float64Array, n: number, b: Float64Array): Float64Array {
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k];
    x[i] = s / L[i * n + i];
  }
  return x;
}

export function gpPredict(ctx: [number, number][], ys: number[], q: Float64Array, ell: number, sf: number, sb: number): Float64Array {
  const n = ctx.length;
  const m = q.length / 2;
  const out = new Float64Array(m);
  if (n === 0) return out.fill(NaN);
  const k = (a: number, b: number, c: number, e: number) => sf * sf * Math.exp((-0.5 * ((a - c) ** 2 + (b - e) ** 2)) / (ell * ell)) + sb * sb;
  const K = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) K[i * n + j] = k(ctx[i][0], ctx[i][1], ctx[j][0], ctx[j][1]) + (i === j ? 1e-6 : 0);
  let f = new Float64Array(n);
  const p = new Float64Array(n);
  const sW = new Float64Array(n);
  let L: Float64Array = new Float64Array(n * n);
  const factor = () => {
    for (let i = 0; i < n; i++) {
      p[i] = 1 / (1 + Math.exp(-f[i]));
      sW[i] = Math.sqrt(p[i] * (1 - p[i]));
    }
    const Bm = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) Bm[i * n + j] = (i === j ? 1 : 0) + sW[i] * K[i * n + j] * sW[j];
    L = cholesky(Bm, n);
  };
  for (let it = 0; it < 30; it++) {
    factor();
    const b = new Float64Array(n);
    for (let i = 0; i < n; i++) b[i] = sW[i] * sW[i] * f[i] + (ys[i] - p[i]);
    const Kb = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += K[i * n + j] * b[j];
      Kb[i] = sW[i] * s;
    }
    const c = solveLT(L, n, solveL(L, n, Kb));
    const a = new Float64Array(n);
    for (let i = 0; i < n; i++) a[i] = b[i] - sW[i] * c[i];
    const fn = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += K[i * n + j] * a[j];
      fn[i] = s;
    }
    let delta = 0;
    for (let i = 0; i < n; i++) delta = Math.max(delta, Math.abs(fn[i] - f[i]));
    f = fn;
    if (delta < 1e-8) break;
  }
  factor();
  const ks = new Float64Array(n);
  for (let t = 0; t < m; t++) {
    const a = q[2 * t];
    const b = q[2 * t + 1];
    let mu = 0;
    for (let i = 0; i < n; i++) {
      ks[i] = k(ctx[i][0], ctx[i][1], a, b);
      mu += ks[i] * (ys[i] - p[i]);
    }
    const v = solveL(L, n, Float64Array.from(ks, (x, i) => sW[i] * x));
    let vv = 0;
    for (let i = 0; i < n; i++) vv += v[i] * v[i];
    const varf = Math.max(0, sf * sf + sb * sb - vv);
    out[t] = 1 / (1 + Math.exp(-mu / Math.sqrt(1 + (Math.PI * varf) / 8)));
  }
  return out;
}

/* ---------------- GBDT logístico pequeño ---------------- */

interface GNode {
  f?: number;
  thr?: number;
  l?: number;
  r?: number;
  w: number;
}

/** Árbol de regresión exacto de profundidad máxima `depth` sobre el residuo r, con hojas de Newton Σr / Σp(1 − p). */
function fitTree(X: [number, number][], r: Float64Array, hs: Float64Array, ids: number[], depth: number, nodes: GNode[]): number {
  const me = nodes.length;
  let R = 0;
  let Hs = 0;
  for (const i of ids) {
    R += r[i];
    Hs += hs[i];
  }
  nodes.push({ w: Hs > 1e-12 ? R / Hs : 0 });
  if (depth === 0 || ids.length < 2) return me;
  let best: { gain: number; f: number; thr: number } | null = null;
  const n = ids.length;
  const base = (R * R) / n;
  for (let f = 0; f < 2; f++) {
    const s = ids.slice().sort((a, b) => X[a][f] - X[b][f]);
    let SL = 0;
    for (let k = 0; k < n - 1; k++) {
      SL += r[s[k]];
      if (X[s[k + 1]][f] <= X[s[k]][f]) continue;
      const gain = (SL * SL) / (k + 1) + ((R - SL) * (R - SL)) / (n - k - 1) - base;
      if (gain > 1e-12 && (!best || gain > best.gain)) best = { gain, f, thr: 0.5 * (X[s[k]][f] + X[s[k + 1]][f]) };
    }
  }
  if (!best) return me;
  const { f, thr } = best;
  nodes[me].f = f;
  nodes[me].thr = thr;
  nodes[me].l = fitTree(X, r, hs, ids.filter((i) => X[i][f] < thr), depth - 1, nodes);
  nodes[me].r = fitTree(X, r, hs, ids.filter((i) => X[i][f] >= thr), depth - 1, nodes);
  return me;
}
const at = (t: GNode[], a: number, b: number) => {
  let i = 0;
  for (;;) {
    const nd = t[i];
    if (nd.f === undefined) return nd.w;
    i = (nd.f === 0 ? a : b) < (nd.thr as number) ? (nd.l as number) : (nd.r as number);
  }
};

/** 30 árboles de profundidad 2 con η = 0.1 (GradientBoostingClassifier(n_estimators=30, max_depth=2) en esencia). */
export function gbdtPredict(ctx: [number, number][], ys: number[], q: Float64Array, nTrees = 30, depth = 2, eta = 0.1): Float64Array {
  const n = ctx.length;
  const m = q.length / 2;
  const out = new Float64Array(m);
  if (n === 0) return out.fill(NaN);
  let pos = 0;
  for (const y of ys) pos += y;
  if (pos === 0 || pos === n) return out.fill((pos + 1) / (n + 2)); // una sola clase: regla de Laplace
  const F0 = Math.log(pos / (n - pos));
  const F = new Float64Array(n).fill(F0);
  const FQ = new Float64Array(m).fill(F0);
  const r = new Float64Array(n);
  const hs = new Float64Array(n);
  const ids = Array.from({ length: n }, (_, i) => i);
  for (let t = 0; t < nTrees; t++) {
    for (let i = 0; i < n; i++) {
      const p = 1 / (1 + Math.exp(-F[i]));
      r[i] = ys[i] - p;
      hs[i] = p * (1 - p);
    }
    const nodes: GNode[] = [];
    fitTree(ctx, r, hs, ids, depth, nodes);
    for (let i = 0; i < n; i++) F[i] += eta * at(nodes, ctx[i][0], ctx[i][1]);
    for (let i = 0; i < m; i++) FQ[i] += eta * at(nodes, q[2 * i], q[2 * i + 1]);
  }
  for (let i = 0; i < m; i++) out[i] = 1 / (1 + Math.exp(-FQ[i]));
  return out;
}
