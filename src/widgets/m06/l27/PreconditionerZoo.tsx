import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Segmented, Readout, Callout, RichText, ControlGroup, LineChart, num, rng, useNarrow } from '@/widgets/kit';
import { type Mat, type ZooId, mul, T as tr, zeros, eigSym, symPow, randOrth, spd, eye, stepCost, useDeferred } from './lib';

/*
  Interactivo 2 de m06-l27: zoológico de precondicionadores.
  Pregunta: ¿cuándo compensa un precondicionador más caro por paso?
  Cuadrática matricial en W ∈ R^{6×8}: L(W) = ½ ⟨E, (1 − δ) G E A + δ G₂ E A₂⟩ con E = W − W*, es decir, hessiana
  (1 − δ) A ⊗ G + δ A₂ ⊗ G₂. A y G tienen espectros geométricos con condición κ_A y κ_G y bases propias aleatorias
  (o los ejes, con «alinear»). δ > 0 rompe la estructura de Kronecker. El error inicial reparte la pérdida por igual
  entre las direcciones propias (lo más difícil para un método de primer orden).
  Cada método se ejecuta con su mejor η (búsqueda en rejilla logarítmica refinada) para el criterio «pasos hasta
  reducir la pérdida 1000 veces», que es la métrica de tiempo hasta objetivo. El coste por paso viene de un modelo de
  FLOPs de una capa d × d con B tokens por lote (lib.ts): el problema pequeño da las iteraciones; el modelo, el precio.
*/

const M = 6;
const N = 8;
const TMAX = 400;
const TARGET = 1e-3;

const OPTS: { id: ZooId; name: string; color: string }[] = [
  { id: 'sgd', name: 'SGD con momentum', color: 'var(--viz-1)' },
  { id: 'adam', name: 'Adam', color: 'var(--viz-2)' },
  { id: 'shampoo', name: 'Shampoo', color: 'var(--viz-3)' },
  { id: 'soap', name: 'SOAP', color: 'var(--viz-5)' },
  { id: 'muon', name: 'Muon', color: 'var(--viz-7)' },
];

interface Problem {
  G: Mat;
  A: Mat;
  G2: Mat;
  A2: Mat;
  delta: number;
  init: Mat;
}

function makeProblem(kA: number, kG: number, delta: number, aligned: boolean): Problem {
  const QA = aligned ? eye(N) : randOrth(N, 3);
  const QG = aligned ? eye(M) : randOrth(M, 4);
  const A = spd(N, kA, QA);
  const G = spd(M, kG, QG);
  const A2 = spd(N, kA, randOrth(N, 5));
  const G2 = spd(M, kG, randOrth(M, 6));
  // error inicial: componente (i, j) en la base propia ∝ 1/√(λ_G,i λ_A,j), con signos aleatorios
  const r = rng(7);
  const lamA = Array.from({ length: N }, (_, j) => Math.pow(kA, -j / (N - 1)));
  const lamG = Array.from({ length: M }, (_, i) => Math.pow(kG, -i / (M - 1)));
  const C = lamG.map((lg) => lamA.map((la) => (r.uniform() < 0.5 ? -1 : 1) / Math.sqrt(lg * la)));
  const init = mul(mul(QG, C), tr(QA));
  return { G, A, G2, A2, delta, init };
}

const gradOf = (p: Problem, E: Mat): Mat => {
  const g1 = mul(mul(p.G, E), p.A);
  if (p.delta === 0) return g1;
  const g2 = mul(mul(p.G2, E), p.A2);
  return g1.map((r, i) => r.map((v, j) => (1 - p.delta) * v + p.delta * g2[i][j]));
};
const lossOf = (p: Problem, E: Mat, g?: Mat) => {
  const gg = g ?? gradOf(p, E);
  let s = 0;
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) s += E[i][j] * gg[i][j];
  return 0.5 * s;
};

