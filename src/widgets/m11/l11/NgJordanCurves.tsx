import { useEffect, useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Callout, RichText, Button, LineChart } from '@/widgets/kit';
import { useNarrow, rng, pct, num, normCdf, expit, panelTitle } from './lib';

/*
  Interactivo 2 de m11-l11: Ng y Jordan en directo.
  Pregunta: ¿cuándo gana el generativo y cuándo el discriminativo?
  El lector elige la dimensión d, la correlación ρ dentro de un bloque de variables (la violación de la independencia
  condicional) y la regularización de la logística; las curvas se regeneran al vuelo, repetición a repetición.
  Descubre: con ρ = 0 ambos modelos están bien especificados y Naive Bayes va por delante para todo n; con ρ > 0 la
  asíntota de Naive Bayes sube por encima del error de Bayes y las curvas se cruzan; con la regularización por defecto
  de scikit-learn (C = 1) la logística deja de perder con pocos datos.
  Datos: modelo explícito, el mismo de la celda «Ng y Jordan en miniatura». Y ∈ {0, 1} con priors 1/2 y clases
  equilibradas en cada muestra; X | Y ~ N(±Δ/2, Σ) con Δ_j = 2.5631/√d (error de Bayes del 10 % cuando ρ = 0) y Σ
  con la primera mitad de las variables equicorrelacionada con ρ y varianzas 1. Naive Bayes es el gaussiano con una
  varianza por variable común a las dos clases (el analizado por Ng y Jordan); la logística minimiza la log-pérdida
  más ‖w‖²/(2C) por Newton. El error de cada clasificador lineal se calcula exactamente con Φ, sin conjunto de test.
*/

const NS = [10, 20, 40, 80, 160, 320, 640];
const REPS = 30;

type Res = { nb: number[]; lr: number[]; done: number };

function problem(d: number, rho: number) {
  const m = Math.floor(d / 2);
  const delta = 2.5631 / Math.sqrt(d);
  const quadS = (w: number[]) => {
    let sb = 0;
    let s2 = 0;
    for (let j = 0; j < d; j++) {
      s2 += j < m ? (1 - rho) * w[j] * w[j] : w[j] * w[j];
      if (j < m) sb += w[j];
    }
    return s2 + rho * sb * sb;
  };
  // error exacto de la regla 1[wᵀx + b > 0] con medias ±Δ/2 y covarianza Σ
  const err = (w: number[], b: number) => {
    let wd = 0;
    for (let j = 0; j < d; j++) wd += w[j] * delta;
    const s = Math.sqrt(quadS(w));
    if (!(s > 0)) return 0.5;
    return 0.5 * normCdf(-(wd / 2 + b) / s) + 0.5 * normCdf((-wd / 2 + b) / s);
  };
  const bayes = normCdf(-0.5 * delta * Math.sqrt(m / (1 + (m - 1) * rho) + (d - m)));
  const nbInf = normCdf((-0.5 * delta * delta * d) / (delta * Math.sqrt(m + m * (m - 1) * rho + (d - m))));
  return { m, delta, err, bayes, nbInf };
}

/** Resuelve A x = g (A simétrica definida positiva) por Cholesky, en el sitio. */
function cholSolve(A: Float64Array, g: Float64Array, p: number): Float64Array {
  const L = new Float64Array(p * p);
  for (let i = 0; i < p; i++)
    for (let j = 0; j <= i; j++) {
      let s = A[i * p + j];
      for (let k = 0; k < j; k++) s -= L[i * p + k] * L[j * p + k];
      L[i * p + j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j * p + j];
    }
  const z = new Float64Array(p);
  for (let i = 0; i < p; i++) {
    let s = g[i];
    for (let k = 0; k < i; k++) s -= L[i * p + k] * z[k];
    z[i] = s / L[i * p + i];
  }
  const x = new Float64Array(p);
  for (let i = p - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < p; k++) s -= L[k * p + i] * x[k];
    x[i] = s / L[i * p + i];
  }
  return x;
}

