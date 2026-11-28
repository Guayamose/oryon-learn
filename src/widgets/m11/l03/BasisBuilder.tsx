import { useMemo, useState } from 'react';
import { Widget, Plot, FunctionGraph, PointMark, Slider, Segmented, Toggle, Readout, Legend, Callout, RichText, useNarrow, num, ROLE } from '@/widgets/kit';
import { lstsq, cond, dot, mse, sample, sci } from './lib';
import { PlotRect, PlotText } from './ui';

/*
  Interactivo 3 de m11-l03: construye la función con bases.
  Pregunta: ¿qué cambia al elegir una base u otra para el mapa φ, y qué pasa fuera del rango de los datos?
  Modelo explícito: 50 puntos x ~ U(0, 1), y = g(x) + 0.1 ε con g(x) = sin(2πx) + 0.8 exp(−(x − 0.7)² / (2 · 0.05²)).
  Para cada base se resuelve min ‖Φw − y‖² (SVD, norma mínima si hay columnas redundantes) y se dibujan los términos
  w_j φ_j(x) y su suma. Las cuatro bases se definen abajo y en el texto de la lección.
*/

const SIGMA = 0.1;
const N = 50;
const g = (x: number) => Math.sin(2 * Math.PI * x) + 0.8 * Math.exp(-((x - 0.7) ** 2) / (2 * 0.05 ** 2));
// colores de los términos: ni el azul de los datos ni el magenta de la suma
const TERM_COLORS = ['var(--viz-3)', 'var(--viz-2)', 'var(--viz-7)', 'var(--viz-4)'];
const XL = -0.35;
const XR = 1.35;

type Kind = 'mono' | 'rbf' | 'step' | 'hinge';
const KINDS: Record<Kind, string> = { mono: 'Monomios', rbf: 'Gaussianas', step: 'Escalones', hinge: 'Lineales a trozos' };

/** Las K funciones base de cada familia, como funciones de x. */
function basis(kind: Kind, K: number): ((x: number) => number)[] {
  if (kind === 'mono') return Array.from({ length: K }, (_, j) => (x: number) => x ** j);
  if (kind === 'rbf') {
    const m = K - 1;
    const s = 1 / m;
    return [() => 1, ...Array.from({ length: m }, (_, j) => (x: number) => Math.exp(-((x - (j + 0.5) / m) ** 2) / (2 * s * s)))];
  }
  if (kind === 'step') {
    // K tramos de igual anchura en [0, 1]; el primero y el último se prolongan hasta ±∞
    return Array.from({ length: K }, (_, j) => (x: number) => {
      const lo = j === 0 ? -Infinity : j / K;
      const hi = j === K - 1 ? Infinity : (j + 1) / K;
      return x >= lo && x < hi ? 1 : 0;
    });
  }
  // lineales a trozos: 1, x y (x − ξ_k)₊ con K − 2 nudos equiespaciados
  const knots = Array.from({ length: Math.max(0, K - 2) }, (_, k) => (k + 1) / (K - 1));
  return [() => 1, (x: number) => x, ...knots.map((xi) => (x: number) => Math.max(0, x - xi))];
}

const DESCR: Record<Kind, string> = {
  mono: 'Base global: cada $x^j$ afecta a todo el intervalo. Fuera de los datos manda el término de mayor grado y la curva sale disparada.',
  rbf: 'Base local: cada gaussiana solo actúa cerca de su centro. Lejos de los datos todas se apagan y la predicción vuelve al término constante $w_0$.',
  step: 'Constante a trozos: fuera de los datos se repite el valor del primer o del último tramo.',
  hinge: 'Lineal a trozos y continua: fuera de los datos continúa la recta del último tramo.',
};

