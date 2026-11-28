import { useEffect, useMemo, useState } from 'react';
import {
  Widget,
  Plot,
  FunctionGraph,
  Curve,
  InfiniteLine,
  Segment,
  PointMark,
  Polygon,
  Label,
  Select,
  Slider,
  Toggle,
  Player,
  useStepper,
  Readout,
  Callout,
  Legend,
  RichText,
  useNarrow,
} from '@/widgets/kit';
import { CONJ, conjAt, biconjugate, starSegments, nf, type ConjKey } from './lib';

/*
  Interactivo 2 de m06-l06: la conjugada como envolvente de tangentes.
  Pregunta: ¿qué es f*(y), geométricamente, y qué le pasa a una función no convexa?
  Se barre la pendiente y: la recta de pendiente y que toca f desde abajo corta el eje vertical en −f*(y), y la
  gráfica de f* se va trazando. Con un x de prueba se ve la desigualdad de Fenchel-Young como la distancia vertical
  entre f y la recta (siempre ≥ 0, y = 0 solo en el punto de contacto). Con la función de doble pozo, f** es la
  envolvente convexa: el pico central no lo toca ninguna recta.
*/

const KEYS: ConjKey[] = ['quad', 'abs', 'quadabs', 'exp', 'softplus', 'well'];
const OPTION_LABEL: Record<ConjKey, string> = {
  quad: '½x²',
  abs: '|x|',
  quadabs: '½x² + |x|',
  exp: 'eˣ',
  softplus: 'log(1 + eˣ)',
  well: '(x² − 1)², no convexa',
};
const TOTAL = 121;

