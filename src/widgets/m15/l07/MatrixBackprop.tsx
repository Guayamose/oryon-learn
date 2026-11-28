import { MatrixInput, Player, Readout, Widget, num, useStepper } from '@/widgets/kit';

type Matrix = number[][];
type Card = { name: string; matrix: Matrix; shape: string };
type Stage = { title: string; formula: string; contraction: string; dimensions?: [number, number, number]; cards: Card[]; note: string };

// Lote y parámetros explícitos de una red 3 → 4 → 3 → 2.
const X: Matrix = [[0.8, -0.5, 0.4], [-0.3, 0.9, 0.6], [0.2, 0.5, -0.8], [1, -0.2, -0.7]];
const Y: Matrix = [[1, 0], [0, 1], [0, 1], [1, 0]];
const W1: Matrix = [[0.6, -0.4, 0.2, 0.8], [-0.5, 0.7, 0.5, 0.1], [0.3, 0.2, -0.6, 0.4]];
const W2: Matrix = [[0.5, -0.3, 0.4], [-0.4, 0.6, 0.2], [0.3, 0.5, -0.4], [0.6, 0.2, 0.5]];
const W3: Matrix = [[0.7, -0.5], [-0.2, 0.6], [0.4, -0.3]];
const B1 = [0.1, 0.3, -0.15, 0.2], B2 = [0.2, -0.1, 0.15], B3 = [-0.1, 0.1];

const transpose = (m: Matrix): Matrix => m[0].map((_, j) => m.map((row) => row[j]));
const multiply = (a: Matrix, b: Matrix): Matrix => a.map((row) => b[0].map((_, j) => row.reduce((sum, x, i) => sum + x * b[i][j], 0)));
const affine = (x: Matrix, w: Matrix, b: number[]): Matrix => multiply(x, w).map((row) => row.map((value, i) => value + b[i]));
const relu = (m: Matrix): Matrix => m.map((row) => row.map((x) => Math.max(0, x)));
const gate = (m: Matrix): Matrix => m.map((row) => row.map((x) => x > 0 ? 1 : 0));
const hadamard = (a: Matrix, b: Matrix): Matrix => a.map((row, i) => row.map((x, j) => x * b[i][j]));
const sumRows = (m: Matrix): Matrix => [m[0].map((_, j) => m.reduce((sum, row) => sum + row[j], 0))];

