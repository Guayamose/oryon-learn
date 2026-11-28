import { useState } from 'react';
import {
  Widget, Segmented, Select, Button, Readout, Plot, Curve, PointMark,
  Legend, Callout, RichText, num, rng, useNarrow, type Vec2,
} from '@/widgets/kit';

type Operation = 'add' | 'multiply' | 'matmul' | 'sum' | 'mean' | 'reshape' | 'transpose' | 'gather' | 'tanh';
type Target = 'a' | 'b';
type Matrix = number[][];
type Sample = { a: Matrix; b: Matrix; g: Matrix };
type Check = { passed: boolean; maxError: number; reference: number[]; predicted: number[]; shape: string; reason: string };

const REFERENCE = 'var(--viz-1)';
const CANDIDATE = 'var(--viz-2)';
const copy = (x: Matrix) => x.map((row) => [...row]);
const shape = (x: Matrix) => [x.length, x[0].length] as const;
const fmtShape = (x: Matrix) => '(' + x.length + ', ' + x[0].length + ')';

function elementwise(a: Matrix, b: Matrix, op: '+' | '-' | '*' | '/'): Matrix {
  const [ar, ac] = shape(a), [br, bc] = shape(b);
  if ((ar !== br && ar !== 1 && br !== 1) || (ac !== bc && ac !== 1 && bc !== 1)) throw new Error('Formas incompatibles para broadcasting.');
  const rows = Math.max(ar, br), cols = Math.max(ac, bc);
  return Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => {
    const x = a[ar === 1 ? 0 : i][ac === 1 ? 0 : j];
    const y = b[br === 1 ? 0 : i][bc === 1 ? 0 : j];
    return op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : x / y;
  }));
}
function transpose(a: Matrix): Matrix {
  return Array.from({ length: a[0].length }, (_, j) => a.map((row) => row[j]));
}
function matmul(a: Matrix, b: Matrix): Matrix {
  if (a[0].length !== b.length) throw new Error('Las dimensiones contraídas de @ no coinciden.');
  return Array.from({ length: a.length }, (_, i) => Array.from({ length: b[0].length }, (_, j) =>
    a[i].reduce((total, value, k) => total + value * b[k][j], 0)));
}
// Ambas sumas conservan el eje reducido, como keepdims=True.
function sumAxis(a: Matrix, axis: 0 | 1): Matrix {
  if (axis === 0) return [a[0].map((_, j) => a.reduce((total, row) => total + row[j], 0))];
  return a.map((row) => [row.reduce((total, value) => total + value, 0)]);
}
function reshapeLike(x: Matrix, exemplar: Matrix): Matrix {
  const flat = x.flat();
  if (flat.length !== exemplar.length * exemplar[0].length) throw new Error('reshapeA necesita el mismo número de elementos que A.');
  return exemplar.map((row, i) => row.map((_, j) => flat[i * row.length + j]));
}
function gather(a: Matrix): Matrix {
  return a.map(row => [row[0], row[0], row[1]]);
}
function scatter(g: Matrix, exemplar: Matrix): Matrix {
  if (g.length !== exemplar.length || g[0].length !== 3) throw new Error('scatter necesita forma (m, 3).');
  return exemplar.map((row, i) => row.map((_, j) => j === 0 ? g[i][0] + g[i][1] : j === 1 ? g[i][2] : 0));
}

