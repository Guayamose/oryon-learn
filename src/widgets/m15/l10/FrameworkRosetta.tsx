import { useState } from 'react';
import { Legend, Readout, Segmented, Select, Widget, num } from '@/widgets/kit';

type Matrix = number[][];
type Bug = 'none' | 'sum' | 'relu' | 'bias' | 'transpose';
type Stage = 'forward' | 'loss' | 'backward' | 'clear';
type Grads = { W1: Matrix; b1: number[]; W2: Matrix; b2: number[] };

// Modelo reproducible: dos ejemplos, dos neuronas ocultas ReLU y dos logits.
const X: Matrix = [[1, -1], [0.5, 1]];
const W1: Matrix = [[0.4, -0.2], [-0.3, 0.5]];
const B1 = [0.2, 0.2];
const W2: Matrix = [[0.3, -0.4], [0.2, 0.5]];
const B2 = [0.1, -0.2];
const Y = [0, 1];
const stages: Record<Stage, { label: string; own: string; torch: string; detail: string }> = {
  forward: { label: 'Forward', own: 'h = (x @ W1 + b1).relu()', torch: 'h = torch.relu(x @ W1 + b1)', detail: 'La capa registra las operaciones sobre el lote y la activación. Las formas y la orientación de W deben coincidir.' },
  loss: { label: 'Pérdida', own: 'loss = cross_entropy(h @ W2 + b2, y)', torch: "loss = F.cross_entropy(h @ W2 + b2, y, reduction='mean')", detail: 'La misma reducción media y las mismas etiquetas son parte de la comparación.' },
  backward: { label: 'Backward', own: 'loss.backward()  # cierres locales', torch: 'loss.backward()  # grad_fn', detail: 'Ambos recorren el grafo y acumulan las contribuciones en las hojas; las formas de W y b se mantienen.' },
  clear: { label: 'Limpiar', own: 'for p in parameters: p.grad.fill(0)', torch: 'optimizer.zero_grad(set_to_none=True)', detail: 'Ambos preparan otro paso independiente. PyTorch deja grad=None con set_to_none=True, no un array de ceros.' },
};

function matmul(a: Matrix, b: Matrix): Matrix {
  return a.map(row => b[0].map((_, j) => row.reduce((sum, v, k) => sum + v * b[k][j], 0)));
}
function transpose(a: Matrix): Matrix { return a[0].map((_, j) => a.map(row => row[j])); }
function addBias(a: Matrix, b: number[]): Matrix { return a.map(row => row.map((v, j) => v + b[j])); }
function sumRows(a: Matrix): number[] { return a[0].map((_, j) => a.reduce((sum, row) => sum + row[j], 0)); }
function flatten(a: Matrix | number[]): number[] { return a.flat() as number[]; }

/** Forward y backward explícitos del ejemplo, con errores seleccionables en la copia. */
function evaluate(bug: Bug): { loss: number; z1: Matrix; logits: Matrix; grads: Grads } {
  const z1 = addBias(matmul(X, W1), B1);
  const h = z1.map(row => row.map(v => Math.max(0, v)));
  const usedW2 = bug === 'transpose' ? transpose(W2) : W2;
  const logits = addBias(matmul(h, usedW2), B2);
  const p = logits.map(row => {
    const max = Math.max(...row);
    const e = row.map(v => Math.exp(v - max));
    const total = e.reduce((a, b) => a + b, 0);
    return e.map(v => v / total);
  });
  const meanLoss = logits.reduce((sum, row, i) => {
    const max = Math.max(...row);
    return sum + Math.log(row.reduce((s, v) => s + Math.exp(v - max), 0)) - (row[Y[i]] - max);
  }, 0) / X.length;
  const d2 = p.map((row, i) => row.map((v, j) => (v - (j === Y[i] ? 1 : 0)) / (bug === 'sum' ? 1 : X.length)));
  const dUsedW2 = matmul(transpose(h), d2);
  const dW2 = bug === 'transpose' ? transpose(dUsedW2) : dUsedW2;
  const db2 = bug === 'bias' ? [...d2[0]] : sumRows(d2);
  const dHidden = matmul(d2, transpose(usedW2));
  const d1 = dHidden.map((row, i) => row.map((v, j) => v * (bug === 'relu' ? 1 : Number(z1[i][j] > 0))));
  const dW1 = matmul(transpose(X), d1);
  const db1 = bug === 'bias' ? [...d1[0]] : sumRows(d1);
  return { loss: bug === 'sum' ? meanLoss * X.length : meanLoss, z1, logits, grads: { W1: dW1, b1: db1, W2: dW2, b2: db2 } };
}

const format = (a: Matrix | number[]) => {
  const rows = Array.isArray(a[0]) ? a as Matrix : [a as number[]];
  return rows.map(row => '[' + row.map(v => num(v, 5)).join(', ') + ']').join('  ');
};

