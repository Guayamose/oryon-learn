import { useState } from 'react';
import { Legend, Readout, Select, Widget, num, rng } from '@/widgets/kit';

type Matrix = number[][];
type Mode = 'float64' | 'float32' | 'order' | 'tf32' | 'sum' | 'zero' | 'bias';
type Gradients = { W1: Matrix; b1: number[]; W2: Matrix; b2: number[] };
const B = 16;
const EPS = 1e-8;
const colors = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)', 'var(--viz-4)', 'var(--viz-5)', 'var(--viz-6)'];
const limits = [1e-7, 1e-5, 1e-3, 1e-1, 1, Infinity];
const labels = ['< 10⁻⁷', '10⁻⁷ a 10⁻⁵', '10⁻⁵ a 10⁻³', '10⁻³ a 10⁻¹', '10⁻¹ a 1', '≥ 1'];

// Datos de una sola red explícita; la primera preactivación se construye exactamente en cero.
function sample() {
  const random = rng(913);
  const matrix = (rows: number, cols: number) => Array.from({ length: rows }, () => Array.from({ length: cols }, () => random.uniform() * 2 - 1));
  const X = matrix(B, 4), W1 = matrix(4, 8), W2 = matrix(8, 3);
  const b1 = Array.from({ length: 8 }, () => (random.uniform() - 0.5) * 0.4);
  const b2 = Array.from({ length: 3 }, () => (random.uniform() - 0.5) * 0.4);
  X[0] = [1, 0, 0, 0]; W1[0][0] = 0.25; b1[0] = -0.25;
  const y = Array.from({ length: B }, (_, i) => i % 3);
  return { X, W1, b1, W2, b2, y };
}
const DATA = sample();
const transpose = (a: Matrix): Matrix => a[0].map((_, j) => a.map(row => row[j]));
const flatten = (a: Matrix | number[]): number[] => a.flat() as number[];

// Modelo TF32: redondeo al par de float32 a 10 bits de fracción, para números normales o cero.
const bits = new DataView(new ArrayBuffer(4));
function tf32(x: number): number {
  bits.setFloat32(0, x, false);
  const original = bits.getUint32(0, false);
  const sign = original & 0x80000000;
  const magnitude = original & 0x7fffffff;
  const rounded = (magnitude + 0xfff + ((magnitude >>> 13) & 1)) & 0x7fffe000;
  bits.setUint32(0, (sign | rounded) >>> 0, false);
  return bits.getFloat32(0, false);
}

/** Simula el backward de una red con redondeo explícito o un error deliberado. */
function gradients(mode: Mode): Gradients {
  const single = mode === 'float32' || mode === 'order' || mode === 'tf32';
  const round = (v: number) => single ? Math.fround(v) : v;
  const matmul = (a: Matrix, b: Matrix): Matrix => a.map(row => b[0].map((_, j) => {
    let s = 0;
    for (let n = 0; n < row.length; n++) {
      const k = mode === 'order' ? row.length - 1 - n : n;
      const x = mode === 'tf32' ? tf32(row[k]) : round(row[k]);
      const y = mode === 'tf32' ? tf32(b[k][j]) : round(b[k][j]);
      s = round(s + round(x * y));
    }
    return s;
  }));
  const addBias = (a: Matrix, b: number[]): Matrix => a.map(row => row.map((v, j) => round(v + round(b[j]))));
  const sumRows = (a: Matrix): number[] => a[0].map((_, j) => {
    let s = 0;
    for (let n = 0; n < a.length; n++) {
      const i = mode === 'order' ? a.length - 1 - n : n;
      s = round(s + a[i][j]);
    }
    return s;
  });
  const z = addBias(matmul(DATA.X, DATA.W1), DATA.b1);
  const h = z.map(row => row.map(v => Math.max(0, v)));
  const logits = addBias(matmul(h, DATA.W2), DATA.b2);
  const probabilities = logits.map(row => {
    const max = Math.max(...row);
    const e = row.map(v => round(Math.exp(round(v - max))));
    const total = e.reduce((a, b) => round(a + b), 0);
    return e.map(v => round(v / total));
  });
  const d2 = probabilities.map((row, i) => row.map((v, j) => round(round(v - (j === DATA.y[i] ? 1 : 0)) / (mode === 'sum' ? 1 : B))));
  const W2 = matmul(transpose(h), d2);
  const b2 = mode === 'bias' ? [...d2[0]] : sumRows(d2);
  const dh = matmul(d2, transpose(DATA.W2));
  const d1 = dh.map((row, i) => row.map((v, j) => round(v * (z[i][j] > 0 || (mode === 'zero' && z[i][j] === 0) ? 1 : 0))));
  const W1 = matmul(transpose(DATA.X), d1);
  const b1 = mode === 'bias' ? [...d1[0]] : sumRows(d1);
  return { W1, b1, W2, b2 };
}