/** Analizador cerrado: símbolos de matrices y unas pocas operaciones explícitas. */
function parseRule(source: string, env: Sample): Matrix {
  const tokens: string[] = [];
  let offset = 0;
  while (offset < source.length) {
    const rest = source.slice(offset);
    const ws = /^\s+/.exec(rest);
    if (ws) { offset += ws[0].length; continue; }
    const name = /^[A-Za-z_][A-Za-z_0-9]*/.exec(rest);
    if (name) { tokens.push(name[0]); offset += name[0].length; continue; }
    if ('+-*/@()'.includes(rest[0])) { tokens.push(rest[0]); offset++; continue; }
    throw new Error('Símbolo no admitido.');
  }
  let index = 0;
  const peek = () => tokens[index];
  const take = (s: string) => { if (peek() === s) { index++; return true; } return false; };
  const atom = (): Matrix => {
    const token = tokens[index++];
    if (!token) throw new Error('Falta una expresión.');
    if (token === '(') { const inner = expression(); if (!take(')')) throw new Error('Falta un paréntesis de cierre.'); return inner; }
    if (token === 'a' || token === 'b' || token === 'g') return env[token];
    if (!['T', 'sum0', 'sum1', 'ones', 'rows', 'reshapeA', 'scatter', 'tanhprime'].includes(token)) throw new Error('Nombre no admitido: ' + token + '.');
    if (!take('(')) throw new Error('La función necesita paréntesis.');
    const arg = expression();
    if (!take(')')) throw new Error('Falta un paréntesis de cierre.');
    if (token === 'T') return transpose(arg);
    if (token === 'sum0' || token === 'sum1') return sumAxis(arg, token === 'sum0' ? 0 : 1);
    if (token === 'ones') return arg.map(row => row.map(() => 1));
    if (token === 'rows') return [[arg.length]];
    if (token === 'reshapeA') return reshapeLike(arg, env.a);
    if (token === 'scatter') return scatter(arg, env.a);
    return arg.map(row => row.map(x => 1 - Math.tanh(x) ** 2));
  };
  const unary = (): Matrix => {
    if (take('+')) return unary();
    if (take('-')) return unary().map((row) => row.map((v) => -v));
    return atom();
  };
  const term = (): Matrix => {
    let result = unary();
    while (peek() === '*' || peek() === '/' || peek() === '@') {
      const op = tokens[index++];
      const right = unary();
      result = op === '@' ? matmul(result, right) : elementwise(result, right, op === '*' ? '*' : '/');
    }
    return result;
  };
  function expression(): Matrix {
    let result = term();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[index++] as '+' | '-';
      result = elementwise(result, term(), op);
    }
    return result;
  }
  if (!tokens.length) throw new Error('Escribe una regla.');
  const result = expression();
  if (index !== tokens.length) throw new Error('Texto inesperado después de la regla.');
  if (result.some((row) => row.some((v) => !Number.isFinite(v)))) throw new Error('La regla produjo un valor no finito.');
  return result;
}

function forward(op: Operation, a: Matrix, b: Matrix): Matrix {
  if (op === 'matmul') return matmul(a, b);
  if (op === 'add' || op === 'multiply') return elementwise(a, b, op === 'add' ? '+' : '*');
  if (op === 'sum') return sumAxis(a, 0);
  if (op === 'mean') return sumAxis(a, 0).map(row => row.map(v => v / a.length));
  if (op === 'reshape') return [a.flat()];
  if (op === 'transpose') return transpose(a);
  if (op === 'gather') return gather(a);
  return a.map(row => row.map(Math.tanh));
}
function objective(op: Operation, a: Matrix, b: Matrix, g: Matrix): number {
  const z = forward(op, a, b);
  return z.reduce((sum, row, i) => sum + row.reduce((v, x, j) => v + x * g[i][j], 0), 0);
}
function finiteDifference(op: Operation, target: Target, sample: Sample): Matrix {
  const original = sample[target];
  const h = 1e-5;
  return original.map((row, i) => row.map((_, j) => {
    const ap = copy(sample.a), am = copy(sample.a), bp = copy(sample.b), bm = copy(sample.b);
    const plus = target === 'a' ? ap : bp, minus = target === 'a' ? am : bm;
    plus[i][j] += h;
    minus[i][j] -= h;
    return (objective(op, ap, bp, sample.g) - objective(op, am, bm, sample.g)) / (2 * h);
  }));
}
function randomSample(op: Operation, index: number, random: ReturnType<typeof rng>): Sample {
  const m = 2 + index, n = random.int(2, 4), k = random.int(2, 4);
  const make = (r: number, c: number) => Array.from({ length: r }, () => Array.from({ length: c }, () => 2 * random.uniform() - 1));
  const a = op === 'matmul' ? make(m, k) : op === 'multiply' ? make(m, 1) : make(m, n);
  const b = op === 'matmul' ? make(k, n) : make(1, n);
  const z = forward(op, a, b);
  return { a, b, g: make(z.length, z[0].length) };
}
function checkRule(source: string, op: Operation, target: Target): Check {
  if (source.length > 100) throw new Error('La regla no puede superar 100 caracteres.');
  const random = rng(912);
  let maxError = 0;
  let first: Pick<Check, 'reference' | 'predicted' | 'shape'> | null = null;
  let passed = true;
  for (let trial = 0; trial < 3; trial++) {
    const sample = randomSample(op, trial, random);
    const expected = finiteDifference(op, target, sample);
    const actual = parseRule(source, sample);
    if (actual.length !== expected.length || actual[0].length !== expected[0].length) {
      throw new Error('Forma recibida ' + fmtShape(actual) + '; se esperaba ' + fmtShape(expected) + '.');
    }
    const errors = expected.flatMap((row, i) => row.map((v, j) => {
      const e = Math.abs(v - actual[i][j]);
      if (e > 1e-6 * (1 + Math.abs(v))) passed = false;
      return e;
    }));
    maxError = Math.max(maxError, ...errors);
    if (!first) first = { reference: expected.flat(), predicted: actual.flat(), shape: fmtShape(expected) };
  }
  return { ...first!, passed, maxError, reason: passed ? 'Coincide en los tres casos probados.' : 'Hay diferencias que superan la tolerancia.' };
}

