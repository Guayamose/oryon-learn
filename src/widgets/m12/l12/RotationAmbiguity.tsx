import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Button, Readout, Legend, Callout, RichText, Plot, PointMark, Parametric, Label, Segment, rng } from '@/widgets/kit';
import { ChartFrame, pathOf, useChart } from './chart';
import { addM, diagM, emFactorAnalysis, fx, gaussLL, matMulM, num, panelTitle, r2, sampleCov, transposeM, useNarrow, type Mat } from './lib';

/*
  Interactivo 3 de m12-l12: rotaciones invisibles para la verosimilitud.
  Modelo explícito: p = 8 variables, k = 2 factores, estructura simple (X1 a X4 cargan sobre un factor y X5 a X8 sobre otro, con cargas cruzadas pequeñas).
  Se simulan n = 400 observaciones con rng(31); la solución de máxima verosimilitud W_EM sale de EM de verdad (arranque aleatorio con rng(5)) sobre
  la covarianza muestral S, y es una rotación cualquiera de la estructura simple. El deslizador aplica W_θ = W_EM R(θ).
  Log-verosimilitud: ℓ(θ) = -n/2 [p log 2π + log|C| + tr(C⁻¹ S)] con C = W_θ W_θᵀ + Ψ, recalculada para cada θ.
  Criterio varimax (crudo): V(W) = Σ_f [ (1/p) Σ_j w_jf⁴ - ((1/p) Σ_j w_jf²)² ].
*/

const P = 8;
const K = 2;
const N = 400;
const W_TRUE: Mat = [
  [0.85, 0.1],
  [0.8, 0.05],
  [0.75, -0.1],
  [0.7, 0.15],
  [0.05, 0.8],
  [-0.1, 0.75],
  [0.1, 0.7],
  [0.15, 0.65],
];
const PSI_TRUE = W_TRUE.map((r) => 1 - r[0] * r[0] - r[1] * r[1]);

const gen = rng(31);
const DATA: number[][] = Array.from({ length: N }, () => {
  const z = [gen.normal(), gen.normal()];
  return W_TRUE.map((w, j) => w[0] * z[0] + w[1] * z[1] + Math.sqrt(PSI_TRUE[j]) * gen.normal());
});
const { S } = sampleCov(DATA);

const FIT = (() => {
  const g = rng(5);
  const W0: Mat = Array.from({ length: P }, () => [g.normal(0, 0.5), g.normal(0, 0.5)]);
  const em = emFactorAnalysis(S, K, W0, new Array(P).fill(0.5), 600);
  // fija el signo de cada columna para que la suma sea positiva (cosmético)
  const W = em.W.map((r) => r.slice());
  for (let f = 0; f < K; f++) {
    const sum = W.reduce((s, r) => s + r[f], 0);
    if (sum < 0) for (const r of W) r[f] = -r[f];
  }
  return { W, psi: em.psi };
})();

const rotate = (W: Mat, deg: number): Mat => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return W.map((r) => [r[0] * c + r[1] * s, -r[0] * s + r[1] * c]);
};
const varimax = (W: Mat) => {
  let tot = 0;
  for (let f = 0; f < K; f++) {
    let m2 = 0;
    let m4 = 0;
    for (const r of W) {
      m2 += (r[f] * r[f]) / P;
      m4 += Math.pow(r[f], 4) / P;
    }
    tot += m4 - m2 * m2;
  }
  return tot;
};
const logLik = (W: Mat) => {
  const C = addM(matMulM(W, transposeM(W)), diagM(FIT.psi));
  return N * gaussLL(C, S) - 0.5 * N * P * Math.log(2 * Math.PI);
};

const ANGLES = Array.from({ length: 181 }, (_, i) => -90 + i);
const norm = (d: number) => ((((d + 45) % 90) + 90) % 90) - 45; // lleva un ángulo al intervalo [-45, 45)

