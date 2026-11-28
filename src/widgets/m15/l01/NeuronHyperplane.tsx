import { useState } from 'react';
import {
  Widget, Plot, Draggable, Arrow, InfiniteLine, PointMark, Segment,
  Slider, Readout, Legend, Callout, RichText, num, pct, useNarrow,
  type Vec2,
} from '@/widgets/kit';

const INITIAL_W: Vec2 = [1.2, 0.8];
const INITIAL_X: Vec2 = [1.5, -0.5];
const INITIAL_B = -0.6;
// La nube es una cuadrícula fija, no una muestra ni un conjunto de entrenamiento.
const CLOUD: Vec2[] = [-2, -1, 0, 1, 2].flatMap((x) =>
  [-2, -1, 0, 1, 2].map((y): Vec2 => [x, y]),
);
const POS = 'var(--viz-1)';
const NEG = 'var(--viz-2)';
const NORMAL = 'var(--viz-4)';
const PROBE = 'var(--ink-2)';
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** La normal orienta la frontera; el bias la desplaza y un escalado positivo modifica la confianza. */
export default function NeuronHyperplane({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [w, setW] = useState<Vec2>(INITIAL_W);
  const [b, setB] = useState(INITIAL_B);
  const [scale, setScale] = useState(1);
  const [x, setX] = useState<Vec2>(INITIAL_X);
  const narrow = useNarrow();
  const norm = Math.hypot(...w);
  const valid = norm > 1e-6;
  const score = scale * (w[0] * x[0] + w[1] * x[1] + b);
  const p = sigmoid(score);
  const foot: Vec2 = valid ? [-b * w[0] / (norm * norm), -b * w[1] / (norm * norm)] : [0, 0];
  const direction: Vec2 = [-w[1], w[0]];

  return (
    <Widget
      hint={en ? 'Drag the normal tip and test point. Change the bias and then the scale factor.' : 'Arrastra la punta de la normal y el punto de prueba. Cambia el bias y después el factor de escala.'}
      onReset={() => { setW(INITIAL_W); setB(INITIAL_B); setScale(1); setX(INITIAL_X); }}
      controls={
        <>
          <Slider label={en ? 'Reference bias $b_0$' : 'Bias de referencia $b_0$'} value={b} min={-2} max={2} step={0.1} onChange={setB} format={(v) => num(v, 1)} />
          <Slider label={en ? 'Positive factor $c$' : 'Factor positivo $c$'} value={scale} min={0.25} max={3} step={0.05} onChange={setScale} format={(v) => num(v, 2)} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? String.raw`Reference normal $\vb{w}_0$` : String.raw`Normal de referencia $\vb{w}_0$`} value={`(${num(w[0], 2)}, ${num(w[1], 2)})`} />
          <Readout label={en ? 'Distance to origin' : 'Distancia al origen'} value={valid ? num(Math.abs(b) / norm, 2) : (en ? 'undefined' : 'no definida')} />
          <Readout label={en ? 'Point logit $z$' : 'Logit del punto $z$'} value={num(score, 2)} />
          <Readout label={en ? String.raw`Probability $\sigma(z)$` : String.raw`Probabilidad $\sigma(z)$`} value={p > 0.9995 ? (en ? '> 99.9 %' : '> 99,9 %') : p < 0.0005 ? (en ? '< 0.1 %' : '< 0,1 %') : pct(p, 1)} emphasis />
          {!valid && <Callout tone="warn"><RichText text={en ? 'With zero normal there is no line boundary: the output is constant. If the bias is also zero, the entire plane has zero logit.' : 'Con normal nula no hay una frontera que sea recta: la salida es constante. Si además el bias es cero, todo el plano tiene logit cero.'} /></Callout>}
        </>
      }
    >
      <Plot x={[-3, 3]} y={[-3, 3]} height={narrow ? 310 : 400} grid="major" ariaLabel={en ? 'Neuron boundary in the plane and probability of the test point' : 'Frontera de una neurona en el plano y probabilidad del punto de prueba'}>
        {CLOUD.map((point, i) => {
          const probability = sigmoid(scale * (w[0] * point[0] + w[1] * point[1] + b));
          return <g key={i} opacity={0.3 + 0.7 * Math.abs(2 * probability - 1)}><PointMark at={point} color={probability >= 0.5 ? POS : NEG} r={4.5} /></g>;
        })}
        {valid && <InfiniteLine point={foot} direction={direction} color="var(--ink-2)" width={2} />}
        {valid && <Segment from={[0, 0]} to={foot} color="var(--ink-3)" width={1.5} dashed />}
        <Arrow to={w} color={NORMAL} width={2.5} />
        <Draggable value={w} onChange={setW} color={NORMAL} r={7} name={en ? 'reference normal tip' : 'punta de la normal de referencia'} label="\vb{w}_0" labelOffset={[10, -12]} />
        <Draggable value={x} onChange={setX} color={PROBE} r={7} name={en ? 'test point' : 'punto de prueba'} label="\vb{x}" labelOffset={[10, 15]} />
      </Plot>
      <Legend items={[
        { label: en ? 'Probability at least 0.5' : 'Probabilidad mayor o igual que 0,5', color: POS, kind: 'dot' },
        { label: en ? 'Probability below 0.5' : 'Probabilidad menor que 0,5', color: NEG, kind: 'dot' },
        { label: en ? 'Reference normal' : 'Normal de referencia', color: NORMAL, kind: 'arrow' },
      ]} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? String.raw`Each grid point is colored by $\sigma(z)$; stronger color means the probability is farther from 0.5. The model uses $\vb{w}=c\vb{w}_0$ and $b=cb_0$: scaling both preserves the boundary and changes confidence outside it.` : String.raw`Cada punto de la cuadrícula se colorea según $\sigma(z)$; más intensidad significa mayor distancia de la probabilidad a 0,5. El modelo usa $\vb{w}=c\vb{w}_0$ y $b=cb_0$: escalar ambos conserva la frontera y cambia la confianza fuera de ella.`} />
      </div>
    </Widget>
  );
}