/** Logística con penalización ‖w‖²/(2C) (sesgo sin penalizar) por Newton con búsqueda lineal hacia atrás. */
function fitLogistic(X: Float64Array[], y: number[], d: number, C: number): [number[], number] {
  const n = X.length;
  const p = d + 1;
  let th = new Float64Array(p);
  const obj = (t: Float64Array) => {
    let f = 0;
    for (let i = 0; i < n; i++) {
      let z = t[d];
      for (let j = 0; j < d; j++) z += t[j] * X[i][j];
      f += Math.max(z, 0) - z * y[i] + Math.log1p(Math.exp(-Math.abs(z)));
    }
    let r = 0;
    for (let j = 0; j < d; j++) r += t[j] * t[j];
    return f + r / (2 * C);
  };
  let f0 = obj(th);
  for (let it = 0; it < 40; it++) {
    const g = new Float64Array(p);
    const H = new Float64Array(p * p);
    for (let i = 0; i < n; i++) {
      const x = X[i];
      let z = th[d];
      for (let j = 0; j < d; j++) z += th[j] * x[j];
      const pr = expit(z);
      const r = pr - y[i];
      const wgt = pr * (1 - pr);
      for (let a = 0; a < p; a++) {
        const xa = a < d ? x[a] : 1;
        g[a] += r * xa;
        const wa = wgt * xa;
        for (let b = 0; b <= a; b++) H[a * p + b] += wa * (b < d ? x[b] : 1);
      }
    }
    for (let a = 0; a < d; a++) {
      g[a] += th[a] / C;
      H[a * p + a] += 1 / C;
    }
    H[d * p + d] += 1e-10;
    for (let a = 0; a < p; a++) for (let b = a + 1; b < p; b++) H[a * p + b] = H[b * p + a];
    const step = cholSolve(H, g, p);
    let t = 1;
    let next = th;
    let f1 = f0;
    for (let ls = 0; ls < 30; ls++) {
      next = th.map((v, j) => v - t * step[j]);
      f1 = obj(next);
      if (f1 <= f0 + 1e-12) break;
      t /= 2;
    }
    let mx = 0;
    for (let j = 0; j < p; j++) mx = Math.max(mx, Math.abs(next[j] - th[j]));
    th = next;
    f0 = f1;
    if (mx < 1e-8) break;
  }
  return [Array.from(th.slice(0, d)), th[d]];
}

/** Naive Bayes gaussiano con varianza común por variable: w_j = (m1_j − m0_j)/s_j², b = −½(m1 + m0)ᵀw. */
function fitNB(X: Float64Array[], y: number[], d: number): [number[], number] {
  const n = X.length;
  const m1 = new Array(d).fill(0);
  const m0 = new Array(d).fill(0);
  let n1 = 0;
  for (let i = 0; i < n; i++) {
    if (y[i] === 1) n1++;
    for (let j = 0; j < d; j++) (y[i] === 1 ? m1 : m0)[j] += X[i][j];
  }
  const n0 = n - n1;
  for (let j = 0; j < d; j++) {
    m1[j] /= n1;
    m0[j] /= n0;
  }
  const v = new Array(d).fill(0);
  for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) v[j] += (X[i][j] - (y[i] === 1 ? m1[j] : m0[j])) ** 2 / n;
  const w = m1.map((a, j) => (a - m0[j]) / Math.max(v[j], 1e-12));
  let b = Math.log(n1 / n0);
  for (let j = 0; j < d; j++) b -= (0.5 * (m1[j] + m0[j]) * w[j]);
  return [w, b];
}

