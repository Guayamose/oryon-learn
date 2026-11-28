import { useState } from 'react';
import { Callout, RichText, Segmented, Select, Toggle, Widget } from '@/widgets/kit';

type Tensor = 'X' | 'W' | 'G';
type Dimension = 'B' | 'd' | 'k';
type Target = 'W' | 'X';

const SHAPES: Record<Tensor, [Dimension, Dimension]> = {
  X: ['B', 'd'],
  W: ['d', 'k'],
  G: ['B', 'k'],
};
const LABELS: Record<Tensor, string> = { X: 'X: entradas', W: 'W: pesos', G: 'G: gradiente de logits' };
const LABELS_EN: Record<Tensor, string> = { X: 'X: inputs', W: 'W: weights', G: 'G: logit gradient' };
const shape = (tensor: Tensor, transpose: boolean): [Dimension, Dimension] => {
  const [rows, columns] = SHAPES[tensor];
  return transpose ? [columns, rows] : [rows, columns];
};
const expression = (tensor: Tensor, transpose: boolean) => `${tensor}${transpose ? 'ᵀ' : ''}`;
const boxStyle = {
  border: '1px solid var(--line-strong)',
  borderRadius: '0.6rem',
  padding: '0.65rem',
  minWidth: 0,
  textAlign: 'center' as const,
  background: 'var(--surface)',
};

/** El lector construye productos para explorar las formas de los gradientes de Z = XW + b. */
export default function ShapePuzzle({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const labels = en ? LABELS_EN : LABELS;
  const options = (Object.keys(labels) as Tensor[]).map((value) => ({ value, label: labels[value] }));
  const [target, setTarget] = useState<Target>('W');
  const [left, setLeft] = useState<Tensor>('X');
  const [right, setRight] = useState<Tensor>('G');
  const [leftT, setLeftT] = useState(false);
  const [rightT, setRightT] = useState(false);
  const a = shape(left, leftT);
  const b = shape(right, rightT);
  const expected: [Dimension, Dimension] = target === 'W' ? ['d', 'k'] : ['B', 'd'];
  const compatible = a[1] === b[0];
  const matches = compatible && a[0] === expected[0] && b[1] === expected[1];
  const correct = target === 'W'
    ? left === 'X' && leftT && right === 'G' && !rightT
    : left === 'G' && !leftT && right === 'W' && rightT;

  const status = !compatible
    ? (en ? `Incompatible: inner dimension ${a[1]} on the left differs from ${b[0]} on the right.` : `No encajan: la dimensión interior ${a[1]} de la izquierda no es ${b[0]}, la de la derecha.`)
    : !matches
      ? (en ? `The product exists and has shape (${a[0]}, ${b[1]}), but we seek (${expected[0]}, ${expected[1]}).` : `El producto existe y tiene forma (${a[0]}, ${b[1]}), pero buscamos (${expected[0]}, ${expected[1]}).`)
      : correct
        ? (en ? 'The shape fits and this is the product given by the chain rule.' : 'La forma encaja y este es el producto que da la regla de la cadena.')
        : (en ? 'The shape fits, but that alone does not establish that it is the gradient.' : 'La forma encaja, pero eso por sí solo no demuestra que sea el gradiente.');

  return (
    <Widget
      hint={en ? 'Choose both factors and their transposes. Match inner dimensions, then compare the result with the target shape.' : 'Elige los dos factores y sus traspuestas. Haz coincidir las dimensiones interiores y después compara el resultado con la forma buscada.'}
      onReset={() => { setTarget('W'); setLeft('X'); setRight('G'); setLeftT(false); setRightT(false); }}
      controls={
        <>
          <Segmented label={en ? 'Target gradient' : 'Gradiente buscado'} value={target} onChange={setTarget} options={[
            { value: 'W', label: '$\\partial L/\\partial W$' },
            { value: 'X', label: '$\\partial L/\\partial X$' },
          ]} />
          <Select label={en ? 'Left factor' : 'Factor izquierdo'} value={left} onChange={setLeft} options={options} />
          <Toggle label={en ? 'Transpose left factor' : 'Trasponer el izquierdo'} checked={leftT} onChange={setLeftT} />
          <Select label={en ? 'Right factor' : 'Factor derecho'} value={right} onChange={setRight} options={options} />
          <Toggle label={en ? 'Transpose right factor' : 'Trasponer el derecho'} checked={rightT} onChange={setRightT} />
        </>
      }
      readouts={<RichText text={`${en ? 'Target shape' : 'Forma buscada'}: $(${expected[0]}, ${expected[1]})$`} />}
    >
      <div style={{ padding: '0.5rem', color: 'var(--ink-2)' }}>
        <p style={{ marginTop: 0 }}><RichText text={en ? String.raw`For $Z = XW + b$, call $G = \partial L/\partial Z$. Dimensions $B$, $d$ and $k$ represent batch, features and outputs.` : String.raw`Para $Z = XW + b$, llama $G = \partial L/\partial Z$. Las dimensiones $B$, $d$ y $k$ representan lote, características y salidas.`} /></p>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)', alignItems: 'center', gap: '0.45rem' }}>
          <div style={boxStyle}>
            <strong style={{ color: 'var(--ink)' }}>{expression(left, leftT)}</strong>
            <div>({a[0]}, <strong style={{ color: 'var(--ink)' }}>{a[1]}</strong>)</div>
          </div>
          <span aria-hidden="true">×</span>
          <div style={boxStyle}>
            <strong style={{ color: 'var(--ink)' }}>{expression(right, rightT)}</strong>
            <div>(<strong style={{ color: 'var(--ink)' }}>{b[0]}</strong>, {b[1]})</div>
          </div>
        </div>
        <p style={{ textAlign: 'center', margin: '0.6rem 0' }}>
          {compatible ? (en ? `Contracted dimension: ${a[1]}. Result: (${a[0]}, ${b[1]}).` : `Dimensión contraída: ${a[1]}. Resultado: (${a[0]}, ${b[1]}).`) : (en ? `Inner dimensions: ${a[1]} and ${b[0]}.` : `Dimensiones interiores: ${a[1]} y ${b[0]}.`)}
        </p>
        <div aria-live="polite"><Callout tone={correct ? 'good' : matches ? 'info' : 'warn'}>{status}</Callout></div>
        <p style={{ fontSize: 'var(--text-sm)', marginBottom: 0 }}>
          {en ? 'Letters represent distinct dimensions to check structure. If some coincide numerically, more products may also fit. Shape is necessary, not a proof of uniqueness: derive the gradient using the chain rule.' : 'Las letras representan dimensiones distintas para comprobar la estructura. Si algunas coinciden numéricamente, aún pueden encajar más productos. La forma es una condición necesaria, no una demostración de unicidad: hay que derivar el gradiente con la regla de la cadena.'}
        </p>
      </div>
    </Widget>
  );
}
