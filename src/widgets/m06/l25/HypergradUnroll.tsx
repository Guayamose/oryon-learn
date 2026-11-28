import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, RichText, useNarrow } from '@/widgets/kit';
import { makeRidge, trueHypergrad, unrollTrace, truncatedLoss, num, sci, ClientOnly } from './lib';

/*
  Interactivo 3 de m06-l25: hipergradiente desenrollado o implícito.
  Pregunta: ¿qué calcula de verdad el hipergradiente que se obtiene derivando a través de K pasos del optimizador?
  Ridge con λ como hiperparámetro: g(w, λ) = ½·media((Xw − y)²) + (λ/2)‖w‖², F(λ) = pérdida de validación en w*(λ).
  Arriba, F(λ) (gris) y el objetivo truncado F_K(λ) = F(w_K(λ)) tras K pasos de GD desde w = 0 (naranja discontinuo),
  con las tangentes: el desenrollado es la pendiente exacta de la curva naranja; el implícito evaluado en w_K
  aproxima la pendiente de la gris. Abajo, error relativo de cada estimador frente a K y el del problema interior.
*/

const R = makeRidge(2);
const X_MIN = -3;
const X_MAX = 0.5;
const ALPHA = 1 / (R.lmaxA + 10 ** X_MAX);
const KMAX = 1000;
const L0 = Math.log10(0.03);
const K0 = 1;
const C_TRUE = 'var(--ink-2)';
const C_UNR = 'var(--viz-2)';
const C_IMP = 'var(--viz-3)';
const C_INNER = 'var(--ink-3)';
const LN10 = Math.log(10);
const Y_LO = 1.6;
const Y_HI = 3.4;
const FLOOR = 1e-13;

type P = [number, number];
const inY = (p: P): P => (p[1] > Y_HI || p[1] < Y_LO ? [p[0], NaN] : p);

const TRUE_CURVE: P[] = Array.from({ length: 141 }, (_, i) => {
  const x = X_MIN + ((X_MAX - X_MIN) * i) / 140;
  return [10 ** x, trueHypergrad(R, 10 ** x).F] as P;
});
const KS: number[] = (() => {
  const out: number[] = [];
  for (let i = 0; i <= 120; i++) {
    const k = Math.round(10 ** ((3 * i) / 120));
    if (!out.length || out[out.length - 1] !== k) out.push(k);
  }
  return out;
})();