// Las probabilidades se calculan con softmax estable y la pérdida es una media del lote.
const Z1 = affine(X, W1, B1), H1 = relu(Z1);
const Z2 = affine(H1, W2, B2), H2 = relu(Z2);
const Z3 = affine(H2, W3, B3);
const P = Z3.map((row) => {
  const max = Math.max(...row);
  const exps = row.map((z) => Math.exp(z - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
});
const LOSS = -P.reduce((sum, row, i) => sum + Math.log(row[Y[i][0] ? 0 : 1]), 0) / X.length;
const D3 = P.map((row, i) => row.map((p, j) => (p - Y[i][j]) / X.length));
const G2 = multiply(D3, transpose(W3)), D2 = hadamard(G2, gate(Z2));
const G1 = multiply(D2, transpose(W2)), D1 = hadamard(G1, gate(Z1));
const DW3 = multiply(transpose(H2), D3), DW2 = multiply(transpose(H1), D2), DW1 = multiply(transpose(X), D1);

const stages: Stage[] = [
  {
    title: '1. Error de salida', formula: 'δ³ = (P − Y) / 4', contraction: 'No hay producto matricial en este paso.',
    cards: [{ name: 'Probabilidades P', matrix: P, shape: '4 × 2' }, { name: 'Etiquetas Y', matrix: Y, shape: '4 × 2' }, { name: 'δ³', matrix: D3, shape: '4 × 2' }],
    note: 'La pérdida es una media de cuatro ejemplos; el factor 1/4 entra aquí una sola vez.',
  },
  {
    title: '2. Gradientes de la salida', formula: '∂W³ = H²ᵀ δ³; ∂b³ = suma de filas de δ³', contraction: 'Se contrae el lote de 4 ejemplos.', dimensions: [3, 4, 2],
    cards: [{ name: 'H²ᵀ', matrix: transpose(H2), shape: '3 × 4' }, { name: 'δ³', matrix: D3, shape: '4 × 2' }, { name: '∂W³', matrix: DW3, shape: '3 × 2' }, { name: '∂b³, como fila', matrix: sumRows(D3), shape: '1 × 2' }],
    note: 'Cada entrada del gradiente de pesos suma las contribuciones de los cuatro ejemplos.',
  },
  {
    title: '3. Propagar a la segunda oculta', formula: 'δ² = (δ³ W³ᵀ) ⊙ 1[Z² > 0]', contraction: 'Se contraen las 2 salidas.', dimensions: [4, 2, 3],
    cards: [{ name: 'δ³', matrix: D3, shape: '4 × 2' }, { name: 'W³ᵀ', matrix: transpose(W3), shape: '2 × 3' }, { name: 'δ³ W³ᵀ', matrix: G2, shape: '4 × 3' }, { name: 'Máscara ReLU de Z²', matrix: gate(Z2), shape: '4 × 3' }, { name: 'δ²', matrix: D2, shape: '4 × 3' }],
    note: 'La máscara actúa elemento a elemento y anula la señal donde la preactivación es negativa.',
  },
  {
    title: '4. Gradientes de la segunda capa', formula: '∂W² = H¹ᵀ δ²; ∂b² = suma de filas de δ²', contraction: 'Se contrae el lote de 4 ejemplos.', dimensions: [4, 4, 3],
    cards: [{ name: 'H¹ᵀ', matrix: transpose(H1), shape: '4 × 4' }, { name: 'δ²', matrix: D2, shape: '4 × 3' }, { name: '∂W²', matrix: DW2, shape: '4 × 3' }, { name: '∂b², como fila', matrix: sumRows(D2), shape: '1 × 3' }],
    note: 'Las filas de H¹ son ejemplos; la traspuesta coloca el lote en la dimensión interior.',
  },
  {
    title: '5. Propagar a la primera oculta', formula: 'δ¹ = (δ² W²ᵀ) ⊙ 1[Z¹ > 0]', contraction: 'Se contraen las 3 unidades de la segunda oculta.', dimensions: [4, 3, 4],
    cards: [{ name: 'δ²', matrix: D2, shape: '4 × 3' }, { name: 'W²ᵀ', matrix: transpose(W2), shape: '3 × 4' }, { name: 'δ² W²ᵀ', matrix: G1, shape: '4 × 4' }, { name: 'Máscara ReLU de Z¹', matrix: gate(Z1), shape: '4 × 4' }, { name: 'δ¹', matrix: D1, shape: '4 × 4' }],
    note: 'El primer 4 del resultado cuenta ejemplos; el segundo cuenta neuronas de esta capa.',
  },
  {
    title: '6. Gradientes de la primera capa', formula: '∂W¹ = Xᵀ δ¹; ∂b¹ = suma de filas de δ¹', contraction: 'Se contrae el lote de 4 ejemplos.', dimensions: [3, 4, 4],
    cards: [{ name: 'Xᵀ', matrix: transpose(X), shape: '3 × 4' }, { name: 'δ¹', matrix: D1, shape: '4 × 4' }, { name: '∂W¹', matrix: DW1, shape: '3 × 4' }, { name: '∂b¹, como fila', matrix: sumRows(D1), shape: '1 × 4' }],
    note: 'El gradiente de cada parámetro conserva su forma; no vuelvas a dividir por el lote.',
  },
];

export default function MatrixBackprop({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const stepper = useStepper(stages.length, { interval: 1600 });
  const source = stages[stepper.step];
  const translations = [
    ['1. Output error', 'No matrix product in this step.', 'The loss is an average over four examples; the factor 1/4 enters here once.'],
    ['2. Output gradients', 'The batch of 4 examples is contracted.', 'Each entry of the weight gradient sums contributions from the four examples.'],
    ['3. Propagate to the second hidden layer', 'The 2 outputs are contracted.', 'The mask acts elementwise and cancels the signal where preactivation is negative.'],
    ['4. Second-layer gradients', 'The batch of 4 examples is contracted.', 'Rows of H¹ are examples; the transpose puts the batch in the inner dimension.'],
    ['5. Propagate to the first hidden layer', 'The 3 units of the second hidden layer are contracted.', 'The first 4 in the result counts examples; the second counts neurons in this layer.'],
    ['6. First-layer gradients', 'The batch of 4 examples is contracted.', 'Each parameter gradient retains its shape; do not divide by the batch again.'],
  ];
  const [title, contraction, note] = translations[stepper.step];
  const stage = en ? { ...source, title, contraction, note, formula: source.formula.replace('suma de filas de', 'sum of rows of'), cards: source.cards.map(card => ({ ...card, name: card.name.replace('Probabilidades', 'Probabilities').replace('Etiquetas', 'Labels').replace('Máscara ReLU de', 'ReLU mask of').replace(', como fila', ', as a row') })) } : source;
  return <Widget
    layout="bottom"
    hint={en ? 'Advance through the output and the two hidden layers. In each product, look for equal inner dimensions and follow the ReLU mask.' : 'Avanza por la salida y las dos capas ocultas. En cada producto, busca las dimensiones interiores iguales y sigue la máscara ReLU.'}
    onReset={stepper.reset}
    controls={<Player stepper={stepper} label={(step) => `${step + 1} / ${stages.length}`} />}
    readouts={<><Readout label={en ? 'Network' : 'Red'} value="3 → 4 → 3 → 2" /><Readout label={en ? 'Batch' : 'Lote'} value={en ? '4 examples' : '4 ejemplos'} /><Readout label={en ? 'Mean cross-entropy' : 'Entropía cruzada media'} value={num(LOSS, 4)} /></>}
  >
    <div style={{ padding: '0.4rem', color: 'var(--ink-2)' }}>
      <strong style={{ color: 'var(--ink)' }}>{stage.title}</strong>
      <p style={{ margin: '0.45rem 0', fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{stage.formula}</p>
      {stage.dimensions && <div style={{ fontFamily: 'var(--font-mono)', margin: '0.4rem 0', color: 'var(--ink)' }}>
        ({stage.dimensions[0]} × <strong style={{ color: 'var(--viz-4)' }}>{stage.dimensions[1]}</strong>) · (<strong style={{ color: 'var(--viz-4)' }}>{stage.dimensions[1]}</strong> × {stage.dimensions[2]}) → {stage.dimensions[0]} × {stage.dimensions[2]}
      </div>}
      <p style={{ margin: '0.4rem 0', color: 'var(--ink-2)' }}>{stage.contraction}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 13rem), 1fr))', gap: '0.75rem', alignItems: 'start' }}>
        {stage.cards.map((card) => <div key={card.name} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.5rem', padding: '0.5rem' }}>
          <div style={{ fontSize: '0.8rem', marginBottom: '0.4rem' }}><strong style={{ color: 'var(--ink)' }}>{card.name}</strong> · {card.shape}</div>
          <MatrixInput value={card.matrix} digits={3} name={card.name} />
        </div>)}
      </div>
      <p style={{ marginBottom: 0 }}>{stage.note}</p>
      <p style={{ fontSize: '0.8rem', marginBottom: 0 }}>{en ? 'The example inputs, weights and biases are fixed and defined in the code; matrices are calculated by forward and backward passes. Values are rounded to three decimals. For ReLU, the derivative at the origin is taken as zero.' : 'Las entradas, pesos y bias del ejemplo son fijos y están definidos en el código; las matrices se calculan por forward y backward. Los valores se muestran redondeados a tres decimales. En ReLU se usa derivada cero en el origen.'}</p>
    </div>
  </Widget>;
}
