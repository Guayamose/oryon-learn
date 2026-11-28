import { useCallback, useState } from 'react';
import { Contours, Draggable, InfiniteLine, Legend, Plot, Readout, Slider, Toggle, Widget, num, useNarrow, type Vec2 } from '@/widgets/kit';

type Matrix = [[number, number], [number, number]];
type Layer = { W: Matrix; b: Vec2 };

// Capas 2 → 2 fijadas explícitamente; el clasificador final siempre es h₁ − h₂ − 0.25.
// Se usa la convención de filas hW + b; no hay entrenamiento ni datos precalculados.
const HIDDEN: Layer[] = [
  { W: [[1, 0], [0, 1]], b: [0, 0] },
  { W: [[1, 0.2], [0.4, 1]], b: [-0.15, -0.1] },
  { W: [[1, -0.3], [-0.25, 1]], b: [0.12, 0.2] },
  { W: [[0.9, 0.2], [0.1, 1]], b: [-0.05, 0.1] },
  { W: [[1, -0.2], [-0.15, 1]], b: [0.08, -0.05] },
];
const OUTPUT: Vec2 = [1, -1];
const OUTPUT_BIAS = -0.25;
const LEVELS = [0];

function apply(h: Vec2, layer: Layer): Vec2 {
  return [
    h[0] * layer.W[0][0] + h[1] * layer.W[1][0] + layer.b[0],
    h[0] * layer.W[0][1] + h[1] * layer.W[1][1] + layer.b[1],
  ];
}

function forward(x: Vec2, layers: number, nonlinear: boolean) {
  let h = x;
  for (let i = 0; i < layers - 1; i++) {
    const z = apply(h, HIDDEN[i]);
    h = nonlinear ? [Math.max(0, z[0]), Math.max(0, z[1])] : z;
  }
  return h[0] * OUTPUT[0] + h[1] * OUTPUT[1] + OUTPUT_BIAS;
}

// La composición afín se obtiene evaluando el origen y los vectores de base.
// Esto incorpora todos los bias, sin confundirlos con el producto de matrices.
function collapse(layers: number) {
  const b = forward([0, 0], layers, false);
  return {
    W: [forward([1, 0], layers, false) - b, forward([0, 1], layers, false) - b] as Vec2,
    b,
  };
}

export default function LinearCollapse({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [layers, setLayers] = useState(3);
  const [relu, setRelu] = useState(false);
  const [point, setPoint] = useState<Vec2>([1, 0.5]);
  const narrow = useNarrow();
  const nonlinear = relu && layers > 1;
  const effective = collapse(layers);
  const value = forward(point, layers, relu);
  const affineValue = point[0] * effective.W[0] + point[1] * effective.W[1] + effective.b;
  const normSq = effective.W[0] ** 2 + effective.W[1] ** 2;
  const foot: Vec2 = [-effective.b * effective.W[0] / normSq, -effective.b * effective.W[1] / normSq];
  const score = useCallback((x: number, y: number) => forward([x, y], layers, true), [layers]);

  return (
    <Widget
      hint={en ? 'Add layers, turn on ReLU and drag the point. Compare the boundary and logit before and after enabling nonlinearity.' : 'Añade capas, activa ReLU y arrastra el punto. Compara la frontera y el logit antes y después de activar la no linealidad.'}
      onReset={() => { setLayers(3); setRelu(false); setPoint([1, 0.5]); }}
      controls={
        <>
          <Slider label={en ? 'Layers with weights, including output' : 'Capas con pesos, incluida la salida'} value={layers} min={1} max={6} step={1} onChange={setLayers} />
          <Toggle label={en ? 'ReLU in hidden layers' : 'ReLU en capas ocultas'} checked={relu} onChange={setRelu} />
        </>
      }
      readouts={
        <>
          <Readout label={en ? 'Hidden layers' : 'Capas ocultas'} value={String(layers - 1)} />
          <Readout label={en ? 'Point logit' : 'Logit del punto'} value={num(value, 4)} emphasis />
          {!nonlinear && <>
            <Readout label={en ? 'Equivalent weight, input 1' : 'Peso equivalente, entrada 1'} value={num(effective.W[0], 4)} />
            <Readout label={en ? 'Equivalent weight, input 2' : 'Peso equivalente, entrada 2'} value={num(effective.W[1], 4)} />
            <Readout label={en ? 'Equivalent bias' : 'Bias equivalente'} value={num(effective.b, 4)} />
            <Readout label={en ? 'Difference between the two logits' : 'Diferencia entre los dos logits'} value={Math.abs(value - affineValue) < 1e-12 ? '< 10⁻¹²' : num(Math.abs(value - affineValue), 6)} />
          </>}
        </>
      }
    >
      <Plot x={[-3, 3]} y={[-3, 3]} height={narrow ? 280 : 370} grid="major" xLabel="x₁" yLabel="x₂" ariaLabel={en ? 'Network decision boundary and draggable test point' : 'Frontera de decisión de la red y punto de prueba arrastrable'}>
        {nonlinear
          ? <Contours f={score} levels={LEVELS} resolution={150} color="var(--viz-8)" width={2.5} />
          : <InfiniteLine point={foot} direction={[-effective.W[1], effective.W[0]]} color="var(--viz-8)" width={2.5} />}
        <Draggable value={point} onChange={setPoint} constrain={([x, y]) => [Math.max(-3, Math.min(3, x)), Math.max(-3, Math.min(3, y))]} color="var(--viz-1)" r={7} name={en ? 'test point' : 'punto de prueba'} label="\vb{x}" />
      </Plot>
      <Legend items={[
        { label: en ? 'Zero logit: decision boundary' : 'Logit cero: frontera de decisión', color: 'var(--viz-8)', kind: 'line' },
        { label: en ? 'Test point' : 'Punto de prueba', color: 'var(--viz-1)', kind: 'dot' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
        {en ? 'The network uses two inputs, two units per hidden layer and an output without activation. Weights and biases are fixed and defined in the code: every change recalculates the network. The red boundary joins points with zero logit; with ReLU it is calculated by sampling and can have bends. With one layer there is no hidden layer to apply ReLU to.' : 'La red usa dos entradas, dos unidades por capa oculta y una salida sin activación. Los pesos y sesgos son fijos y están definidos en el código: cada cambio recalcula la red. La frontera roja une los puntos con logit cero; con ReLU se calcula por muestreo y puede tener codos. Con una sola capa no hay capa oculta en la que aplicar ReLU.'}
      </p>
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
        {en ? 'Without ReLU, the equivalent matrix is the product W₁W₂⋯Wₗ and has shape 2 × 1. The equivalent bias accumulates biases after propagating them through subsequent layers. The readouts show their components and the difference between logits calculated both ways; parameters are rounded to four decimals.' : 'Sin ReLU, la matriz equivalente es el producto W₁W₂⋯Wₗ y tiene forma 2 × 1. El bias equivalente acumula los sesgos después de propagarlos por las capas posteriores. Las lecturas muestran sus componentes y la diferencia entre los logits calculados de las dos formas; los parámetros se redondean a cuatro decimales.'}
      </p>
    </Widget>
  );
}
