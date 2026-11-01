import { useMemo, useState } from 'react';
import { Readout, Slider, Widget, rng, useNarrow } from '@/widgets/kit';

const SIDE = 48;
const COLORS = Array.from({ length: 8 }, (_, i) => `var(--viz-${i + 1})`);
type Layer = { W: number[][]; b: number[] };
type Model = { layers: Layer[]; output: number[]; outputBias: number };
type MapResult = { cells: number[]; patterns: number; ambiguous: number; parameters: number };

/** Red 2 → anchura repetida → 1, con pesos normales reproducibles y bias ocultos de escala 0.4. */
function model(width: number, depth: number, seed: number): Model {
  const r = rng(seed);
  const layers: Layer[] = [];
  for (let l = 0; l < depth; l++) {
    const input = l === 0 ? 2 : width;
    layers.push({
      W: Array.from({ length: input }, () => Array.from({ length: width }, () => r.normal() / Math.sqrt(input))),
      b: Array.from({ length: width }, () => 0.4 * r.normal()),
    });
  }
  return { layers, output: Array.from({ length: width }, () => r.normal() / Math.sqrt(width)), outputBias: 0.4 * r.normal() };
}

function hash(key: string) {
  let result = 2166136261;
  for (let i = 0; i < key.length; i++) result = Math.imul(result ^ key.charCodeAt(i), 16777619);
  return result >>> 0;
}

/** Cada celda representa el patrón en su centro; no se calcula un arreglo exacto de regiones. */
function evaluate(width: number, depth: number, seed: number): MapResult {
  const network = model(width, depth, seed);
  const cells: number[] = [];
  const patterns = new Set<string>();
  let ambiguous = 0;
  for (let row = 0; row < SIDE; row++) {
    for (let col = 0; col < SIDE; col++) {
      let h = [-1 + 2 * (col + 0.5) / SIDE, 1 - 2 * (row + 0.5) / SIDE];
      let pattern = '';
      let nearBoundary = false;
      for (const layer of network.layers) {
        const z = layer.b.map((b, j) => b + h.reduce((sum, x, i) => sum + x * layer.W[i][j], 0));
        for (const value of z) {
          if (Math.abs(value) < 1e-10) nearBoundary = true;
          pattern += value > 0 ? '1' : '0';
        }
        h = z.map((value) => Math.max(0, value));
      }
      if (nearBoundary) {
        ambiguous++;
        cells.push(-1);
      } else {
        patterns.add(pattern);
        cells.push(hash(pattern) % COLORS.length);
      }
    }
  }
  const parameters = network.layers.reduce((total, layer) => total + layer.W.length * width + layer.b.length, 0) + network.output.length + 1;
  return { cells, patterns: patterns.size, ambiguous, parameters };
}

function MapPanel({ label, width, depth, result }: { label: string; width: number; depth: number; result: MapResult }) {
  return <div style={{ minWidth: 0 }}>
    <div style={{ color: 'var(--ink)', fontWeight: 650, fontSize: '0.875rem', marginBottom: '0.4rem' }}>{label}: {depth} {depth === 1 ? 'capa oculta' : 'capas ocultas'} de {width}</div>
    <svg viewBox={`0 0 ${SIDE} ${SIDE}`} role="img" aria-label={`${label}: mapa de patrones de activación en una cuadrícula`} shapeRendering="crispEdges" style={{ width: '100%', height: 'auto', aspectRatio: '1', display: 'block', border: '1px solid var(--line)' }}>
      {result.cells.map((color, i) => <rect key={i} x={i % SIDE} y={Math.floor(i / SIDE)} width={1} height={1} fill={color < 0 ? 'var(--ink-3)' : COLORS[color]} />)}
    </svg>
    <div style={{ fontSize: '0.78rem', color: 'var(--ink-2)', display: 'flex', justifyContent: 'space-between', margin: '0.3rem 0 0.45rem' }}><span>x₁: −1 a 1</span><span>x₂: 1 arriba, −1 abajo</span></div>
    <Readout label="Patrones distintos muestreados" value={String(result.patterns)} emphasis />
    <Readout label="Parámetros con bias y salida" value={String(result.parameters)} />
    {result.ambiguous > 0 && <Readout label="Celdas cercanas a una frontera" value={String(result.ambiguous)} />}
  </div>;
}

export default function LinearRegionsMap() {
  const [widthA, setWidthA] = useState(9);
  const [depthA, setDepthA] = useState(1);
  const [widthB, setWidthB] = useState(3);
  const [depthB, setDepthB] = useState(3);
  const [seed, setSeed] = useState(28);
  const narrow = useNarrow();
  const a = useMemo(() => evaluate(widthA, depthA, seed), [widthA, depthA, seed]);
  const b = useMemo(() => evaluate(widthB, depthB, seed), [widthB, depthB, seed]);

  return <Widget
    layout="bottom"
    hint="Compara las dos redes y cambia la semilla. El presupuesto cuenta los bias y la salida, no solo las neuronas ocultas."
    onReset={() => { setWidthA(9); setDepthA(1); setWidthB(3); setDepthB(3); setSeed(28); }}
    controls={<>
      <Slider label="Anchura de A" min={2} max={10} step={1} value={widthA} onChange={setWidthA} />
      <Slider label="Capas ocultas de A" min={1} max={6} step={1} value={depthA} onChange={setDepthA} />
      <Slider label="Anchura de B" min={2} max={10} step={1} value={widthB} onChange={setWidthB} />
      <Slider label="Capas ocultas de B" min={1} max={6} step={1} value={depthB} onChange={setDepthB} />
      <Slider label="Semilla" min={1} max={50} step={1} value={seed} onChange={setSeed} />
    </>}
    readouts={<Readout label="Presupuesto de parámetros" value={a.parameters === b.parameters ? `Igual: ${a.parameters} en cada red` : `A: ${a.parameters}; B: ${b.parameters}`} />}
  >
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
      <MapPanel label="Red A" width={widthA} depth={depthA} result={a} />
      <MapPanel label="Red B" width={widthB} depth={depthB} result={b} />
    </div>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5, marginTop: '1rem' }}>
      Cada celda corresponde al centro de una casilla de la rejilla 48 × 48 en [−1, 1]². Su color codifica qué ReLU están activas en todas las capas ocultas; la paleta tiene solo ocho colores, así que patrones distintos pueden compartir color. Los puntos con una preactivación a menos de 10⁻¹⁰ de cero se señalan en gris y no se cuentan.
    </p>
    <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
      El número mostrado cuenta patrones distintos observados, no las regiones lineales exactas: la rejilla puede no atravesar algunas regiones y varios patrones pueden dar la misma aplicación afín de salida. Las redes tienen dos entradas, la anchura indicada en cada capa oculta y una salida afín. Cada peso se genera como una normal estándar dividida por la raíz del número de entradas de su capa, y cada bias como 0.4 veces una normal estándar; la semilla fija todos los sorteos. La configuración inicial elige una realización que ilustra el contraste, no demuestra una ventaja general de la profundidad. Cambia la semilla y compara también los presupuestos.
    </p>
  </Widget>;
}