/** Relaciona piezas del motor propio y PyTorch con una simulación matemática, sin ejecutar PyTorch en el navegador. */
export default function FrameworkRosetta({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const englishDetail: Record<Stage, string> = {
    forward: 'The layer records operations over the batch and the activation. Shapes and weight orientation must match.',
    loss: 'The same mean reduction and labels are part of the comparison.',
    backward: 'Both traverse the graph and accumulate contributions at leaves; W and b shapes are retained.',
    clear: 'Both prepare another independent step. With set_to_none=True, PyTorch leaves grad=None rather than a zero array.',
  };
  const [bug, setBug] = useState<Bug>('none');
  const [stage, setStage] = useState<Stage>('forward');
  const reference = evaluate('none');
  const candidate = evaluate(bug);
  const keys: (keyof Grads)[] = ['W1', 'b1', 'W2', 'b2'];
  const differences = keys.map(key => Math.max(...flatten(reference.grads[key]).map((v, i) => Math.abs(v - flatten(candidate.grads[key])[i]))));
  const scale = Math.max(1e-12, ...differences);
  const selected = stages[stage];
  return <Widget layout="bottom"
    hint={en ? 'Select an equivalent line, then introduce an error to see which gradients change.' : 'Selecciona una línea equivalente y después introduce un error para ver qué gradientes cambian.'}
    onReset={() => { setBug('none'); setStage('forward'); }}
    controls={<>
      <Segmented<Stage> label={en ? 'Corresponding step' : 'Paso correspondiente'} value={stage} onChange={setStage} options={[
        { value: 'forward', label: 'Forward' }, { value: 'loss', label: en ? 'Loss' : 'Pérdida' },
        { value: 'backward', label: 'Backward' }, { value: 'clear', label: en ? 'Clear' : 'Limpiar' },
      ]} />
      <Select<Bug> label={en ? 'Deliberate change' : 'Cambio deliberado'} value={bug} onChange={setBug} options={[
        { value: 'none', label: en ? 'No error' : 'Sin error' },
        { value: 'sum', label: en ? 'Sum instead of mean' : 'Suma en lugar de media' },
        { value: 'relu', label: en ? 'Omit ReLU derivative' : 'Omitir derivada de ReLU' },
        { value: 'bias', label: en ? 'Bias: retain only the first row' : 'Bias: conservar solo la primera fila' },
        { value: 'transpose', label: en ? 'Use transposed W2' : 'Usar W2 transpuesta' },
      ]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Reference loss' : 'Pérdida de referencia'} value={num(reference.loss, 6)} />
      <Readout label={en ? 'Variant loss' : 'Pérdida de la variante'} value={num(candidate.loss, 6)} />
      <Readout label={en ? 'Maximum gradient difference' : 'Máxima diferencia de gradientes'} value={num(Math.max(...differences), 6)} emphasis />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}>{en ? 'The snippets show the correspondence between the previous lesson’s engine and PyTorch. The figures below are calculated here by an explicit mathematical model: ' : 'Los fragmentos muestran la correspondencia entre el motor de la lección anterior y PyTorch. Las cifras de abajo las calcula aquí un modelo matemático explícito: '}<strong style={{ color: 'var(--ink)' }}>{en ? 'PyTorch does not run in the browser' : 'no se ejecuta PyTorch en el navegador'}</strong>.</p>
      <div style={{ border: '1px solid var(--line)', borderRadius: '0.4rem', padding: '0.65rem', marginBottom: '0.7rem' }}>
        <strong style={{ color: 'var(--ink)' }}>{en ? 'Graph and step actions' : 'Grafo y acciones del paso'}</strong>
        <p style={{ margin: '0.3rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'The graph shows the reference. Select a node or action to highlight its equivalent line in both frameworks; the variant is compared below.' : 'El grafo muestra la referencia. Selecciona un nodo o una acción para iluminar su línea equivalente en ambos frameworks; la variante se compara debajo.'}</p>
        <div aria-label={en ? 'Computation graph and actions' : 'Grafo de cálculo y acciones'} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.3rem' }}>
          {[
            { label: 'X', step: 'forward' as Stage },
            { label: 'Z1 = XW1 + b1', step: 'forward' as Stage },
            { label: 'H1 = ReLU(Z1)', step: 'forward' as Stage },
            { label: 'Z2 = H1W2 + b2', step: 'loss' as Stage },
            { label: 'L = CE(Z2, y)', step: 'loss' as Stage },
          ].map((node, i) => <span key={node.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
            {i > 0 && <span aria-hidden="true">→</span>}
            <button type="button" onClick={() => setStage(node.step)} aria-pressed={stage === node.step} style={{ padding: '0.35rem 0.5rem', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', background: stage === node.step ? 'var(--accent-soft)' : 'var(--surface-2)', color: 'var(--ink)', cursor: 'pointer' }}>{node.label}</button>
          </span>)}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', marginTop: '0.5rem', fontSize: 'var(--text-sm)' }}>
          <span>L →</span>
          <button type="button" onClick={() => setStage('backward')} aria-pressed={stage === 'backward'} style={{ padding: '0.35rem 0.5rem', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', background: stage === 'backward' ? 'var(--accent-soft)' : 'var(--surface-2)', color: 'var(--ink)', cursor: 'pointer' }}>{en ? 'Backward: W and b gradients' : 'Backward: gradientes de W y b'}</button>
          <span>→</span>
          <button type="button" onClick={() => setStage('clear')} aria-pressed={stage === 'clear'} style={{ padding: '0.35rem 0.5rem', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', background: stage === 'clear' ? 'var(--accent-soft)' : 'var(--surface-2)', color: 'var(--ink)', cursor: 'pointer' }}>{en ? 'Clear before the next step' : 'Limpiar antes del próximo paso'}</button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))', gap: '0.65rem' }}>
        {[{ title: en ? 'Your tensor engine' : 'Tu motor tensorial', code: en ? selected.own.replace('cierres locales', 'local closures') : selected.own }, { title: 'PyTorch', code: selected.torch }].map(panel => <div key={panel.title} style={{ minWidth: 0, border: '1px solid var(--line)', borderRadius: '0.4rem', padding: '0.6rem', background: 'var(--surface-2)' }}>
          <strong style={{ color: 'var(--ink)' }}>{panel.title}</strong>
          <pre tabIndex={0} aria-label={en ? panel.title + ' code, horizontally scrollable' : 'Código de ' + panel.title + ', desplazable horizontalmente'} style={{ overflowX: 'auto', margin: '0.5rem 0 0', color: 'var(--ink)', fontSize: 'var(--text-sm)' }}><code>{panel.code}</code></pre>
        </div>)}
      </div>
      <p style={{ margin: '0.5rem 0 0.9rem', fontSize: 'var(--text-sm)' }}>{en ? englishDetail[stage] : selected.detail}</p>
      <p style={{ margin: '0 0 0.4rem', fontSize: 'var(--text-sm)' }}>{en ? 'Reproducible example' : 'Ejemplo reproducible'}: X = [[1, −1], [0.5, 1]], y = [0, 1], W1 = [[0.4, −0.2], [−0.3, 0.5]], b1 = [0.2, 0.2], W2 = [[0.3, −0.4], [0.2, 0.5]], b2 = [0.1, −0.2]. {en ? 'ReLU and mean cross-entropy; no preactivation is zero.' : 'ReLU y entropía cruzada media; ninguna preactivación es cero.'}</p>
      <p style={{ margin: '0 0 0.6rem', fontSize: 'var(--text-sm)', overflowWrap: 'anywhere' }}>Z1: {format(reference.z1)}. {en ? 'Reference logits' : 'Logits de referencia'}: {format(reference.logits)}. {en ? 'Variant logits' : 'Logits de la variante'}: {format(candidate.logits)}.</p>
      <strong style={{ color: 'var(--ink)' }}>{en ? 'Gradients: reference and variant' : 'Gradientes: referencia y variante'}</strong>
      <p style={{ margin: '0.3rem 0 0.5rem', fontSize: 'var(--text-sm)' }}>{en ? 'The bar is the maximum absolute parameter error. Its scale adjusts to this variant’s largest error.' : 'La barra es el máximo error absoluto del parámetro. Su escala se ajusta al mayor error de esta variante.'}</p>
      <Legend items={[
        { label: en ? 'Maximum absolute difference' : 'Diferencia absoluta máxima', color: 'var(--viz-5)', kind: 'area' },
      ]} />
      <div style={{ display: 'grid', gap: '0.65rem', marginTop: '0.5rem' }}>
        {keys.map((key, index) => <div key={key}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', fontSize: 'var(--text-sm)' }}>
            <strong style={{ color: 'var(--ink)' }}>{key}</strong>
            <span>{en ? 'Maximum error' : 'Error máximo'}: {num(differences[index], 6)}</span>
          </div>
          <div role="img" aria-label={`${key}, ${en ? 'maximum absolute difference' : 'diferencia absoluta máxima'} ${num(differences[index], 6)}`} style={{ height: '0.65rem', marginTop: '0.2rem', background: 'var(--surface-2)', borderRadius: '0.2rem', overflow: 'hidden' }}><div style={{ width: `${100 * differences[index] / scale}%`, height: '100%', background: 'var(--viz-5)' }} /></div>
          <div style={{ fontSize: 'var(--text-sm)', overflowWrap: 'anywhere', marginTop: '0.25rem' }}>{en ? 'Reference' : 'Referencia'}: {format(reference.grads[key])}<br />{en ? 'Variant' : 'Variante'}: {format(candidate.grads[key])}</div>
        </div>)}
      </div>
      <p style={{ margin: '0.7rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'The bias variant retains only the first row’s contribution for both biases. The ReLU variant forces derivative 1 even for negative values. The transpose variant uses Z2 = H1W2ᵀ + b2; because W2 is square, shapes match but the function changes. Its gradient is returned in the original parameter orientation. The actual PyTorch comparison and its tolerances are in the local lab.' : 'En la variante de bias se conserva solo la contribución de la primera fila para ambos sesgos. En la de ReLU se fuerza derivada 1 incluso para valores negativos. En la de transposición se usa Z2 = H1W2ᵀ + b2; como W2 es cuadrada, las formas encajan pero cambia la función. Su gradiente se devuelve en la orientación del parámetro original. La comparación real con PyTorch y sus tolerancias se realiza en el laboratorio local.'}</p>
    </div>
  </Widget>;
}
