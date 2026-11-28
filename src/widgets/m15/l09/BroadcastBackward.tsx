import { useState } from 'react';
import {
  Widget, Segmented, Select, Readout, Player, useStepper, Legend, RichText,
  num, useNarrow,
} from '@/widgets/kit';

type Example = 'bias' | 'outer';
type Operand = 'A' | 'B';
type Matrix = number[][];
type Model = {
  operation: '+' | '×';
  a: Matrix;
  b: Matrix;
  aShape: string;
  bShape: string;
  rows: number;
  cols: number;
};

const MODELS: Record<Example, Model> = {
  bias: {
    operation: '+',
    a: Array.from({ length: 4 }, (_, i) => Array.from({ length: 3 }, (_, j) => 1 + i + j)),
    b: [[1, 2, 3]],
    aShape: '(4, 3)',
    bShape: '(3,)',
    rows: 4,
    cols: 3,
  },
  outer: {
    operation: '×',
    a: [[1], [2], [3], [4]],
    b: [[1, 2, 3, 4, 5]],
    aShape: '(4, 1)',
    bShape: '(1, 5)',
    rows: 4,
    cols: 5,
  },
};
const ACOLOR = 'var(--viz-1)';
const BCOLOR = 'var(--viz-2)';
const STEPS = ['Operandos', 'Broadcasting', 'VJP local', 'Sumar a la forma original'];
const makeMatrix = (rows: number, cols: number, f: (i: number, j: number) => number): Matrix =>
  Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => f(i, j)));
const srcIndex = (m: Matrix, i: number, j: number) => [m.length === 1 ? 0 : i, m[0].length === 1 ? 0 : j] as const;
const expand = (m: Matrix, i: number, j: number) => {
  const [r, c] = srcIndex(m, i, j);
  return m[r][c];
};

/** Unbroadcast suma las contribuciones que proceden de la misma entrada. */
function backward(model: Model) {
  const { a, b, rows, cols, operation } = model;
  const upstream = makeMatrix(rows, cols, (i, j) => 1 + i + j);
  const localA = makeMatrix(rows, cols, (i, j) => upstream[i][j] * (operation === '+' ? 1 : expand(b, i, j)));
  const localB = makeMatrix(rows, cols, (i, j) => upstream[i][j] * (operation === '+' ? 1 : expand(a, i, j)));
  const reduce = (source: Matrix, contributions: Matrix) => {
    const result = makeMatrix(source.length, source[0].length, () => 0);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const [r, c] = srcIndex(source, i, j);
      result[r][c] += contributions[i][j];
    }
    return result;
  };
  return { upstream, localA, localB, gradA: reduce(a, localA), gradB: reduce(b, localB) };
}

function Grid({ title, matrix, which, source, expanded, selected, select, en }: {
  title: string;
  matrix: Matrix;
  which: Operand;
  source: Matrix;
  expanded: boolean;
  selected: { which: Operand; row: number; col: number };
  select: (s: { which: Operand; row: number; col: number }) => void;
  en: boolean;
}) {
  const color = which === 'A' ? ACOLOR : BCOLOR;
  return <div style={{ minWidth: 0 }}>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, marginBottom: '0.35rem' }}>{title}</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + matrix[0].length + ', minmax(0, 1fr))', gap: '0.25rem' }}>
      {matrix.flatMap((row, i) => row.map((value, j) => {
        const [r, c] = expanded ? srcIndex(source, i, j) : [i, j];
        const active = selected.which === which && selected.row === r && selected.col === c;
        return <button key={i + '-' + j} type="button" onClick={() => select({ which, row: r, col: c })}
          aria-label={title + (en ? ', row ' : ', fila ') + (i + 1) + (en ? ', column ' : ', columna ') + (j + 1) + (en ? ', value ' : ', valor ') + num(value, 2)}
          aria-pressed={active}
          style={{ minWidth: 0, padding: '0.45rem 0.05rem', border: '1px solid ' + (active ? color : 'var(--line-strong)'), borderRadius: '0.35rem', background: active ? 'color-mix(in srgb, ' + color + ' 18%, var(--surface))' : 'var(--surface)', color: 'var(--ink)', fontSize: 'var(--text-sm)', fontVariantNumeric: 'tabular-nums', cursor: 'pointer' }}>
          {num(value, 1)}
        </button>;
      }))}
    </div>
  </div>;
}

