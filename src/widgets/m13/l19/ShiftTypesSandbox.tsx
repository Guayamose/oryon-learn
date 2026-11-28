import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  Draggable,
  InfiniteLine,
  FunctionGraph,
  Parametric,
  PointMark,
  Segmented,
  Slider,
  Readout,
  Callout,
  RichText,
  Legend,
  num,
  pct,
  useNarrow,
  type Vec2,
} from '@/widgets/kit';
import { makeGrid, popLogistic, sigmoid, normals, uniforms, lineOf } from './lib';

/*
  Interactivo 1 de m13-l19: tres maneras de cambiar una distribución.
  Modelo explícito (el mismo que describe el pie de figura):
    origen  x ~ N(0, I_2),  P_S(y = 1 | x) = sigmoid(3 (x2 - 0.35 (x1^2 - 1)))   (frontera parabólica, con ruido)
    clasificador h_S: regresión logística LINEAL ajustada a la población de origen (mal especificada a propósito).
  Cambios:
    covariables  x ~ N(m_T, 0.75^2 I), P(y|x) igual (m_T se arrastra);
    etiquetas    p_T(x, y) = p_S(x, y) q_y / p_y (P(x|y) igual; q = P_T(y = 1) con el deslizador);
    concepto     P(x) igual, la parábola gira un ángulo theta alrededor del origen.
  Correcciones: pesos de importancia exactos w(x) = p_T(x)/p_S(x) (ERM logístico ponderado, poblacional) y reajuste de
  priors (sumar log(r_1/r_0) al logit, con r_y = q_T(y)/p_S(y) exactos, que es lo que BBSE estima).
  Todos los errores se integran en una rejilla de paso 0.15 sobre [-4.5, 4.5]^2.
*/

type Mode = 'cov' | 'lab' | 'con';
type Fix = 'none' | 'iw' | 'prior';
const A = 0.35;
const KAPPA = 3;
const ST = 0.75;
const G = makeGrid(4.5, 0.15);
const phi2 = (x1: number, x2: number, m: Vec2, s: number) => Math.exp(-((x1 - m[0]) ** 2 + (x2 - m[1]) ** 2) / (2 * s * s)) / (2 * Math.PI * s * s);
const conceptS = (x1: number, x2: number) => sigmoid(KAPPA * (x2 - A * (x1 * x1 - 1)));
const rot = (x1: number, x2: number, t: number): Vec2 => [Math.cos(t) * x1 + Math.sin(t) * x2, -Math.sin(t) * x1 + Math.cos(t) * x2];
/** concepto girado: se evalúa la parábola en R(-theta) x */
const conceptT = (x1: number, x2: number, t: number) => {
  const [u, v] = rot(x1, x2, t);
  return conceptS(u, v);
};

const pS = new Float64Array(G.n);
const qS = new Float64Array(G.n);
for (let i = 0; i < G.n; i++) {
  pS[i] = phi2(G.x1[i], G.x2[i], [0, 0], 1);
  qS[i] = conceptS(G.x1[i], G.x2[i]);
}
const P1S = (() => {
  let a = 0;
  let b = 0;
  for (let i = 0; i < G.n; i++) {
    a += pS[i] * qS[i];
    b += pS[i];
  }
  return a / b;
})();
const TH_S = popLogistic(G, pS, qS);

const NPTS = 140;
const Z = normals(19, 2 * 2400);
const U = uniforms(23, 2400);

function err01(th: [number, number, number], mass: Float64Array, post: Float64Array): number {
  let e = 0;
  let t = 0;
  for (let i = 0; i < G.n; i++) {
    const h = th[0] + th[1] * G.x1[i] + th[2] * G.x2[i] > 0;
    e += mass[i] * (h ? 1 - post[i] : post[i]);
    t += mass[i];
  }
  return e / t;
}