export default function HypergradUnroll({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logLam, setLogLam] = useState(L0);
  const [logK, setLogK] = useState(K0);
  const narrow = useNarrow();
  const K = Math.max(1, Math.round(10 ** logK));
  const lam = 10 ** logLam;

  const truth = useMemo(() => trueHypergrad(R, lam), [lam]);
  const trace = useMemo(() => unrollTrace(R, lam, KMAX, ALPHA), [lam]);
  const truncCurve = useMemo(
    () =>
      Array.from({ length: 101 }, (_, i) => {
        const x = X_MIN + ((X_MAX - X_MIN) * i) / 100;
        return inY([10 ** x, truncatedLoss(R, 10 ** x, K, ALPHA)]);
      }),
    [K],
  );

  const hgU = trace.unrolled[K];
  const hgI = trace.implicit[K];
  const FK = trace.F[K];
  const errU = Math.abs(hgU - truth.hg) / Math.abs(truth.hg);
  const errI = Math.abs(hgI - truth.hg) / Math.abs(truth.hg);

  // tangente en el eje log10 λ (pendiente λ ln 10 · dF/dλ por década), muestreada para que se vea recta en escala log
  const tangent = (y0: number, hg: number): P[] => {
    const s = lam * LN10 * hg;
    return Array.from({ length: 11 }, (_, i) => {
      const dx = -0.55 + (1.1 * i) / 10;
      return inY([10 ** (logLam + dx), y0 + s * dx]);
    });
  };

  const top = [
    { name: en ? 'F(λ) with w⋆(λ)' : 'F(λ) con w⋆(λ)', color: C_TRUE, points: TRUE_CURVE },
    { name: `F_K(λ) ${en ? 'after' : 'tras'} K = ${K} ${en ? 'steps' : 'pasos'}`, color: C_UNR, dashed: true, points: truncCurve },
    { name: en ? 'exact tangent' : 'tangente exacta', color: C_TRUE, points: tangent(truth.F, truth.hg) },
    { name: en ? 'unrolled tangent' : 'tangente desenrollada', color: C_UNR, points: FK <= Y_HI ? tangent(FK, hgU) : [] },
    { name: en ? 'implicit tangent at w_K' : 'tangente implícita en w_K', color: C_IMP, dashed: true, points: FK <= Y_HI ? tangent(FK, hgI) : [] },
  ];

  const rel = (v: number) => Math.max(FLOOR, Math.abs(v - truth.hg) / Math.abs(truth.hg));
  const bottom = [
    { name: en ? 'unrolled' : 'desenrollado', color: C_UNR, points: KS.map((k) => [k, rel(trace.unrolled[k])] as P) },
    { name: en ? 'implicit with w_K' : 'implícito con w_K', color: C_IMP, points: KS.map((k) => [k, rel(trace.implicit[k])] as P) },
    { name: en ? 'inner error ‖w_K − w⋆‖/‖w⋆‖' : 'error interior ‖w_K − w⋆‖/‖w⋆‖', color: C_INNER, dashed: true, points: KS.map((k) => [k, Math.max(FLOOR, trace.inner[k])] as P) },
  ];

  const memGB = (K * 1e8 * 4) / 1e9;
  const title = { font: '600 0.78rem var(--font-sans)', color: 'var(--ink-2)', margin: '0 0 0.25rem 0.25rem' } as const;

  return (
    <Widget
      locale={locale}
      layout="bottom"
      onReset={() => {
        setLogLam(L0);
        setLogK(K0);
      }}
      hint={en ? "With $K = 10$ both estimates point opposite to the true one. Increase $K$ and see which converges sooner." : "Con $K = 10$ las dos estimaciones apuntan al lado contrario de la verdadera. Sube $K$ y mira cuál converge antes."}
      controls={
        <>
          <Slider label={en ? "Hyperparameter $\\lambda$" : "Hiperparámetro $\\lambda$"} value={logLam} min={X_MIN} max={X_MAX} step={0.01} onChange={setLogLam} format={(v) => sci(10 ** v, 2)} />
          <Slider label={en ? "Inner steps $K$" : "Pasos interiores $K$"} value={logK} min={0} max={3} step={0.01} onChange={setLogK} format={(v) => String(Math.max(1, Math.round(10 ** v)))} color={C_UNR} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Exact $\\mathrm{d}F/\\mathrm{d}\\lambda$" : "$\\mathrm{d}F/\\mathrm{d}\\lambda$ exacto"} value={num(truth.hg, 4)} color={C_TRUE} emphasis />
          <Readout label={en ? "Unrolled (relative error)" : "Desenrollado (error relativo)"} value={`${num(hgU, 4)} (${sci(errU, 2)})`} color={C_UNR} />
          <Readout label={en ? "Implicit at $\\vb{w}_K$ (relative error)" : "Implícito en $\\vb{w}_K$ (error relativo)"} value={`${num(hgI, 4)} (${sci(errI, 2)})`} color={C_IMP} />
          <Readout label={en ? "Inner problem error" : "Error del problema interior"} value={sci(trace.inner[K], 2)} />
          <Readout label={en ? "Unrolling memory with $d = 10^8$" : "Memoria del desenrollado con $d = 10^8$"} value={`${K} ${en ? 'copies of w' : 'copias de w'}, ${memGB >= 10 ? Math.round(memGB) : num(memGB, 1)} GB`} color={C_UNR} />
          <Readout label={en ? "Implicit memory with CG" : "Memoria del implícito con CG"} value={en ? "about 4 copies, 1.6 GB" : "unas 4 copias, 1.6 GB"} color={C_IMP} />
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.9rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={title}>
            <RichText text={en ? "Validation loss and tangents at selected $\\lambda$" : "Pérdida de validación y tangentes en el $\\lambda$ elegido"} />
          </div>
          <ClientOnly minHeight={narrow ? 300 : 330}>
            <LineChart series={top} x={{ label: 'λ', log: true, domain: [10 ** X_MIN, 10 ** X_MAX] }} y={{ label: en ? 'validation loss' : 'pérdida de validación', domain: [Y_LO, Y_HI] }} height={narrow ? 260 : 290} marker={lam} endDots={false} />
          </ClientOnly>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={title}>
            <RichText text={en ? "Relative hypergradient error versus $K$" : "Error relativo del hipergradiente frente a $K$"} />
          </div>
          <ClientOnly minHeight={narrow ? 300 : 330}>
            <LineChart series={bottom} x={{ label: 'K', log: true, domain: [1, KMAX] }} y={{ label: en ? 'relative error' : 'error relativo', log: true, domain: [FLOOR, 30] }} height={narrow ? 260 : 290} marker={K} endDots={false} />
          </ClientOnly>
        </div>
      </div>
    </Widget>
  );
}