const OPERATIONS: Record<Operation, { label: string; forward: string; shapes: string; rules: Record<Target, string> }> = {
  add: { label: 'Suma y bias', forward: 'Z = A + B', shapes: 'A (m, n), B (1, n), G (m, n)', rules: { a: 'g', b: 'sum0(g)' } },
  multiply: { label: 'Producto difundido', forward: 'Z = A ⊙ B', shapes: 'A (m, 1), B (1, n), G (m, n)', rules: { a: 'sum1(g*b)', b: 'sum0(g*a)' } },
  matmul: { label: 'Producto matricial', forward: 'Z = A @ B', shapes: 'A (m, k), B (k, n), G (m, n)', rules: { a: 'g @ T(b)', b: 'T(a) @ g' } },
  sum: { label: 'Suma por filas', forward: 'Z = sum0(A)', shapes: 'A (m, n), G (1, n)', rules: { a: 'ones(a)*g', b: '' } },
  mean: { label: 'Media por filas', forward: 'Z = sum0(A) / m', shapes: 'A (m, n), G (1, n)', rules: { a: 'ones(a)*g/rows(a)', b: '' } },
  reshape: { label: 'Cambio de forma', forward: 'Z = A aplanada como fila', shapes: 'A (m, n), G (1, m·n)', rules: { a: 'reshapeA(g)', b: '' } },
  transpose: { label: 'Transpuesta', forward: 'Z = T(A)', shapes: 'A (m, n), G (n, m)', rules: { a: 'T(g)', b: '' } },
  gather: { label: 'Índices repetidos', forward: 'Z = A[:, [0, 0, 1]]', shapes: 'A (m, n), n ≥ 2, G (m, 3)', rules: { a: 'scatter(g)', b: '' } },
  tanh: { label: 'Activación tanh', forward: 'Z = tanh(A)', shapes: 'A (m, n), G (m, n)', rules: { a: 'g*tanhprime(a)', b: '' } },
};