export default function ShiftTypesSandbox({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const narrow = useNarrow();
  const [mode, setMode] = useState<Mode>('cov');
  const [mT, setMT] = useState<Vec2>([2.2, 0.8]);
  const [q, setQ] = useState(0.15);
  const [thetaDeg, setThetaDeg] = useState(35);
  const [fix, setFix] = useState<Fix>('iw');
  const theta = (thetaDeg * Math.PI) / 180;

  const res = useMemo(() => {
    const pT = new Float64Array(G.n);
    const post = new Float64Array(G.n);
    let r1 = 1;
    let r0 = 1;
    if (mode === 'lab') {
      r1 = q / P1S;
      r0 = (1 - q) / (1 - P1S);
    }
    for (let i = 0; i < G.n; i++) {
      const x1 = G.x1[i];
      const x2 = G.x2[i];
      if (mode === 'cov') {
        pT[i] = phi2(x1, x2, mT, ST);
        post[i] = qS[i];
      } else if (mode === 'lab') {
        const a = r1 * qS[i];
        const b = r0 * (1 - qS[i]);
        pT[i] = pS[i] * (a + b);
        post[i] = a / (a + b);
      } else {
        pT[i] = pS[i];
        post[i] = conceptT(x1, x2, theta);
      }
    }
    // pesos de importancia sobre x: w = p_T / p_S (normalizados para que E_S[w] = 1 en la rejilla)
    let sumS = 0;
    let sumT = 0;
    for (let i = 0; i < G.n; i++) {
      sumS += pS[i];
      sumT += pT[i];
    }
    let m2 = 0;
    const massIW = new Float64Array(G.n);
    for (let i = 0; i < G.n; i++) {
      const w = pT[i] / sumT / (pS[i] / sumS);
      m2 += (pS[i] / sumS) * w * w;
      massIW[i] = pT[i];
    }
    // ERM ponderado: misma regresión logística, con la masa p_S w = p_T y las etiquetas de ORIGEN P_S(y|x)
    const thIW = popLogistic(G, massIW, qS);
    // reajuste de priors con las proporciones de clase verdaderas del destino
    let q1T = 0;
    for (let i = 0; i < G.n; i++) q1T += pT[i] * post[i];
    q1T /= sumT;
    const shift = Math.log(q1T / P1S) - Math.log((1 - q1T) / (1 - P1S));
    const thPrior: [number, number, number] = [TH_S[0] + shift, TH_S[1], TH_S[2]];
    // oráculo: el mejor clasificador lineal con etiquetas de destino, y el error de Bayes en destino
    const thOr = popLogistic(G, pT, post);
    let bayes = 0;
    for (let i = 0; i < G.n; i++) bayes += pT[i] * Math.min(post[i], 1 - post[i]);
    bayes /= sumT;
    return {
      eS: err01(TH_S, pS, qS),
      eT: err01(TH_S, pT, post),
      eIW: err01(thIW, pT, post),
      ePrior: err01(thPrior, pT, post),
      eOr: err01(thOr, pT, post),
      bayes,
      thIW,
      thPrior,
      neffRatio: 1 / m2,
      q1T,
    };
  }, [mode, mT, q, theta]);

  // puntos de destino ilustrativos (forma = clase)
  const pts = useMemo(() => {
    const out: { x: Vec2; y: number }[] = [];
    if (mode === 'cov') {
      for (let i = 0; i < NPTS; i++) {
        const x: Vec2 = [mT[0] + ST * Z[2 * i], mT[1] + ST * Z[2 * i + 1]];
        out.push({ x, y: U[i] < conceptS(x[0], x[1]) ? 1 : 0 });
      }
    } else if (mode === 'con') {
      for (let i = 0; i < NPTS; i++) {
        const x: Vec2 = [Z[2 * i], Z[2 * i + 1]];
        out.push({ x, y: U[i] < conceptT(x[0], x[1], theta) ? 1 : 0 });
      }
    } else {
      // etiquetas: se toman puntos de origen de cada clase en la proporción q (P(x|y) intacto)
      const c1: Vec2[] = [];
      const c0: Vec2[] = [];
      for (let i = 0; i < 2400; i++) {
        const x: Vec2 = [Z[2 * i], Z[2 * i + 1]];
        (U[i] < conceptS(x[0], x[1]) ? c1 : c0).push(x);
      }
      const k1 = Math.round(NPTS * q);
      for (let i = 0; i < k1; i++) out.push({ x: c1[i], y: 1 });
      for (let i = 0; i < NPTS - k1; i++) out.push({ x: c0[i], y: 0 });
    }
    return out.filter((p) => Math.abs(p.x[0]) < 4.4 && Math.abs(p.x[1]) < 4.4);
  }, [mode, mT, q, theta]);

  const lS = lineOf(TH_S);
  const thFix = fix === 'iw' ? res.thIW : fix === 'prior' ? res.thPrior : null;
  const lF = thFix ? lineOf(thFix) : null;
  const fixColor = fix === 'iw' ? 'var(--viz-5)' : 'var(--viz-3)';

  const valid: Record<Mode, string> = {
    cov: (en ? "Covariate shift: $P(y \\mid x)$ stays fixed, so $w(x) = p_T(x)/p_S(x)$ puts more emphasis where target data occur. The prior correction assumes label shift." : 'Cambio de covariables: $P(y \\mid x)$ no cambia, así que los pesos $w(x) = p_T(x)/p_S(x)$ reorientan el ajuste hacia donde vive el destino. Reajustar los priors no tiene base.'),
    lab: (en ? "Label shift: $P(x \\mid y)$ stays fixed, so shift the threshold using $\\log(r_1/r_0)$, which BBSE estimates. Covariate weighting would keep the old $P(y \\mid x)$ even though it has changed." : 'Cambio de etiquetas: $P(x \\mid y)$ no cambia, así que basta mover el umbral con $\\log(r_1/r_0)$ (lo que estima BBSE). Los pesos sobre $x$ reentrenan con un $P(y \\mid x)$ que ya no vale.'),
    con: (en ? "Concept shift: $P(x)$ stays fixed and $P(y \\mid x)$ rotates. Unlabeled inputs alone cannot detect this change or justify a correction." : 'Cambio de concepto: $P(x)$ es idéntico y $P(y \\mid x)$ ha girado. Sin etiquetas de destino ninguna corrección es válida, y mirando solo las entradas ni siquiera se detecta.'),
  };

  const reset = () => {
    setMode('cov');
    setMT([2.2, 0.8]);
    setQ(0.15);
    setThetaDeg(35);
    setFix('iw');
  };
  const R = 4;

  return (
    <Widget locale={locale}
      onReset={reset}
      hint={mode === 'cov' ? (en ? "Drag the orange target center and compare the two lines." : 'Arrastra el centro del destino (naranja) y compara las dos rectas.') : mode === 'lab' ? (en ? "Change the target’s positive class proportion and try both corrections." : 'Mueve la proporción de positivos en destino y prueba las dos correcciones.') : (en ? "Rotate the true target boundary. Does either correction help?" : 'Gira la frontera verdadera del destino: ¿alguna corrección ayuda?')}
      controls={
        <>
          <Segmented
            value={mode}
            options={[
              { value: 'cov', label: (en ? "Covariates" : 'Covariables') },
              { value: 'lab', label: (en ? "Labels" : 'Etiquetas') },
              { value: 'con', label: (en ? "Concept" : 'Concepto') },
            ]}
            onChange={(v) => {
              setMode(v as Mode);
              setFix(v === 'cov' ? 'iw' : v === 'lab' ? 'prior' : 'iw');
            }}
          />
          {mode === 'lab' && <Slider label="$P_T(y = 1)$" value={q} min={0.02} max={0.98} step={0.01} onChange={setQ} format={(v) => num(v, 2)} />}
          {mode === 'con' && <Slider label={en ? "Boundary rotation" : "Giro de la frontera"} value={thetaDeg} min={-90} max={90} step={1} onChange={setThetaDeg} format={(v) => `${num(v, 0)}°`} />}
          <Segmented
            value={fix}
            options={[
              { value: 'none', label: (en ? "Uncorrected" : 'Sin corregir') },
              { value: 'iw', label: (en ? "Weights w(x)" : 'Pesos w(x)') },
              { value: 'prior', label: (en ? "Prior adjustment" : 'Priors') },
            ]}
            onChange={(v) => setFix(v as Fix)}
          />
        </>
      }
      readouts={
        <>
          <Readout label={en ? "Source error of $h_S$" : "Error de $h_S$ en origen"} value={pct(res.eS)} color="var(--viz-1)" />
          <Readout label={en ? "Target error of $h_S$" : "Error de $h_S$ en destino"} value={pct(res.eT)} emphasis={fix === 'none'} />
          <Readout label={en ? "With importance weights" : "Con pesos de importancia"} value={pct(res.eIW)} color="var(--viz-5)" emphasis={fix === 'iw'} />
          <Readout label={en ? "With updated priors" : "Con reajuste de priors"} value={pct(res.ePrior)} color="var(--viz-3)" emphasis={fix === 'prior'} />
          <Readout label={en ? "Best linear fit with target labels" : "Mejor lineal con etiquetas de destino"} value={pct(res.eOr)} />
          <Readout label={en ? "Target Bayes error" : "Error de Bayes en destino"} value={pct(res.bayes)} />
          {mode !== 'con' && <Readout label="$n_{\text{eff}}/n = 1/\mathbb{E}_S[w^2]$" value={num(res.neffRatio, 2)} />}
          <Callout tone={mode === 'con' ? 'warn' : 'info'}>
            <RichText text={valid[mode]} />
          </Callout>
        </>
      }
    >
      <Plot x={[-R, R]} y={[-R, R]} height={narrow ? 340 : 460} grid="major" xStep={1} yStep={1} ticks={!narrow} ariaLabel={en ? "Target data, true boundaries and classifiers" : "Datos de destino, fronteras verdaderas y clasificadores"}>
        {/* densidad de origen: contornos a 1 y 2 desviaciones */}
        {[1, 2].map((r) => (
          <Parametric key={`s${r}`} f={(t) => [r * Math.cos(t), r * Math.sin(t)]} color="var(--viz-1)" width={1.25} opacity={0.55} dashed={r === 2} />
        ))}
        {mode === 'cov' &&
          [1, 2].map((r) => (
            <Parametric key={`t${r}`} f={(t) => [mT[0] + r * ST * Math.cos(t), mT[1] + r * ST * Math.sin(t)]} color="var(--viz-2)" width={1.25} opacity={0.7} dashed={r === 2} />
          ))}
        {/* frontera verdadera de origen y, si gira, la de destino */}
        <FunctionGraph f={(x) => A * (x * x - 1)} color="var(--ink-2)" width={1.5} dashed opacity={0.85} />
        {mode === 'con' && (
          <Parametric
            f={(t) => {
              const u = t;
              const v = A * (u * u - 1);
              // punto (u, v) de la parábola original llevado por R(theta)
              return [Math.cos(theta) * u - Math.sin(theta) * v, Math.sin(theta) * u + Math.cos(theta) * v];
            }}
            t={[-6, 6]}
            color="var(--ink)"
            width={2}
          />
        )}
        {pts.map((p, i) => (
          <PointMark key={i} at={p.x} r={3.2} color="var(--viz-2)" hollow={p.y === 0} />
        ))}
        {lS && <InfiniteLine point={lS.point} direction={lS.direction} color="var(--viz-1)" width={2.5} />}
        {lF && <InfiniteLine point={lF.point} direction={lF.direction} color={fixColor} width={2.5} dashed />}
        {mode === 'cov' && (
          <Draggable
            value={mT}
            onChange={(p) => setMT([Math.max(-3, Math.min(3, p[0])), Math.max(-3, Math.min(3, p[1]))])}
            color="var(--viz-2)"
            r={7}
            name={en ? "target distribution center" : "centro de la distribución de destino"}
          />
        )}
      </Plot>
      <div style={{ marginTop: '0.5rem' }}>
        <Legend
          items={[
            { label: (en ? "source density" : 'densidad de origen'), color: 'var(--viz-1)', kind: 'dash' },
            { label: (en ? "target: filled y = 1, open y = 0" : 'destino: y = 1 relleno, y = 0 hueco'), color: 'var(--viz-2)', kind: 'dot' },
            { label: (en ? "true source boundary" : 'frontera verdadera de origen'), color: 'var(--ink-2)', kind: 'dash' },
            ...(mode === 'con' ? [{ label: (en ? "true target boundary" : 'frontera verdadera de destino'), color: 'var(--ink)', kind: 'line' as const }] : []),
            { label: (en ? "$h_S$ (linear, source fit)" : '$h_S$ (lineal, ajustado en origen)'), color: 'var(--viz-1)', kind: 'line' },
            ...(lF ? [{ label: fix === 'iw' ? (en ? "fit weighted by $w(x)$" : 'ajuste ponderado por $w(x)$') : (en ? "$h_S$ with updated priors" : '$h_S$ con priors reajustados'), color: fixColor, kind: 'dash' as const }] : []),
          ]}
        />
      </div>
    </Widget>
  );
}