/** Visualiza la VJP local y el sumatorio que invierte cada eje difundido. */
export default function BroadcastBackward({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [example, setExample] = useState<Example>('bias');
  const [selected, setSelected] = useState<{ which: Operand; row: number; col: number }>({ which: 'B', row: 0, col: 0 });
  const stepper = useStepper(STEPS.length, { interval: 1200 });
  const narrow = useNarrow();
  const model = MODELS[example];
  const result = backward(model);
  const { a, b, rows, cols } = model;
  const selectedSource = selected.which === 'A' ? a : b;
  const chosenLocal = selected.which === 'A' ? result.localA : result.localB;
  const terms: number[] = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const [r, c] = srcIndex(selectedSource, i, j);
    if (r === selected.row && c === selected.col) terms.push(chosenLocal[i][j]);
  }
  const stage = stepper.step;
  const expandedA = makeMatrix(rows, cols, (i, j) => expand(a, i, j));
  const expandedB = makeMatrix(rows, cols, (i, j) => expand(b, i, j));
  const displayA = stage === 0 ? a : stage === 1 ? expandedA : stage === 2 ? result.localA : result.gradA;
  const displayB = stage === 0 ? b : stage === 1 ? expandedB : stage === 2 ? result.localB : result.gradB;
  const titles = stage === 0 ? ['A ' + model.aShape, 'B ' + model.bShape]
    : stage === 1 ? (en ? ['Expanded A', 'Expanded B'] : ['A expandido', 'B expandido'])
    : stage === 2 ? (en ? ['Local contributions to A', 'Local contributions to B'] : ['Aportes locales a A', 'Aportes locales a B'])
    : [(en ? 'Gradient of A ' : 'Gradiente de A ') + model.aShape, (en ? 'Gradient of B ' : 'Gradiente de B ') + model.bShape];
  const changeExample = (value: Example) => {
    setExample(value);
    setSelected({ which: 'B', row: 0, col: 0 });
    stepper.reset();
  };
  const changeOperand = (which: Operand) => setSelected({ which, row: 0, col: 0 });
  const coordinates = selectedSource.flatMap((row, i) => row.map((_, j) => ({
    value: i + ',' + j, label: selected.which === 'B' && example === 'bias' ? 'B[' + j + ']' : selected.which + '[' + i + ', ' + j + ']',
  })));
  const selectionLabel = selected.which === 'B' && example === 'bias'
    ? 'B[' + selected.col + ']' : selected.which + '[' + selected.row + ', ' + selected.col + ']';

  return <Widget
    layout="bottom"
    hint={en ? 'Choose an example and an input, then advance from copies to the sum of their gradients.' : 'Elige un ejemplo y una entrada, luego avanza desde las copias hasta la suma de sus gradientes.'}
    onReset={() => { setExample('bias'); setSelected({ which: 'B', row: 0, col: 0 }); stepper.reset(); }}
    controls={<>
      <Segmented label={en ? 'Operation and shapes' : 'Operación y formas'} value={example} onChange={changeExample} options={[
        { value: 'bias', label: '(4, 3) + (3,)' },
        { value: 'outer', label: '(4, 1) × (1, 5)' },
      ]} />
      <Segmented label={en ? 'Selected operand' : 'Operando seleccionado'} value={selected.which} onChange={changeOperand} options={[{ value: 'A', label: 'A' }, { value: 'B', label: 'B' }]} />
      <Select label={en ? 'Original input' : 'Entrada original'} value={selected.row + ',' + selected.col} options={coordinates} onChange={(v) => {
        const [row, col] = v.split(',').map(Number);
        setSelected({ which: selected.which, row, col });
      }} />
      <Player stepper={stepper} label={(i) => en ? ['Operands', 'Broadcasting', 'Local VJP', 'Sum to original shape'][i] : STEPS[i]} />
    </>}
    readouts={<>
      <Readout label={en ? 'Output' : 'Salida'} value={'(' + rows + ', ' + cols + ')'} />
      <Readout label={en ? 'Selected input' : 'Entrada elegida'} value={selectionLabel} />
      <Readout label={en ? 'Uses of this input' : 'Usos de esta entrada'} value={String(terms.length)} />
      {stage >= 2 && <Readout label={en ? 'Sum of contributions' : 'Suma de aportes'} value={num(terms.reduce((x, y) => x + y, 0), 2)} emphasis />}
    </>}
  >
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', marginBottom: '0.6rem' }}>
      <RichText text={stage === 0 ? (en ? 'The boxes are the original inputs. Their shapes determine which axes can broadcast.' : 'Los cuadros son las entradas originales. Sus formas determinan qué ejes pueden difundirse.')
        : stage === 1 ? (en ? 'Highlighted cells come from the same original input. Broadcasting represents uses and does not require physical copies of data.' : 'Las celdas resaltadas proceden de la misma entrada original. El broadcasting representa usos, no exige copiar físicamente los datos.')
        : stage === 2 ? (en ? 'Each cell is the incoming gradient multiplied by the local derivative, before summing copies.' : 'Cada celda es el gradiente que llega multiplicado por la derivada local, antes de sumar las copias.')
        : (en ? 'Each cell of the original shape sums all its contributions highlighted in the previous step.' : 'Cada celda de la forma original suma todos sus aportes resaltados en el paso anterior.')} />
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '0.8rem' }}>
      <Grid en={en} title={titles[0]} matrix={displayA} which="A" source={a} expanded={stage === 1 || stage === 2} selected={selected} select={setSelected} />
      <Grid en={en} title={titles[1]} matrix={displayB} which="B" source={b} expanded={stage === 1 || stage === 2} selected={selected} select={setSelected} />
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.6rem' }}>
      <RichText text={(en ? 'The output adjoint is $G_{ij}=1+i+j$, with zero-based indices. Operation: $A ' : 'El adjunto de salida es $G_{ij}=1+i+j$, con índices desde cero. Operación: $A ') + (model.operation === '+' ? '+' : '\\odot') + (en ? ' B$. For addition the local contribution is $G$; for multiplication it is $G\\odot B$ for $A$ and $G\\odot A$ for $B$.' : ' B$. En la suma el aporte local es $G$; en el producto es $G\\odot B$ para $A$ y $G\\odot A$ para $B$.')} />
    </div>
    {stage >= 2 && <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', marginTop: '0.45rem', overflowWrap: 'anywhere' }}>
      {selectionLabel + ': ' + terms.map((v) => num(v, 1)).join(' + ') + ' = ' + num(terms.reduce((x, y) => x + y, 0), 1)}
    </div>}
    <Legend items={[
      { label: en ? 'A and its contributions' : 'A y sus aportes', color: ACOLOR, kind: 'area' },
      { label: en ? 'B and its contributions' : 'B y sus aportes', color: BCOLOR, kind: 'area' },
    ]} />
  </Widget>;
}