/** Compara una regla escrita en un lenguaje limitado con diferencias finitas reales. */
export default function VJPRuleCards({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const englishLabels: Record<Operation, string> = { add: 'Addition and bias', multiply: 'Broadcast product', matmul: 'Matrix multiplication', sum: 'Sum over rows', mean: 'Mean over rows', reshape: 'Reshape', transpose: 'Transpose', gather: 'Repeated indices', tanh: 'Tanh activation' };
  const [op, setOp] = useState<Operation>('add');
  const [target, setTarget] = useState<Target>('b');
  const [source, setSource] = useState('g');
  const [result, setResult] = useState<Check | null>(null);
  const [error, setError] = useState('');
  const [showHint, setShowHint] = useState(false);
  const narrow = useNarrow();
  const resetCheck = () => { setResult(null); setError(''); };
  const run = () => {
    try { setResult(checkRule(source, op, target)); setError(''); }
    catch (e) {
      setResult(null);
      const message = e instanceof Error ? e.message : 'No se pudo comprobar la regla.';
      const translated: Record<string, string> = {
        'Formas incompatibles para broadcasting.': 'Incompatible shapes for broadcasting.',
        'Las dimensiones contraídas de @ no coinciden.': 'The contracted dimensions of @ do not match.',
        'reshapeA necesita el mismo número de elementos que A.': 'reshapeA needs the same number of elements as A.',
        'scatter necesita forma (m, 3).': 'scatter requires shape (m, 3).',
        'Símbolo no admitido.': 'Unsupported symbol.',
        'Falta una expresión.': 'An expression is missing.',
        'Falta un paréntesis de cierre.': 'A closing parenthesis is missing.',
        'La función necesita paréntesis.': 'The function requires parentheses.',
        'Escribe una regla.': 'Enter a rule.',
        'Texto inesperado después de la regla.': 'Unexpected text after the rule.',
        'La regla produjo un valor no finito.': 'The rule produced a non-finite value.',
        'La regla no puede superar 100 caracteres.': 'The rule cannot exceed 100 characters.',
        'No se pudo comprobar la regla.': 'The rule could not be checked.',
      };
      setError(en ? (translated[message] ?? message.replace('Nombre no admitido:', 'Unsupported name:').replace('Forma recibida ', 'Received shape ').replace('; se esperaba ', '; expected ')) : message);
    }
  };
  const visibleValues = result ? [...result.reference, ...result.predicted] : [];
  const low = result ? Math.min(0, ...visibleValues) : -1;
  const high = result ? Math.max(0, ...visibleValues) : 1;
  const padding = Math.max(0.1, (high - low) * 0.12);
  const refPoints: Vec2[] = result ? result.reference.map((y, i) => [i, y]) : [];
  const userPoints: Vec2[] = result ? result.predicted.map((y, i) => [i, y]) : [];

  return <Widget
    layout="bottom"
    hint={en ? 'Choose an operation and an operand. Write its VJP and check it on three reproducible cases.' : 'Elige una operación y un operando. Escribe su VJP y compruébala en tres casos reproducibles.'}
    onReset={() => { setOp('add'); setTarget('b'); setSource('g'); setShowHint(false); resetCheck(); }}
    controls={<>
      <Select label={en ? 'Operation' : 'Operación'} value={op} onChange={(v) => { setOp(v); if (v !== 'add' && v !== 'multiply' && v !== 'matmul') setTarget('a'); resetCheck(); setShowHint(false); }} options={[
        { value: 'add', label: en ? 'Addition with bias' : 'Suma con bias' }, { value: 'multiply', label: en ? 'Broadcast product' : 'Producto difundido' }, { value: 'matmul', label: en ? 'Matrix multiplication' : 'Producto matricial' },
        { value: 'sum', label: en ? 'Sum over rows' : 'Suma por filas' }, { value: 'mean', label: en ? 'Mean over rows' : 'Media por filas' },
        { value: 'reshape', label: en ? 'Reshape' : 'Cambio de forma' }, { value: 'transpose', label: en ? 'Transpose' : 'Transpuesta' },
        { value: 'gather', label: en ? 'Repeated indices' : 'Índices repetidos' }, { value: 'tanh', label: en ? 'Tanh activation' : 'Activación tanh' },
      ]} />
      {(op === 'add' || op === 'multiply' || op === 'matmul') && <Segmented label={en ? 'Requested gradient' : 'Gradiente buscado'} value={target} onChange={(v) => { setTarget(v); resetCheck(); setShowHint(false); }} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />}
      <label style={{ display: 'block', minWidth: 0, color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {en ? 'Candidate rule' : 'Regla candidata'}
        <input type="text" value={source} maxLength={100} onChange={(e) => { setSource(e.target.value); resetCheck(); }} spellCheck={false} style={{ boxSizing: 'border-box', display: 'block', width: '100%', minWidth: 0, marginTop: '0.3rem', padding: '0.5rem', border: '1px solid var(--line-strong)', borderRadius: '0.35rem', background: 'var(--surface)', color: 'var(--ink)' }} />
      </label>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <Button variant="primary" onClick={run}>{en ? 'Check rule' : 'Comprobar regla'}</Button>
        <Button onClick={() => setShowHint(!showHint)}>{showHint ? (en ? 'Hide rule' : 'Ocultar regla') : (en ? 'Show rule' : 'Mostrar regla')}</Button>
      </div>
    </>}
    readouts={<>
      <Readout label={en ? 'Operand' : 'Operando'} value={target.toUpperCase()} />
      {result && <Readout label={en ? 'Maximum absolute error' : 'Error absoluto máximo'} value={result.maxError < 0.001 ? result.maxError.toExponential(2) : num(result.maxError, 6)} />}
      {result && <Readout label={en ? 'Shapes checked' : 'Formas verificadas'} value="3" />}
    </>}
  >
    <div style={{ border: '1px solid var(--line-strong)', borderRadius: '0.5rem', padding: '0.8rem', background: 'var(--surface-2)' }}>
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', fontWeight: 650 }}>{en ? englishLabels[op] : OPERATIONS[op].label}</div>
      <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', marginTop: '0.35rem' }}>{en && op === 'reshape' ? 'Z = A flattened to a row' : OPERATIONS[op].forward}</div>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.25rem' }}>{OPERATIONS[op].shapes}</div>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.4rem' }}>
        {en ? 'G is the adjoint of Z. Find the adjoint of ' : 'G es el adjunto de Z. Buscas el adjunto de '}{target.toUpperCase()}{en ? ' in its original shape.' : ' con su forma original.'}
      </div>
      {showHint && <div style={{ color: 'var(--ink)', fontSize: 'var(--text-sm)', marginTop: '0.4rem' }}>{en ? 'A valid rule:' : 'Una regla válida:'} <code>{OPERATIONS[op].rules[target]}</code></div>}
    </div>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.6rem' }}>
      {en ? 'Language: a, b, g, elementwise +, -, *, /, matrix @, and parentheses. T transposes; sum0 and sum1 retain the axis; ones creates ones of the same shape and rows returns the row count. reshapeA returns elements in A’s original shape; scatter accumulates the three columns at indices [0, 0, 1] of A; tanhprime computes 1 − tanh² elementwise. The derivative of the scalar function sum(G ⊙ Z) is computed by varying each input with central differences at step 10⁻⁵. The test uses three shapes and values generated with a fixed seed.' : 'Lenguaje: a, b, g, +, -, *, / elemento a elemento, @ matricial y paréntesis. T transpone; sum0 y sum1 conservan el eje; ones crea unos de la misma forma y rows devuelve el número de filas. reshapeA devuelve los elementos en la forma original de A; scatter acumula las tres columnas en los índices [0, 0, 1] de A; tanhprime calcula 1 − tanh² por elemento. Se calcula la derivada de la función escalar suma(G ⊙ Z), variando cada entrada por diferencias centrales con paso 10⁻⁵. El test usa tres formas y valores generados con semilla fija.'}
    </div>
    {error && <div role="alert" style={{ marginTop: '0.5rem' }}><Callout tone="warn">{error}</Callout></div>}
    {result && <>
      <div style={{ marginTop: '0.5rem' }}><Callout tone={result.passed ? 'good' : 'warn'}>{(en ? (result.passed ? 'Matches all three cases tested.' : 'Some differences exceed tolerance.') : result.reason) + (en ? ' Shape: ' : ' Forma: ') + result.shape + '.'}</Callout></div>
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.6rem' }}>{en ? 'First case, flattened inputs: values computed by finite differences and by the candidate rule.' : 'Primer caso, entradas aplanadas: valores calculados por diferencias finitas y por la regla candidata.'}</div>
      <Plot x={[-0.5, Math.max(1, result.reference.length - 0.5)]} y={[low - padding, high + padding]} equal={false} height={narrow ? 210 : 250} grid="major" ariaLabel={en ? 'Comparison of numerical VJP and candidate rule by component' : 'Comparación de VJP numérica y regla candidata por componente'}>
        <Curve points={refPoints} color={REFERENCE} width={2.5} />
        <Curve points={userPoints} color={CANDIDATE} width={2} dashed />
        {refPoints.map((p, i) => <PointMark key={'r' + i} at={p} color={REFERENCE} r={4} />)}
        {userPoints.map((p, i) => <PointMark key={'u' + i} at={p} color={CANDIDATE} r={4} hollow />)}
      </Plot>
      <Legend items={[{ label: en ? 'Finite differences' : 'Diferencias finitas', color: REFERENCE, kind: 'line' }, { label: en ? 'Your rule' : 'Tu regla', color: CANDIDATE, kind: 'dash' }]} />
    </>}
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
      <RichText text={en ? String.raw`Accepted if each difference is at most $10^{-6}(1+|\mathrm{reference}|)$. Agreement on a finite suite does not prove the formula for all shapes.` : String.raw`Se acepta si cada diferencia no supera $10^{-6}(1+|\mathrm{referencia}|)$. Coincidir en una batería finita no demuestra la fórmula para todas las formas.`} />
    </div>
  </Widget>;
}