export default function BasisBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const names: Record<Kind, string> = { mono: 'Monomials', rbf: 'Gaussians', step: 'Steps', hinge: 'Piecewise linear' };
  const descriptions: Record<Kind, string> = {
    mono: 'Global basis: each $x^j$ affects the whole interval. Outside the data the highest-degree term dominates and the curve shoots away.',
    rbf: 'Local basis: each Gaussian acts near its center. Far from the data all vanish and prediction returns to the constant $w_0$.',
    step: 'Piecewise constant: outside the data the first or last interval value repeats.',
    hinge: 'Continuous and piecewise linear: outside the data the last line segment continues.',
  };
  const narrow = useNarrow();
  const [kind, setKind] = useState<Kind>('mono');
  const [K, setK] = useState(10);
  const [terms, setTerms] = useState(true);

  const data = useMemo(() => sample(11, N, SIGMA, false, g), []);
  const phis = useMemo(() => basis(kind, K), [kind, K]);
  const Phi = useMemo(() => data.x.map((x) => phis.map((f) => f(x))), [data, phis]);
  const w = useMemo(() => lstsq(Phi, data.y), [Phi, data]);
  const predict = (x: number) => dot(phis.map((f) => f(x)), w);
  const train = mse(Phi.map((r) => dot(r, w)), data.y);
  const kappa = useMemo(() => cond(Phi), [Phi]);
  const maxTerm = useMemo(() => {
    let m = 0;
    for (let i = 0; i <= 200; i++) {
      const x = i / 200;
      phis.forEach((f, j) => (m = Math.max(m, Math.abs(w[j] * f(x)))));
    }
    return m;
  }, [phis, w]);

  const yLim: [number, number] = [-2.5, 2.8];

  return (
    <Widget
      onReset={() => {
        setKind('mono');
        setK(10);
        setTerms(true);
      }}
      hint={en ? 'Change the basis and number of functions. Inspect the thin terms (each basis times its coefficient) and the sum in shaded regions without data.' : 'Cambia de base y de número de funciones. Mira los términos finos (cada base por su coeficiente) y qué hace la suma en las zonas sombreadas, donde no hay datos.'}
      controls={
        <>
          <Segmented label={en ? 'Basis' : 'Base'} value={kind} options={(Object.keys(KINDS) as Kind[]).map((k) => ({ value: k, label: en ? names[k] : KINDS[k] }))} onChange={setKind} />
          <Slider label={en ? 'Number of functions $K$' : 'Número de funciones $K$'} value={K} min={2} max={16} step={1} onChange={setK} format={(v) => String(v)} />
          <Toggle label={en ? 'Show terms $w_j\\,\\phi_j(x)$' : 'Ver los términos $w_j\\,\\phi_j(x)$'} checked={terms} onChange={setTerms} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Training error' : 'Error de entrenamiento'} value={num(train, 4)} />
          <Readout label="$\kappa(\mat{\Phi})$" value={kappa > 1e16 ? '> 10¹⁶' : sci(kappa)} />
          <Readout label={en ? 'Largest $|w_j\\,\\phi_j(x)|$ on $[0, 1]$' : 'Mayor $|w_j\\,\\phi_j(x)|$ en $[0, 1]$'} value={sci(maxTerm)} />
          <Readout label={en ? 'Prediction at $x = -0.3$' : 'Predicción en $x = -0.3$'} value={sci(predict(-0.3))} />
          <Readout label={en ? 'Prediction at $x = 1.3$' : 'Predicción en $x = 1.3$'} value={sci(predict(1.3))} />
          <Callout tone="info">
            <RichText text={en ? descriptions[kind] : DESCR[kind]} />
          </Callout>
        </>
      }
    >
      <Plot x={[XL, XR]} y={yLim} equal={false} height={narrow ? 300 : 380} grid="major" xStep={0.25} yStep={1} ariaLabel={en ? 'Basis functions scaled by their coefficients, their sum, and the data' : 'Funciones base escaladas por su coeficiente, su suma y los datos'}>
        <PlotRect x0={XL} x1={0} y0={yLim[0]} y1={yLim[1]} fill="var(--ink-3)" opacity={0.09} />
        <PlotRect x0={1} x1={XR} y0={yLim[0]} y1={yLim[1]} fill="var(--ink-3)" opacity={0.09} />
        <PlotText at={[(XL + 0) / 2, yLim[1]]} offset={[0, 10]} style={{ fontWeight: 400, fill: 'var(--ink-3)' }}>{en ? 'no data' : 'sin datos'}</PlotText>
        <PlotText at={[(1 + XR) / 2, yLim[1]]} offset={[0, 10]} style={{ fontWeight: 400, fill: 'var(--ink-3)' }}>{en ? 'no data' : 'sin datos'}</PlotText>
        {terms &&
          phis.map((f, j) => (
            <FunctionGraph key={`${kind}-${K}-${j}`} f={(x) => w[j] * f(x)} color={TERM_COLORS[j % TERM_COLORS.length]} width={1.1} opacity={0.55} samples={kind === 'step' ? 800 : 300} />
          ))}
        <FunctionGraph f={g} domain={[0, 1]} color={ROLE.truth} width={1.5} dashed />
        {data.x.map((x, i) => (
          <PointMark key={i} at={[x, data.y[i]]} color={ROLE.data} r={3.2} />
        ))}
        <FunctionGraph f={predict} color={ROLE.w} width={2.75} samples={kind === 'step' ? 1200 : 500} />
      </Plot>
      <Legend
        items={[
          { label: en ? 'data' : 'datos', color: ROLE.data, kind: 'dot' },
          { label: en ? 'sum $\\hat f(x) = \\sum_j w_j\\,\\phi_j(x)$' : 'suma $\\hat f(x) = \\sum_j w_j\\,\\phi_j(x)$', color: ROLE.w },
          { label: en ? 'terms $w_j\\,\\phi_j(x)$ (colors cycle by term)' : 'términos $w_j\\,\\phi_j(x)$ (un color por término, cíclico)', color: 'var(--viz-3)' },
          { label: en ? 'true function' : 'función verdadera', color: ROLE.truth, kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