const descriptions: Record<Mode, string> = {
  float64: 'Comparamos la misma regla en float64 consigo misma: sirve de control.',
  float32: 'Comparamos el modelo float32, con redondeo tras producto y suma, con float64. La precisión finita puede alterar los gradientes.',
  order: 'Comparamos dos ejecuciones float32 que recorren los índices de productos y reducciones en orden opuesto. La suma flotante no es asociativa.',
  tf32: 'Modelo ilustrativo: redondeamos los operandos de cada producto matricial float32 a 10 bits de fracción y acumulamos en float32. No es una medición ni reproduce necesariamente el orden o el kernel de una GPU.',
  sum: 'Se usa pérdida suma en lugar de pérdida media. Todos los gradientes de parámetros son B veces los de referencia.',
  zero: 'Se cambia la convención de la derivada ReLU en cero de 0 a 1. El ejemplo incluye una preactivación exactamente cero.',
  bias: 'Dejar dZ sin reducir produce forma (B,k), incompatible con bias (k,). La variante representable que mostramos conserva solo la primera fila: la forma encaja, pero descarta aportes.',
};

/** Histogramas calculados a partir de un MLP fijo, con modelos de precisión y errores locales explícitos. */
export default function ParitySignatures({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const englishDescriptions: Record<Mode, string> = {
    float64: 'We compare the same float64 rule with itself as a control.',
    float32: 'We compare the float32 model, rounding after multiplication and addition, with float64. Finite precision can alter gradients.',
    order: 'We compare two float32 runs traversing product and reduction indices in opposite orders. Floating-point addition is not associative.',
    tf32: 'Illustrative model: operands of each float32 matrix multiplication are rounded to 10 fraction bits and accumulated in float32. This is not a measurement and need not reproduce a GPU kernel or order.',
    sum: 'Sum loss replaces mean loss. All parameter gradients are B times the reference.',
    zero: 'The ReLU derivative convention at zero changes from 0 to 1. The example includes an exactly zero preactivation.',
    bias: 'Leaving dZ unreduced gives shape (B,k), incompatible with bias (k,). The representable variant shown retains only the first row: the shape matches but discards contributions.',
  };
  const [mode, setMode] = useState<Mode>('float32');
  const reference = gradients(mode === 'order' || mode === 'tf32' ? 'float32' : 'float64');
  const candidate = gradients(mode);
  const keys: (keyof Gradients)[] = ['W1', 'b1', 'W2', 'b2'];
  const rows = keys.map(key => {
    const a = flatten(reference[key]), b = flatten(candidate[key]);
    const errors = a.map((v, i) => Math.abs(b[i] - v) / Math.max(Math.abs(v), EPS));
    const bins = limits.map(() => 0);
    errors.forEach(e => { const index = limits.findIndex(limit => e < limit); bins[index < 0 ? bins.length - 1 : index]++; });
    return { key, bins, count: errors.length, max: Math.max(...errors) };
  });
  const worst = Math.max(...rows.map(row => row.max));
  return <Widget layout="bottom"
    hint={en ? 'Choose a discrepancy and compare distributions by parameter. Matching shapes and error magnitude tell different stories.' : 'Elige una discrepancia y compara las distribuciones por parámetro. Las coincidencias de forma y la magnitud del error cuentan historias distintas.'}
    onReset={() => setMode('float32')}
    controls={<Select<Mode> label={en ? 'Case' : 'Caso'} value={mode} onChange={setMode} options={[
      { value: 'float64', label: en ? 'Float64 control' : 'Control float64' },
      { value: 'float32', label: en ? 'Float32 versus float64' : 'Float32 frente a float64' },
      { value: 'order', label: en ? 'Float32 reduction order' : 'Orden de reducción float32' },
      { value: 'tf32', label: en ? 'Simplified TF32' : 'TF32 simplificado' },
      { value: 'sum', label: en ? 'Sum instead of mean' : 'Suma en vez de media' },
      { value: 'zero', label: en ? 'ReLU at zero: 1 versus 0' : 'ReLU en cero: 1 frente a 0' },
      { value: 'bias', label: en ? 'Bias: first row only' : 'Bias: solo primera fila' },
    ]} />}
    readouts={<>
      <Readout label={en ? 'Batch B' : 'Lote B'} value={String(B)} />
      <Readout label={en ? 'Components compared' : 'Componentes comparadas'} value={String(rows.reduce((s, row) => s + row.count, 0))} />
      <Readout label={en ? 'Maximum relative error' : 'Error relativo máximo'} value={worst === 0 ? '0' : worst < 0.001 ? worst.toExponential(2) : num(worst, 4)} emphasis />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}><strong style={{ color: 'var(--ink)' }}>{en ? 'Model calculated in the figure, not a PyTorch measurement.' : 'Modelo calculado en la figura, no medición de PyTorch.'}</strong> {en ? 'A 4-8-3 network with ReLU and mean cross-entropy uses weights and data generated with seed 913; the first sample forces one preactivation to zero. The graph and rules are in this widget.' : 'Una red 4-8-3, ReLU y entropía cruzada media usa pesos y datos generados por la semilla 913; la primera muestra fuerza una preactivación a cero. El grafo y las reglas están en este widget.'}</p>
      <p style={{ margin: '0 0 0.6rem' }}>{en ? englishDescriptions[mode] : descriptions[mode]}</p>
      <p style={{ margin: '0 0 0.5rem', fontSize: 'var(--text-sm)' }}>{en ? 'Each bar is a histogram of gradient components. The metric is |variant − reference| / max(|reference|, 10⁻⁸); the floor prevents division by zero but can make the relative error of a tiny component large.' : 'Cada barra es un histograma de componentes del gradiente. La métrica es |variante − referencia| / max(|referencia|, 10⁻⁸); el suelo evita dividir por cero, pero puede hacer grande el error relativo de un componente diminuto.'}</p>
      <Legend items={labels.map((label, i) => ({ label: en ? label.replace(' a ', ' to ') : label, color: colors[i], kind: 'area' as const }))} />
      <div style={{ display: 'grid', gap: '0.8rem', marginTop: '0.7rem' }}>
        {rows.map(row => <div key={row.key}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.25rem', fontSize: 'var(--text-sm)' }}><strong style={{ color: 'var(--ink)' }}>{row.key}</strong><span>{row.count} {en ? 'components · maximum' : 'componentes · máximo'} {row.max === 0 ? '0' : row.max < 0.001 ? row.max.toExponential(2) : num(row.max, 4)}</span></div>
          <div role="img" aria-label={`${row.key}: ${en ? 'frequencies by interval' : 'frecuencias por intervalo'} ${row.bins.join(', ')}`} style={{ display: 'flex', height: '1rem', marginTop: '0.25rem', background: 'var(--surface-2)', borderRadius: '0.2rem', overflow: 'hidden' }}>
            {row.bins.map((n, i) => <div key={i} style={{ width: `${100 * n / row.count}%`, background: colors[i] }} />)}
          </div>
          <div style={{ fontSize: 'var(--text-sm)', marginTop: '0.2rem' }}>{en ? 'Counts by interval, in legend order' : 'Recuentos por intervalo, en el orden de la leyenda'}: {row.bins.join(' · ')}</div>
        </div>)}
      </div>
      <p style={{ margin: '0.7rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'A signature suggests where to investigate but does not conclusively identify a cause. Reduction or precision differences can concentrate in components near zero; a bug can appear small on some data. Also check shapes, absolute errors, and results on more inputs.' : 'Una firma sugiere dónde investigar, pero no identifica una causa de forma concluyente. Las diferencias por reducción o precisión pueden concentrarse en componentes cercanos a cero; un bug puede parecer pequeño en algunos datos. Comprueba también formas, errores absolutos y resultados en más entradas.'}</p>
    </div>
  </Widget>;
}