/** Ortogonalización aproximada de Muon: 5 iteraciones de Newton-Schulz quíntica (coeficientes de K. Jordan). */
function newtonSchulz(Gm: Mat): Mat {
  let nrm = 0;
  for (const r of Gm) for (const v of r) nrm += v * v;
  nrm = Math.sqrt(nrm) + 1e-12;
  let X = Gm.map((r) => r.map((v) => v / nrm));
  for (let it = 0; it < 5; it++) {
    const Am = mul(X, tr(X));
    const A2 = mul(Am, Am);
    const B = Am.map((r, i) => r.map((v, j) => -4.775 * v + 2.0315 * A2[i][j]));
    const BX = mul(B, X);
    X = X.map((r, i) => r.map((v, j) => 3.4445 * v + BX[i][j]));
  }
  return X;
}

interface RunResult {
  steps: number | null;
  hist: number[];
}

function run(p: Problem, id: ZooId, eta: number, sigma: number, k: number, record: boolean): RunResult {
  const r = rng(11);
  const W = p.init.map((row) => row.slice());
  const g0 = gradOf(p, W);
  const L0 = lossOf(p, W, g0);
  let Mo = zeros(M, N);
  let V = zeros(M, N);
  let Ls = zeros(M, M);
  let Rs = zeros(N, N);
  let PL = eye(M);
  let PR = eye(N);
  let QL = eye(M);
  let QR = eye(N);
  const hist = [1];
  const b1 = 0.9;
  const b2 = 0.99;
  for (let t = 1; t <= TMAX; t++) {
    const g = gradOf(p, W);
    if (sigma > 0) for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) g[i][j] += sigma * r.normal();
    let U: Mat;
    if (id === 'sgd') {
      Mo = Mo.map((row, i) => row.map((v, j) => b1 * v + g[i][j]));
      U = Mo;
    } else if (id === 'adam') {
      Mo = Mo.map((row, i) => row.map((v, j) => b1 * v + (1 - b1) * g[i][j]));
      V = V.map((row, i) => row.map((v, j) => b2 * v + (1 - b2) * g[i][j] * g[i][j]));
      const c1 = 1 - Math.pow(b1, t);
      const c2 = 1 - Math.pow(b2, t);
      U = Mo.map((row, i) => row.map((v, j) => v / c1 / (Math.sqrt(V[i][j] / c2) + 1e-8)));
    } else if (id === 'muon') {
      Mo = Mo.map((row, i) => row.map((v, j) => b1 * v + g[i][j]));
      U = newtonSchulz(Mo);
    } else {
      const ggT = mul(g, tr(g));
      const gTg = mul(tr(g), g);
      Ls = Ls.map((row, i) => row.map((v, j) => b2 * v + (1 - b2) * ggT[i][j]));
      Rs = Rs.map((row, i) => row.map((v, j) => b2 * v + (1 - b2) * gTg[i][j]));
      Mo = Mo.map((row, i) => row.map((v, j) => b1 * v + (1 - b1) * g[i][j]));
      const c1 = 1 - Math.pow(b1, t);
      const c2 = 1 - Math.pow(b2, t);
      // raíces o bases propias: en los pasos potencia de 2 (arranque) y cada k pasos
      if ((t & (t - 1)) === 0 || t % k === 0) {
        if (id === 'shampoo') {
          PL = symPow(Ls.map((row) => row.map((v) => v / c2)), -0.25, 1e-4);
          PR = symPow(Rs.map((row) => row.map((v) => v / c2)), -0.25, 1e-4);
        } else {
          QL = eigSym(Ls).V;
          QR = eigSym(Rs).V;
        }
      }
      if (id === 'shampoo') {
        U = mul(mul(PL, Mo.map((row) => row.map((v) => v / c1))), PR);
      } else {
        const gp = mul(mul(tr(QL), g), QR);
        V = V.map((row, i) => row.map((v, j) => b2 * v + (1 - b2) * gp[i][j] * gp[i][j]));
        const mp = mul(mul(tr(QL), Mo), QR);
        const np_ = mp.map((row, i) => row.map((v, j) => v / c1 / (Math.sqrt(V[i][j] / c2) + 1e-8)));
        U = mul(mul(QL, np_), tr(QR));
      }
    }
    for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) W[i][j] -= eta * U[i][j];
    const l = lossOf(p, W) / L0;
    if (!Number.isFinite(l) || l > 1e3) return { steps: null, hist: record ? hist : [] };
    if (record) hist.push(l);
    if (l < TARGET) return { steps: t, hist };
  }
  return { steps: null, hist };
}

interface Tuned {
  eta: number;
  steps: number | null;
  hist: number[];
}