export default function NgJordanCurves({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [d, setD] = useState<'4' | '10' | '20' | '40'>('20');
  const [rho, setRho] = useState(0.6);
  const [C, setC] = useState<'100' | '1'>('100');
  const [seed, setSeed] = useState(1);
  const [res, setRes] = useState<Res>({ nb: NS.map(() => 0), lr: NS.map(() => 0), done: 0 });

  const D = Number(d);
  const pb = useMemo(() => problem(D, rho), [D, rho]);

  // repeticiones en trozos, para que las curvas se vayan dibujando y la página no se bloquee
  useEffect(() => {
    let cancelled = false;
    const g = rng(7919 * seed + 101 * D + Math.round(rho * 1000) + (C === '1' ? 5 : 0));
    const acc = { nb: NS.map(() => 0), lr: NS.map(() => 0), done: 0 };
    setRes({ ...acc, nb: [...acc.nb], lr: [...acc.lr] });
    const cval = Number(C);
    const sr = Math.sqrt(rho);
    const sq = Math.sqrt(1 - rho);
    const one = () => {
      if (cancelled) return;
      NS.forEach((n, t) => {
        const X: Float64Array[] = [];
        const y: number[] = [];
        for (let i = 0; i < n; i++) {
          const yi = i % 2;
          const z0 = g.normal();
          const x = new Float64Array(D);
          for (let j = 0; j < D; j++) {
            const e = j < pb.m ? sr * z0 + sq * g.normal() : g.normal();
            x[j] = e + (yi === 1 ? 0.5 : -0.5) * pb.delta;
          }
          X.push(x);
          y.push(yi);
        }
        const [wn, bn] = fitNB(X, y, D);
        const [wl, bl] = fitLogistic(X, y, D, cval);
        acc.nb[t] += pb.err(wn, bn);
        acc.lr[t] += pb.err(wl, bl);
      });
      acc.done += 1;
      setRes({ nb: acc.nb.map((v) => v / acc.done), lr: acc.lr.map((v) => v / acc.done), done: acc.done });
      if (acc.done < REPS) setTimeout(one, 0);
    };
    const id = setTimeout(one, 30);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [D, rho, C, seed, pb]);

  const ready = res.done > 0;
  // n a partir del cual la logística va por delante en el resto de la rejilla
  let cross: number | null = null;
  if (ready) {
    for (let t = NS.length - 1; t >= 0; t--) {
      if (res.lr[t] < res.nb[t]) cross = NS[t];
      else break;
    }
  }
  const nbAhead = ready ? NS.filter((_, t) => res.nb[t] < res.lr[t]).length : 0;
  const nbBelow = ready && cross !== null ? NS.filter((n, t) => n < cross! && res.nb[t] < res.lr[t]).length : 0;
  const ymax = Math.max(0.2, ...(ready ? [...res.nb, ...res.lr] : [0.3]));

  const msg = !ready
    ? (en ? 'Calculating the first repetition…' : 'Calculando la primera repetición…')
    : rho === 0
      ? (en ? `At $\\rho = 0$ conditional independence holds: both asymptotes match Bayes error (${pct(pb.bayes, 1)}) and Naive Bayes leads at ${nbAhead} of ${NS.length} sizes.` : `Con $\\rho = 0$ la independencia condicional se cumple: las dos asíntotas coinciden con el error de Bayes (${pct(pb.bayes, 1)}) y Naive Bayes está por delante en ${nbAhead} de los ${NS.length} tamaños.`)
      : cross === null
        ? (en ? `Naive Bayes remains ahead at the largest size: its asymptote (${pct(pb.nbInf, 1)}) has not yet been beaten. Increase $\\rho$ or $d$.` : `Naive Bayes sigue por delante en el último tamaño: su asíntota (${pct(pb.nbInf, 1)}) aún no se ve superada. Sube $\\rho$ o $d$.`)
        : cross === NS[0]
          ? (en ? `Logistic regression leads at every size${C === "1" ? ": with $C = 1$ regularization pushes logistic regression toward the mean-difference direction, close to Naive Bayes, removing its small-data disadvantage" : ""}.` : `La logística va por delante en todos los tamaños${C === '1' ? ': con $C = 1$ la penalización empuja a la logística hacia la diferencia de medias, una dirección muy parecida a la de Naive Bayes, y le quita su desventaja con pocos datos' : ''}.`)
          : (en ? `Two regimes: logistic regression leads from $n = ${cross}$; below it Naive Bayes wins at ${nbBelow} of ${NS.indexOf(cross)} sizes. Its asymptote (${pct(pb.nbInf, 1)}) is ${num(100 * (pb.nbInf - pb.bayes), 1)} points above logistic regression’s.` : `Dos regímenes: la logística va por delante desde $n = ${cross}$; por debajo, Naive Bayes gana en ${nbBelow} de los ${NS.indexOf(cross)} tamaños. La asíntota de Naive Bayes (${pct(pb.nbInf, 1)}) queda ${num(100 * (pb.nbInf - pb.bayes), 1)} puntos por encima de la de la logística.`);

  const series = ready
    ? [
        { name: 'Naive Bayes', points: NS.map((n, t) => [n, res.nb[t]] as [number, number]), color: 'var(--viz-2)' },
        { name: `${en ? 'logistic regression' : 'logística'} (C = ${C})`, points: NS.map((n, t) => [n, res.lr[t]] as [number, number]), color: 'var(--viz-1)' },
        { name: en ? 'Naive Bayes asymptote' : 'asíntota de Naive Bayes', points: [[NS[0], pb.nbInf], [NS[NS.length - 1], pb.nbInf]] as [number, number][], color: 'var(--viz-2)', dashed: true },
        { name: en ? 'Bayes error (logistic asymptote)' : 'error de Bayes (asíntota de la logística)', points: [[NS[0], pb.bayes], [NS[NS.length - 1], pb.bayes]] as [number, number][], color: 'var(--ink-2)', dashed: true },
      ]
    : [];

  const reset = () => {
    setD('20');
    setRho(0.6);
    setC('100');
    setSeed(1);
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? "Move correlation $\\rho$ between 0 and 0.9 and change the dimension: see where the curves cross and where they settle." : "Mueve la correlación $\\rho$ entre 0 y 0.9 y cambia la dimensión: mira dónde se cruzan las curvas y a qué altura se quedan."}
      controls={
        <>
          <Segmented
            label={en ? "Dimension $d$" : "Dimensión $d$"}
            value={d}
            onChange={setD}
            options={[
              { value: '4', label: '4' },
              { value: '10', label: '10' },
              { value: '20', label: '20' },
              { value: '40', label: '40' },
            ]}
          />
          <Slider label={en ? "Block correlation $\\rho$" : "Correlación en el bloque $\\rho$"} value={rho} min={0} max={0.9} step={0.05} onChange={setRho} format={(v) => v.toFixed(2)} />
          <Segmented
            label={en ? "Logistic regression regularization" : "Regularización de la logística"}
            value={C}
            onChange={setC}
            options={[
              { value: '100', label: en ? "Weak (C = 100)" : "Débil (C = 100)" },
              { value: '1', label: en ? "Default (C = 1)" : "Por defecto (C = 1)" },
            ]}
          />
          <Button onClick={() => setSeed((s) => s + 1)}>{en ? 'New samples' : 'Nuevas muestras'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Repetitions averaged" : "Repeticiones promediadas"} value={`${res.done} ${en ? 'of' : 'de'} ${REPS}`} />
          <Readout label={en ? "Naive Bayes asymptote" : "Asíntota de Naive Bayes"} value={pct(pb.nbInf, 1)} color="var(--viz-2)" />
          <Readout label={en ? "Bayes error (logistic asymptote)" : "Error de Bayes (asíntota de la logística)"} value={pct(pb.bayes, 1)} color="var(--ink-2)" />
          <Readout label={en ? "Logistic regression leads from" : "La logística va por delante desde"} value={cross === null ? (en ? 'no crossing' : 'no se cruzan') : `n = ${cross}`} emphasis />
          <Callout tone={ready && cross !== null && cross > NS[0] ? 'good' : 'info'}>
            <RichText text={msg} />
          </Callout>
        </>
      }
    >
      <div style={panelTitle}>
        <RichText text={en ? `Exact test error versus training size $n$ (log scale), mean of ${res.done} samples, $d = ${D}$, $\\rho = ${rho.toFixed(2)}$` : `Error de test exacto frente al tamaño de entrenamiento $n$ (escala logarítmica), media de ${res.done} muestras, $d = ${D}$, $\\rho = ${rho.toFixed(2)}$`} />
      </div>
      <LineChart
        height={narrow ? 250 : 320}
        endDots={false}
        x={{ label: en ? 'n (training examples)' : 'n (ejemplos de entrenamiento)', domain: [NS[0], NS[NS.length - 1]], log: true }}
        y={{ label: 'error', domain: [0, Math.ceil(ymax * 20) / 20], format: (v) => `${Math.round(v * 100)} %` }}
        series={series}
      />
    </Widget>
  );
}