export default function RotationAmbiguity({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [theta, setTheta] = useState(0);
  const narrow = useNarrow();

  const sweep = useMemo(() => ANGLES.map((a) => ({ a, v: varimax(rotate(FIT.W, a)), l: logLik(rotate(FIT.W, a)) })), []);
  const best = useMemo(() => {
    let b = ANGLES[0];
    let vb = -Infinity;
    for (let a = -45; a <= 45; a += 0.05) {
      const v = varimax(rotate(FIT.W, a));
      if (v > vb) {
        vb = v;
        b = a;
      }
    }
    return { a: Math.round(b * 10) / 10, v: vb };
  }, []);
  const l0 = sweep[90].l;
  const dev = Math.max(...sweep.map((s) => Math.abs(s.l - l0)));

  const Wt = useMemo(() => rotate(FIT.W, theta), [theta]);
  const V = varimax(Wt);
  const L = logLik(Wt);
  const cross = Wt.filter((r) => Math.abs(r[0]) > 0.3 && Math.abs(r[1]) > 0.3).length;
  const maxV = Math.max(...sweep.map((s) => s.v));
  const atBest = Math.abs(norm(theta - best.a)) < 1.5;

  const lim = 1.15;
  const c2 = useChart([0, 8.6], [-1, 1], 200, { l: 34, r: 8, t: 8, b: 26 });
  const bw = Math.max(5, Math.min(13, (c2.W - 50) / 8 / 2.4));
  const c3 = useChart([-90, 90], [0, maxV * 1.12], 158, { l: 44, r: 10, t: 8, b: 34 });
  const lmid = l0;
  const c4 = useChart([-90, 90], [lmid - 1, lmid + 1], 128, { l: 52, r: 10, t: 8, b: 34 });

  const ring = (th: number): [number, number] => [r2(Math.cos(th)), r2(Math.sin(th))];

  return (
    <Widget locale={locale}
      onReset={() => setTheta(0)}
      hint={en ? "Rotate the loadings. The two factors and their interpretations change, but their log-likelihood is identical. The varimax criterion distinguishes the solutions and reaches a maximum every 90°." : "Gira las cargas. Los dos factores cambian, y con ellos todo lo que podrías interpretar, pero la log-verosimilitud no se mueve: ninguna verosimilitud distingue estas soluciones. El criterio varimax sí, y tiene máximos cada 90°."}
      controls={
        <>
          <Slider label={en ? "Rotation angle $\\theta$" : "Ángulo de rotación $\\theta$"} value={theta} min={-90} max={90} step={0.5} onChange={setTheta} format={(v) => `${num(v, 1)}°`} color="var(--viz-5)" />
          <Button onClick={() => setTheta(best.a)} variant="primary">
            {en ? 'Apply varimax' : 'Aplicar varimax'}
          </Button>
          <Button onClick={() => setTheta(0)}>{en ? 'EM solution (θ = 0)' : 'Solución de EM (θ = 0)'}</Button>
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Log-likelihood $\\ell(\\mathbf{W}_\\theta, \\boldsymbol\\Psi)$" : "Log-verosimilitud $\\ell(\\mathbf{W}_\\theta, \\boldsymbol\\Psi)$"} value={fx(L, 6)} tex emphasis />
          <Readout label={en ? "Largest deviation in $\\ell$ across the 181 angles" : "Mayor desviación de $\\ell$ en los 181 ángulos"} value={dev.toExponential(1)} />
          <Readout label={en ? "Varimax criterion $V(\\mathbf{W}_\\theta)$" : "Criterio varimax $V(\\mathbf{W}_\\theta)$"} value={fx(V, 4)} tex color="var(--viz-5)" />
          <Readout label={en ? "Maximum of $V$" : "Máximo de $V$"} value={fx(maxV, 4)} />
          <Readout label={en ? "Variables with a loading above 0.3 on both factors" : "Variables con carga mayor que 0.3 en los dos factores"} value={String(cross)} />
          <Callout tone={atBest ? 'good' : 'info'}>
            <RichText
              text={
                atBest
                  ?  (en ? `At $\\theta = ${num(theta, 1)}^\\circ$, nearly every variable loads strongly on one factor and weakly on the other: ${cross === 0 ? 'no variables load on both' : `only ${cross} variable(s) load on both`}. Each group aligns with an axis, revealing the structure used to simulate the data. The likelihood is the same as at any other angle.` : `Con $\\theta = ${num(theta, 1)}^\\circ$ las cargas son casi todas grandes en un factor y pequeñas en el otro: ${cross === 0 ? 'ninguna variable carga en los dos' : `solo ${cross} variable(s) cargan en los dos`}. La estructura con la que se simularon los datos se lee a simple vista (cada grupo, alineado con un eje), y la verosimilitud es la misma que en cualquier otro ángulo.`)
                  :  (en ? `The rotation fits the data as well as any other (same $\\ell$), but ${cross} variable(s) load on both factors, obscuring the structure. Click “Apply varimax”.` : `Esta rotación es tan buena como cualquier otra para los datos (misma $\\ell$), pero ${cross} variable(s) cargan a la vez en los dos factores y la lectura es confusa. Pulsa «Aplicar varimax».`)
              }
            />
          </Callout>
        </>
      }
    >
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'minmax(0, 0.9fr) minmax(0, 1.1fr)', gap: '0.9rem', alignItems: 'start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>
            <RichText text={en ? "Loading plane with each variable at $(w_{j1}, w_{j2})$" : "Plano de cargas: cada variable es el punto $(w_{j1}, w_{j2})$"} />
          </div>
          <Plot x={[-lim, lim]} y={[-lim, lim]} grid axes ticks={false} margin={{ top: 4, bottom: 4, left: 4, right: 4 }} ariaLabel={en ? "Loading plane for all eight variables on both factors" : "Plano de cargas de las ocho variables sobre los dos factores"}>
            <Parametric f={(th) => ring(th)} color="var(--ink-3)" width={1.2} dashed />
            {Wt.map((r, j) => (
              <Segment key={`s${j}`} from={[0, 0]} to={[r2(r[0]), r2(r[1])]} color={j < 4 ? 'var(--viz-2)' : 'var(--viz-3)'} width={1.3} />
            ))}
            {Wt.map((r, j) => (
              <PointMark key={j} at={[r2(r[0]), r2(r[1])]} color={j < 4 ? 'var(--viz-2)' : 'var(--viz-3)'} r={5} />
            ))}
            <Label at={[1.1, -0.12]} tex="F_1" color="var(--ink-2)" />
            <Label at={[0.06, 1.08]} tex="F_2" color="var(--ink-2)" />
          </Plot>
          <Legend
            items={[
              { label: (en ? "X1 to X4 (load on the same factor in the simulation)" : 'X1 a X4 (cargan sobre un mismo factor en la simulación)'), color: 'var(--viz-2)', kind: 'dot' },
              { label: (en ? "X5 to X8 (load on the other factor)" : 'X5 a X8 (cargan sobre el otro)'), color: 'var(--viz-3)', kind: 'dot' },
            ]}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={panelTitle}>{en ? 'Loadings by variable and factor' : 'Cargas por variable en cada factor'}</div>
          <ChartFrame c={c2} xTicks={[1, 2, 3, 4, 5, 6, 7, 8]} yTicks={[-1, -0.5, 0, 0.5, 1]} ariaLabel={en ? "Loadings of each variable on both factors" : "Cargas de cada variable en los dos factores"}>
            {Wt.map((r, j) =>
              [0, 1].map((f) => (
                <rect key={`${j}${f}`} x={r2(c2.sx(j + 1) + (f === 0 ? -bw : 0))} y={r2(Math.min(c2.sy(r[f]), c2.sy(0)))} width={r2(bw)} height={r2(Math.abs(c2.sy(0) - c2.sy(r[f])))} fill={f === 0 ? 'var(--viz-2)' : 'var(--viz-3)'} />
              )),
            )}
            <line x1={c2.sx(0.5)} x2={c2.sx(8.6)} y1={c2.sy(0)} y2={c2.sy(0)} stroke="var(--viz-axis)" strokeWidth={1.25} />
          </ChartFrame>
          <Legend
            items={[
              { label: 'factor 1', color: 'var(--viz-2)' },
              { label: 'factor 2', color: 'var(--viz-3)' },
            ]}
          />
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? "Varimax criterion $V(\\theta)$ with a 90° period" : "Criterio varimax $V(\\theta)$: periodo de 90°"} />
          </div>
          <ChartFrame c={c3} xTicks={[-90, -45, 0, 45, 90]} ariaLabel={en ? "Varimax criterion versus rotation angle" : "Criterio varimax en función del ángulo de rotación"} xLabel={en ? "θ (degrees)" : "θ (grados)"}>
            <path d={pathOf(sweep.map((s) => [s.a, s.v] as [number, number]), c3.sx, c3.sy)} fill="none" stroke="var(--viz-5)" strokeWidth={2.2} />
            <line x1={c3.sx(theta)} x2={c3.sx(theta)} y1={c3.sy(0)} y2={c3.sy(maxV * 1.12)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 3" />
            <circle cx={c3.sx(theta)} cy={c3.sy(V)} r={4.5} fill="var(--viz-5)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
          <div style={{ ...panelTitle, marginTop: '0.5rem' }}>
            <RichText text={en ? "Log-likelihood $\\ell(\\theta)$ in a window of ±1 around its value" : "Log-verosimilitud $\\ell(\\theta)$ en una ventana de ±1 alrededor de su valor"} />
          </div>
          <ChartFrame c={c4} xTicks={[-90, -45, 0, 45, 90]} yTicks={[lmid - 1, lmid, lmid + 1].map((v) => Math.round(v * 10) / 10)} ariaLabel={en ? "Constant log-likelihood across rotation angles" : "Log-verosimilitud en función del ángulo de rotación: constante"} xLabel={en ? "θ (degrees)" : "θ (grados)"}>
            <path d={pathOf(sweep.map((s) => [s.a, s.l] as [number, number]), c4.sx, c4.sy)} fill="none" stroke="var(--viz-1)" strokeWidth={2.2} />
            <line x1={c4.sx(theta)} x2={c4.sx(theta)} y1={c4.sy(lmid - 1)} y2={c4.sy(lmid + 1)} stroke="var(--ink-3)" strokeWidth={1.2} strokeDasharray="4 3" />
            <circle cx={c4.sx(theta)} cy={c4.sy(L)} r={4.5} fill="var(--viz-1)" stroke="var(--viz-surface)" strokeWidth={1.5} />
          </ChartFrame>
        </div>
      </div>
    </Widget>
  );
}