/** Rejilla logarítmica de medio orden de magnitud y dos refinamientos alrededor del mejor η. */
function tune(p: Problem, id: ZooId, sigma: number, k: number): Tuned {
  let best = { le: -1, steps: Infinity };
  const tryLe = (le: number) => {
    const s = run(p, id, Math.pow(10, le), sigma, k, false).steps;
    if (s !== null && s < best.steps) best = { le, steps: s };
  };
  for (let le = -3; le <= 1.75; le += 0.5) tryLe(le);
  if (Number.isFinite(best.steps)) {
    const c = best.le;
    for (const d of [-0.25, 0.25]) tryLe(c + d);
    const c2 = best.le;
    for (const d of [-0.125, 0.125]) tryLe(c2 + d);
  } else {
    // nadie llega: elegimos el η con menor pérdida final
    let bf = Infinity;
    for (let le = -3; le <= 1.75; le += 0.5) {
      const h = run(p, id, Math.pow(10, le), sigma, k, true).hist;
      const f = h.length > TMAX ? h[h.length - 1] : Infinity;
      if (f < bf) {
        bf = f;
        best = { le, steps: Infinity };
      }
    }
  }
  const eta = Math.pow(10, best.le);
  const res = run(p, id, eta, sigma, k, true);
  return { eta, steps: res.steps, hist: res.hist };
}

type Axis = 'iter' | 'cost';