export default function ConjugateBuilder({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const stories: Record<ConjKey, string> = {
    quad: 'It is its own conjugate: the only function with $f^* = f$. The line of slope $y$ touches at $x = y$.',
    abs: 'The conjugate of a norm is the indicator of the dual ball: $0$ if $\\lvert y\\rvert \\le 1$ and $+\\infty$ otherwise (for slope greater than $1$ the line crosses $f$).',
    quadabs: 'Sum of functions: its conjugate is the infimal convolution of their conjugates. With $\\lvert y\\rvert \\le 1$ the line touches the vertex $x = 0$ and $f^*(y) = 0$.',
    exp: 'The exponential conjugate is negative entropy: $y\\ln y - y$ for $y > 0$. With $y < 0$ no line stays below $e^x$ ($f^* = +\\infty$); with $y = 0$, $f^*(0) = 0$ but the horizontal line never touches.',
    softplus: 'Two-term log-sum-exp. Its conjugate is the negative entropy of a Bernoulli($y$) and lives only on $[0, 1]$: the simplex. The tangent slope is the sigmoid of $x$.',
    well: 'Double well: no line touches the central peak from below. The conjugate “sees” only what it touches, and $f^{**}$ is the convex hull: the well flattens on $[-1, 1]$.',
  };
  const [key, setKey] = useState<ConjKey>('quad');
  const [showBi, setShowBi] = useState(false);
  const [x0, setX0] = useState(1.5);
  const narrow = useNarrow();
  const stepper = useStepper(TOTAL, { interval: 70 });

  const p = CONJ[key];
  const yOf = (s: number) => p.y[0] + ((p.y[1] - p.y[0]) * s) / (TOTAL - 1);
  const y = yOf(stepper.step);

  // al cambiar de función, la pendiente vuelve a su valor inicial
  useEffect(() => {
    stepper.setPlaying(false);
    stepper.setStep(Math.round(((CONJ[key].y0 - CONJ[key].y[0]) / (CONJ[key].y[1] - CONJ[key].y[0])) * (TOTAL - 1)));
    setX0(Math.min(CONJ[key].x[1] - 0.5, Math.max(CONJ[key].x[0] + 0.5, key === 'quad' ? 1.9 : 1.2)));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const star = useMemo(() => starSegments(p), [p]);
  const bi = useMemo(() => {
    const xs = Array.from({ length: 161 }, (_, i) => p.x[0] + ((p.x[1] - p.x[0]) * i) / 160);
    const v = biconjugate(p, xs);
    return xs.map((x, i): [number, number] => [x, v[i]]).filter((q) => Number.isFinite(q[1]));
  }, [p]);

  const c = conjAt(p, y);
  const line = (x: number) => y * x - c.value;
  const fy = p.fy;
  const fyStarVal = c.finite ? c.value : NaN;
  const xStar = c.finite ? c.xs[0] : NaN;
  const fenchelYoung = c.finite ? p.f(x0) + c.value - x0 * y : NaN;

  const traced = star.segs.map((seg) => seg.filter((q) => q[0] <= y + 1e-9)).filter((s) => s.length > 1);
  const hereInf = !c.finite;

  const reset = () => {
    setShowBi(false);
    setKey('quad');
    setX0(1.9);
    stepper.setPlaying(false);
    stepper.setStep(Math.round(((CONJ.quad.y0 - CONJ.quad.y[0]) / (CONJ.quad.y[1] - CONJ.quad.y[0])) * (TOTAL - 1)));
  };

  return (
    <Widget
      onReset={reset}
      hint={en ? 'Press “Play” or drag the timeline: the line with slope $y$ touches $f$ from below and its intercept is $-f^*(y)$. With the nonconvex function, enable $f^{**}$.' : 'Pulsa «Reproducir» o arrastra la línea de tiempo: la recta de pendiente $y$ toca $f$ desde abajo y su ordenada en el origen es $-f^*(y)$. Con la función no convexa activa $f^{**}$.'}
      controls={
        <>
          <Select label={en ? 'Function $f$' : 'Función $f$'} value={key} options={KEYS.map((k) => ({ value: k, label: en && k === 'well' ? '(x² − 1)², nonconvex' : OPTION_LABEL[k] }))} onChange={setKey} />
          <Slider label={en ? 'Test $x$ (Fenchel–Young)' : '$x$ de prueba (Fenchel-Young)'} value={x0} min={p.x[0] + 0.2} max={p.x[1] - 0.2} step={0.05} onChange={setX0} color="var(--viz-5)" />
          <Toggle label={en ? 'Show $f^{**}$' : 'Mostrar $f^{**}$'} checked={showBi} onChange={setShowBi} color="var(--viz-5)" />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'slope $y$' : 'pendiente $y$'} value={nf(y, 2)} color="var(--viz-2)" />
          <Readout label="$f^*(y)$" value={c.finite ? nf(fyStarVal, 3) : '+∞'} color="var(--viz-3)" emphasis />
          <Readout label={en ? 'line intercept at $x = 0$ ($-f^*$)' : 'ordenada de la recta en $x = 0$ ($-f^*$)'} value={c.finite ? nf(-fyStarVal, 3) : '−∞'} color="var(--viz-2)" />
          <Readout label={en ? String.raw`contact $x^\star$ (with $y \in \partial f(x^\star)$)` : String.raw`contacto $x^\star$ (con $y \in \partial f(x^\star)$)`} value={!c.finite ? (en ? 'n/a' : 'n/d') : c.xs.length ? c.xs.map((v) => nf(v, 2)).join(en ? ' and ' : ' y ') : (en ? 'not attained' : 'no se alcanza')} />
          <Readout label={en ? '$f(x) + f^*(y) - xy$, at test $x$' : '$f(x) + f^*(y) - xy$, en el $x$ de prueba'} value={c.finite ? nf(fenchelYoung, 3) : (en ? 'n/a' : 'n/d')} color="var(--viz-5)" emphasis />
          {hereInf ? (
            <Callout tone="warn">
              <RichText text={en ? `With slope $y = ${nf(y, 2).replace('−', '-')}$ no line stays below $f$: $f^*(y) = +\\infty$. ${stories[key]}` : `Con pendiente $y = ${nf(y, 2).replace('−', '-')}$ no hay recta que quede por debajo de $f$: $f^*(y) = +\\infty$. ${p.story}`} />
            </Callout>
          ) : (
            <Callout tone={p.convex ? 'info' : 'good'}>
              <RichText text={en ? stories[key] : p.story} />
            </Callout>
          )}
        </>
      }
    >
      <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0 0 0.1rem 0.25rem' }}>
        <RichText text={en ? `The function $f(x) = ${p.tex}$ and the line of slope $y$ touching it from below` : `La función $f(x) = ${p.tex}$ y la recta de pendiente $y$ que la toca por debajo`} />
      </div>
      <Plot x={p.x} y={fy} equal={false} height={narrow ? 250 : 300} grid={false} margin={{ left: 30, bottom: 26, top: 8, right: 10 }} ariaLabel={en ? 'Plot of f and tangent line of slope y' : 'Gráfica de f y recta tangente de pendiente y'}>
        {showBi && <Curve points={bi} color="var(--viz-5)" width={3} dashed />}
        <FunctionGraph f={p.f} color="var(--ink)" width={2.5} samples={400} />
        {c.finite && <InfiniteLine point={[0, -c.value]} direction={[1, y]} color="var(--viz-2)" width={2.25} />}
        {c.finite && (
          <Segment
            from={[x0, line(x0)]}
            to={[x0, p.f(x0)]}
            color="var(--viz-5)"
            width={5}
            opacity={0.85}
          />
        )}
        {c.finite && c.xs.map((x, i) => <PointMark key={i} at={[x, p.f(x)]} color="var(--viz-2)" r={6} />)}
        {c.finite && <PointMark at={[0, -c.value]} color="var(--viz-3)" r={5.5} />}
        <PointMark at={[x0, p.f(x0)]} color="var(--viz-5)" r={4.5} hollow />
        {c.finite && <Label tex="-f^*(y)" at={[0, -c.value]} offset={-c.value < 0 ? [-62, 4] : [-58, -22]} color="var(--viz-3)" size={12} />}
      </Plot>
      <div style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ink-2)', margin: '0.5rem 0 0.1rem 0.25rem' }}>
        <RichText text={en ? `Its conjugate $f^*(y) = ${p.key === 'well' ? '\\sup_x\\,(xy - f(x))' : p.texStar}$, traced progressively` : `Su conjugada $f^*(y) = ${p.key === 'well' ? '\\sup_x\\,(xy - f(x))' : p.texStar}$, que se va trazando`} />
      </div>
      <Plot x={p.y} y={p.starY} equal={false} height={narrow ? 170 : 200} grid={false} margin={{ left: 30, bottom: 26, top: 8, right: 10 }} ariaLabel={en ? 'Plot of the conjugate f star' : 'Gráfica de la conjugada f estrella'}>
        {star.infiniteRanges.map((r, i) => (
          <g key={i}>
            <Polygon points={[[r[0], p.starY[0]], [r[1], p.starY[0]], [r[1], p.starY[1]], [r[0], p.starY[1]]]} fill="var(--viz-8)" fillOpacity={0.09} />
            <Label text="f* = +∞" at={[(r[0] + r[1]) / 2, p.starY[1]]} offset={[-26, 12]} color="var(--viz-8)" size={11} />
          </g>
        ))}
        {star.segs.map((s, i) => (
          <Curve key={`f${i}`} points={s} color="var(--viz-3)" width={2} opacity={0.3} />
        ))}
        {traced.map((s, i) => (
          <Curve key={`t${i}`} points={s} color="var(--viz-3)" width={3} />
        ))}
        {c.finite && <PointMark at={[y, c.value]} color="var(--viz-3)" r={6} />}
        <Segment from={[y, p.starY[0]]} to={[y, p.starY[1]]} color="var(--viz-2)" width={1} dashed opacity={0.6} />
      </Plot>
      <div style={{ margin: '0.5rem 0 0.2rem' }}>
        <Player stepper={stepper} label={(s) => `y = ${nf(yOf(s), 2)}`} />
      </div>
      <Legend
        items={[
          { label: '$f$', color: 'var(--ink)', kind: 'line' },
          { label: en ? 'line of slope $y$ (tangent from below)' : 'recta de pendiente $y$ (tangente por debajo)', color: 'var(--viz-2)', kind: 'line' },
          { label: '$f^*$', color: 'var(--viz-3)', kind: 'line' },
          { label: '$f(x) + f^*(y) - xy \\ge 0$', color: 'var(--viz-5)', kind: 'area' },
          { label: '$f^{**}$', color: 'var(--viz-5)', kind: 'dash' },
        ]}
      />
    </Widget>
  );
}
