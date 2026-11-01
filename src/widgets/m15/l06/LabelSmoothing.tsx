import { useState } from 'react';
import { Curve, Legend, Plot, PointMark, Readout, RichText, Slider, Widget, num, pct, r2, usePlot, type Vec2 } from '@/widgets/kit';

const TRUE_COLOR = 'var(--viz-1)';
const OTHER_COLOR = 'var(--viz-2)';
const GAP_COLOR = 'var(--viz-5)';

/** Barras del objetivo: la primera es la etiqueta observada, las demás son las otras clases. */
function TargetBars({ k, correct, other }: { k: number; correct: number; other: number }) {
  const { sx, sy } = usePlot();
  return <g>
    {Array.from({ length: k }, (_, i) => {
      const center = i + 1;
      const value = i === 0 ? correct : other;
      const left = r2(sx(center - 0.31));
      const right = r2(sx(center + 0.31));
      const top = r2(sy(value));
      const bottom = r2(sy(0));
      return <rect key={i} x={left} y={top} width={Math.max(0, r2(right - left))} height={Math.max(0, r2(bottom - top))} fill={i === 0 ? TRUE_COLOR : OTHER_COLOR} opacity={0.8} />;
    })}
  </g>;
}

const gapAt = (epsilon: number, k: number) => Math.log((1 - epsilon + epsilon / k) / (epsilon / k));
const entropyTerm = (p: number) => p > 0 ? -p * Math.log(p) : 0;

/** Muestra el óptimo por ejemplo de la entropía cruzada con suavizado uniforme. */
export default function LabelSmoothing() {
  const [epsilon, setEpsilon] = useState(0.1);
  const [k, setK] = useState(10);
  const correct = 1 - epsilon + epsilon / k;
  const other = epsilon / k;
  const entropy = entropyTerm(correct) + (k - 1) * entropyTerm(other);
  const gap = epsilon > 0 ? gapAt(epsilon, k) : null;
  const maxGap = gapAt(0.001, k) + 0.5;
  const gapCurve: Vec2[] = Array.from({ length: 1000 }, (_, i) => {
    const e = (i + 1) / 1000;
    return [e, gapAt(e, k)];
  });

  return <Widget
    layout="bottom"
    hint="Mueve ε y el número de clases. Observa el objetivo y la brecha óptima; prueba también los dos extremos de ε."
    onReset={() => { setEpsilon(0.1); setK(10); }}
    controls={<>
      <Slider label="Suavizado $\epsilon$" value={epsilon} min={0} max={1} step={0.01} onChange={setEpsilon} />
      <Slider label="Número de clases $K$" value={k} min={2} max={10} step={1} onChange={setK} format={(value) => String(value)} />
    </>}
    readouts={<>
      <Readout label="Objetivo de la clase correcta" value={pct(correct, 2)} color={TRUE_COLOR} />
      <Readout label="Objetivo de cada otra clase" value={pct(other, 2)} color={OTHER_COLOR} />
      <Readout label={epsilon === 0 ? 'Ínfimo de la entropía cruzada' : 'Mínimo de la entropía cruzada'} value={num(entropy, 6)} emphasis />
      <Readout label="Brecha de logits en el óptimo" value={gap === null ? '→ ∞ (límite)' : num(gap, 4)} color={GAP_COLOR} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem' }}><RichText text="Para una muestra de clase 1, la convención de PyTorch reparte $\epsilon$ entre las $K$ clases: $q_1=1-\epsilon+\epsilon/K$ y $q_j=\epsilon/K$ para $j\ne1$. La suma de las barras es 1." /></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))', gap: '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)' }}>Distribución objetivo</strong>
          <Legend items={[
            { label: 'Clase observada', color: TRUE_COLOR, kind: 'area' },
            { label: 'Otras clases', color: OTHER_COLOR, kind: 'area' },
          ]} />
          <Plot x={[0.4, k + 0.6]} y={[-0.02, 1.1]} equal={false} height={260} grid="major" xStep={1} yStep={0.25} margin={{ bottom: 30, left: 38, right: 16, top: 12 }} xLabel="clase" ariaLabel="Distribución objetivo suavizada por clase">
            <TargetBars k={k} correct={correct} other={other} />
          </Plot>
          <p style={{ margin: '0.25rem 0', fontSize: 'var(--text-sm)' }}>La primera barra es la clase observada. Cada una de las demás recibe la misma masa, incluida la parte uniforme que también llega a la primera.</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)' }}>Brecha óptima entre logits</strong>
          <p style={{ margin: '0.3rem 0', fontSize: 'var(--text-sm)' }}><RichText text="Si $0<\epsilon\le1$, $p=q$ minimiza la pérdida y $z_1-z_j=\log(q_1/q_j)$. El punto marca el valor elegido." /></p>
          <Plot x={[0, 1.03]} y={[-0.15, maxGap]} equal={false} height={260} grid="major" xStep={0.25} yStep={2} margin={{ bottom: 30, left: 38, right: 16, top: 12 }} xLabel="ε" ariaLabel="Diferencia óptima entre el logit correcto y otro según el suavizado">
            <Curve points={gapCurve} color={GAP_COLOR} width={2.25} />
            {gap !== null && <PointMark at={[epsilon, gap]} color={GAP_COLOR} r={5} />}
          </Plot>
          <p style={{ margin: '0.25rem 0', fontSize: 'var(--text-sm)' }}>La curva comienza en ε = 0.001; en ε = 0 no hay punto finito: la brecha crece sin límite al acercarse a cero.</p>
        </div>
      </div>
      <p style={{ marginBottom: 0 }}><RichText text="Para etiquetas suaves, $\operatorname{CE}(q,p)=H(q)+\operatorname{KL}(q\,\|\,p)$, de modo que el valor mínimo es $H(q)$. Con $\epsilon=0$ el objetivo es one-hot: el ínfimo es 0, pero con logits finitos no se alcanza. Con $\epsilon=1$ el objetivo es uniforme y todos los logits óptimos son iguales. La brecha finita es entre clases: sumar una misma constante a todos los logits no cambia softmax, así que sus valores absolutos no quedan acotados. Este es el óptimo libre de una muestra, que una red compartida puede no alcanzar." /></p>
    </div>
  </Widget>;
}