export default function PreconditionerZoo({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [lkA, setLkA] = useState(2);
  const [lkG, setLkG] = useState(2);
  const [delta, setDelta] = useState(0);
  const [aligned, setAligned] = useState(false);
  const [sigma, setSigma] = useState(0);
  const [k, setK] = useState(10);
  const [ld, setLd] = useState(12);
  const [lB, setLB] = useState(14);
  const [axis, setAxis] = useState<Axis>('iter');
  const [shown, setShown] = useState<Record<ZooId, boolean>>({ sgd: true, adam: true, shampoo: true, soap: true, muon: true });
  const narrow = useNarrow();

  const prob = useMemo(() => makeProblem(Math.pow(10, lkA), Math.pow(10, lkG), delta, aligned), [lkA, lkG, delta, aligned]);
  const results = useDeferred(() => {
    const out = {} as Record<ZooId, Tuned>;
    for (const o of OPTS) out[o.id] = tune(prob, o.id, sigma, k);
    return out;
  }, [prob, sigma, k]);

  const d = Math.pow(2, ld);
  const B = Math.pow(2, lB);
  const cost = (id: ZooId) => stepCost(id, d, B, k);

  const reset = () => {
    setLkA(2);
    setLkG(2);
    setDelta(0);
    setAligned(false);
    setSigma(0);
    setK(10);
    setLd(12);
    setLB(14);
    setAxis('iter');
    setShown({ sgd: true, adam: true, shampoo: true, soap: true, muon: true });
  };

  const visible = OPTS.filter((o) => shown[o.id]);
  const series =
    results === null
      ? []
      : visible.map((o) => {
          const c = axis === 'cost' ? cost(o.id) : 1;
          return {
            name: o.name,
            color: o.color,
            points: results[o.id].hist.map((v, t) => [t * c, Math.max(v, 1e-6)] as [number, number]),
          };
        });
  const xMax = results === null ? TMAX : Math.max(10, ...visible.map((o) => (results[o.id].hist.length - 1) * (axis === 'cost' ? cost(o.id) : 1)));

  const total = (id: ZooId) => (results && results[id].steps !== null ? results[id].steps! * cost(id) : Infinity);
  const ranked = results ? [...visible].filter((o) => results[o.id].steps !== null) : [];
  const byIter = [...ranked].sort((a, b) => results![a.id].steps! - results![b.id].steps!);
  const byCost = [...ranked].sort((a, b) => total(a.id) - total(b.id));

  let status: { tone: 'info' | 'good' | 'warn'; text: string } = { tone: 'info', text: (en ? "Calculating…" : 'Calculando…') };
  if (results) {
    if (!ranked.length) status = { tone: 'warn', text: (en ? "No method reduces the loss 1000-fold in 400 steps: lower the noise or condition number." : 'Ningún método llega a reducir la pérdida 1000 veces en 400 pasos: baja el ruido o la condición.') };
    else if (byIter[0].id !== byCost[0].id)
      status = {
        tone: 'warn',
        text: (en ? `By iterations the winner is ${byIter[0].name}; by total cost, ${byCost[0].name}. With $d = ${d}$ y $B = ${B}$ tokens, one step of ${byIter[0].name} costs $\\times${num(cost(byIter[0].id), 2)}$ one AdamW step. Increase $B$ to amortize the preconditioner.` : `Por iteraciones gana ${byIter[0].name}; por coste total, ${byCost[0].name}. Con $d = ${d}$ y $B = ${B}$ tokens, un paso de ${byIter[0].name} cuesta $\\times${num(cost(byIter[0].id), 2)}$ uno de AdamW. Sube $B$ para amortizar el precondicionador.`),
      };
    else if (aligned && Math.max(lkA, lkG) > 0.5)
      status = { tone: 'good', text: (en ? "With eigenbases aligned to the axes, Adam’s diagonal already sees the curvature: Adam and SOAP (Adam in Shampoo’s eigenbasis) match." : 'Con las bases propias alineadas con los ejes, la diagonal de Adam ya ve la curvatura: Adam y SOAP (Adam en la base propia de Shampoo) se igualan.') };
    else if (Math.max(lkA, lkG) > 1.2 && !aligned)
      status = { tone: 'good', text: (en ? `Rotated Kronecker curvature: per-side preconditioners win by iterations and, with this batch, also by cost (${byCost[0].name}). Muon equalizes gradient singular values but does not see curvature.` : `Curvatura de Kronecker girada: los precondicionadores por lado ganan por iteraciones y, con este lote, también por coste (${byCost[0].name}). Muon iguala los valores singulares del gradiente, pero no ve la curvatura.`) };
    else status = { tone: 'info', text: (en ? `Winner: ${byIter[0].name}. With good conditioning, the preconditioner has nothing to correct and the difference is small.` : `Gana ${byIter[0].name}. Con buena condición, el precondicionador no tiene nada que corregir y la diferencia es pequeña.`) };
  }

  return (
    <Widget
      locale={locale}
      onReset={reset}
      hint={en ? "Increase the condition number of each side, align the bases with the axes or break the Kronecker structure with $\\delta$. Then switch to “Cost” and change batch $B$." : String.raw`Aumenta la condición de cada lado, alinea las bases con los ejes o rompe la estructura de Kronecker con $\delta$. Después cambia a «Coste» y mueve el lote $B$.`}
      controls={
        <>
          <ControlGroup title={en ? "Curvature" : "Curvatura"}>
            <Slider label={en ? "Input-side condition number $\\kappa_A$" : String.raw`Condición del lado de entrada $\kappa_A$`} value={lkA} min={0} max={2.5} step={0.05} onChange={setLkA} format={(v) => num(Math.pow(10, v), 0)} />
            <Slider label={en ? "Output-side condition number $\\kappa_G$" : String.raw`Condición del lado de salida $\kappa_G$`} value={lkG} min={0} max={2.5} step={0.05} onChange={setLkG} format={(v) => num(Math.pow(10, v), 0)} />
            <Slider label={en ? "Non-Kronecker component $\\delta$" : String.raw`Parte no Kronecker $\delta$`} value={delta} min={0} max={0.6} step={0.02} onChange={setDelta} format={(v) => num(v, 2)} />
            <Slider label={en ? "Gradient noise $\\sigma$" : String.raw`Ruido del gradiente $\sigma$`} value={sigma} min={0} max={0.006} step={0.0005} onChange={setSigma} format={(v) => num(v, 4)} />
            <Toggle label={en ? "Eigenbases aligned with the axes" : "Bases propias alineadas con los ejes"} checked={aligned} onChange={setAligned} />
          </ControlGroup>
          <ControlGroup title={en ? "Cost per step" : "Coste por paso"}>
            <Slider label={en ? "Roots or bases every $k$ steps" : "Raíces o bases cada $k$ pasos"} value={k} min={1} max={100} step={1} onChange={setK} format={(v) => String(v)} />
            <Slider label={en ? "Layer width $d$" : "Anchura de la capa $d$"} value={ld} min={8} max={14} step={1} onChange={setLd} format={(v) => String(Math.pow(2, v))} />
            <Slider label={en ? "Tokens per batch $B$" : "Tokens por lote $B$"} value={lB} min={9} max={21} step={1} onChange={setLB} format={(v) => (v >= 10 ? `${Math.pow(2, v - 10)} k` : String(Math.pow(2, v)))} />
          </ControlGroup>
          <Segmented<Axis> label={en ? "Horizontal axis" : "Eje horizontal"} value={axis} onChange={setAxis} options={[{ value: 'iter', label: (en ? "Iterations" : 'Iteraciones') }, { value: 'cost', label: (en ? "Cost" : 'Coste') }]} />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem 0.9rem' }}>
            {OPTS.map((o) => (
              <Toggle key={o.id} label={o.name} checked={shown[o.id]} color={o.color} onChange={(c) => setShown((s) => ({ ...s, [o.id]: c }))} />
            ))}
          </div>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Winner by iterations" : "Gana por iteraciones"} value={byIter.length ? byIter[0].name : '…'} />
          <Readout label={en ? "Winner by total cost" : "Gana por coste total"} value={byCost.length ? byCost[0].name : '…'} emphasis />
          <Callout tone={status.tone}>
            <RichText text={status.text} />
          </Callout>
        </>
      }
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-2)', marginBottom: 2 }}>
          <RichText text={axis === 'iter' ? (en ? "Relative loss $L_t / L_0$ with the best $\\eta$ for each method; target $10^{-3}$" : 'Pérdida relativa $L_t / L_0$ con el mejor $\\eta$ de cada método; objetivo $10^{-3}$') : (en ? "The same loss versus cumulative cost, in equivalent AdamW steps" : 'La misma pérdida frente al coste acumulado, en pasos de AdamW equivalentes')} />
        </div>
        {results === null ? (
          <div style={{ height: 300, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontSize: '0.85rem' }}>{en ? "Tuning each method’s rate…" : "Ajustando la tasa de cada método…"}</div>
        ) : (
          <LineChart height={330} series={series} x={{ label: axis === 'iter' ? (en ? "iteration" : 'iteración') : (en ? "cost (AdamW steps)" : 'coste (pasos de AdamW)'), domain: [0, Math.ceil(xMax * 1.02)] }} y={{ log: true, domain: [1e-4, 3] }} />
        )}
      </div>
      <div style={{ marginTop: '0.75rem', border: '1px solid var(--line)', borderRadius: 'var(--r-md)', overflow: 'hidden', font: '0.8rem var(--font-sans)' }}>
        {[[(en ? "Method" : 'Método'), narrow ? 'η' : (en ? "Best η" : 'Mejor η'), (en ? "Steps" : 'Pasos'), narrow ? (en ? "Cost" : 'Coste') : (en ? "Per step" : 'Por paso'), 'Total'], ...visible.map((o) => {
          const r = results?.[o.id];
          const nm = o.id === 'sgd' ? 'SGD+m' : o.name;
          if (!r) return [nm, '…', '…', '…', '…'];
          return [nm,num(r.eta, r.eta < 0.1 ? 4 : 2), r.steps === null ? (en ? "not reached" : 'no llega') : String(r.steps), `×${num(cost(o.id), 2)}`, r.steps === null ? '−' : num(r.steps * cost(o.id), 0)];
        })].map((row, i) => {
          const o = i > 0 ? visible[i - 1] : null;
          const best = o && byCost.length && byCost[0].id === o.id;
          return (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) repeat(4, minmax(0, 1fr))', borderTop: i ? '1px solid var(--line)' : 'none', background: i ? (best ? 'var(--accent-softer)' : 'transparent') : 'var(--surface-2)', color: i ? 'var(--ink)' : 'var(--ink-2)', fontWeight: i ? 400 : 600 }}>
              {row.map((c, j) => (
                <div key={j} style={{ padding: '0.3rem 0.5rem', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', textAlign: j ? 'right' : 'left', display: 'flex', alignItems: 'center', justifyContent: j ? 'flex-end' : 'flex-start', gap: 6 }}>
                  {j === 0 && o && <span style={{ width: 10, height: 10, borderRadius: 2, background: o.color, flex: 'none' }} />}
                  {c}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </Widget>
  );
}
