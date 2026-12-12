import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Legend, Plot, PointMark, Polygon, Segmented, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import data from './coupling-trained.json';

type Direction = 'generar' | 'normalizar';
type Layer = { axis: number; w1: number[]; b1: number[]; w2: number[][]; b2: number[] };
const layers: Layer[] = data.layers;

// El condicionador, el orden y los signos son los del laboratorio RealNVP.
function transform(input: Vec2, count: number, direction: Direction): { point: Vec2; logdet: number } {
  const point: Vec2 = [...input];
  let logdet = 0;
  for (let step = 0; step < count; step++) {
    const layer = layers[direction === 'generar' ? layers.length - 1 - step : step];
    const axis = layer.axis;
    const other = 1 - axis;
    let raw = layer.b2[0], shift = layer.b2[1];
    for (let j = 0; j < layer.w1.length; j++) {
      const h = Math.tanh(layer.w1[j] * point[axis] + layer.b1[j]);
      raw += h * layer.w2[j][0];
      shift += h * layer.w2[j][1];
    }
    const scale = Math.tanh(raw);
    if (direction === 'generar') {
      point[other] = point[other] * Math.exp(scale) + shift;
      logdet += scale;
    } else {
      point[other] = (point[other] - shift) * Math.exp(-scale);
      logdet -= scale;
    }
  }
  return { point, logdet };
}

const N = 8;
const EDGE = 16;
const GRID_MIN = -2;
const GRID_STEP = 4 / N;

function cells(count: number, direction: Direction) {
  return Array.from({ length: N * N }, (_, index) => {
    const x = GRID_MIN + (index % N) * GRID_STEP;
    const y = GRID_MIN + Math.floor(index / N) * GRID_STEP;
    const corners: Vec2[] = [[x, y], [x + GRID_STEP, y], [x + GRID_STEP, y + GRID_STEP], [x, y + GRID_STEP]];
    const boundary: Vec2[] = [];
    for (let side = 0; side < 4; side++) {
      const a = corners[side], b = corners[(side + 1) % 4];
      for (let k = 0; k < EDGE; k++) {
        const t = k / EDGE;
        boundary.push(transform([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], count, direction).point);
      }
    }
    const center = transform([x + GRID_STEP / 2, y + GRID_STEP / 2], count, direction);
    return { boundary, center: center.point, logdet: center.logdet };
  });
}

/** El mismo RealNVP entrenado por el laboratorio, evaluado capa a capa. */
export default function CouplingWarp({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [direction, setDirection] = useState<Direction>('generar');
  const [count, setCount] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const geometry = useMemo(() => {
    const inputs = (direction === 'generar' ? data.base_samples : data.dataset.validation_points) as Vec2[];
    return { cells: cells(count, direction), points: inputs.map(p => transform(p, count, direction).point) };
  }, [count, direction]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Step through the layers and switch direction to compare warping the Gaussian with normalizing the two-moons data." : "Avanza por las capas y cambia de sentido para comparar la deformación de la gaussiana con la normalización de las lunas."} onReset={() => { setDirection('generar'); setCount(0); }}
    controls={<>
      <Segmented label={en ? "Direction" : "Sentido"} value={direction} onChange={value => { setDirection(value); setCount(0); }} options={[{ value: 'generar', label: (en ? "Generate" : 'Generar') }, { value: 'normalizar', label: (en ? "Normalize data" : 'Normalizar datos') }]} />
      <Slider label={en ? "Applied layers" : "Capas aplicadas"} value={count} min={0} max={layers.length} step={1} onChange={setCount} />
    </>}
    readouts={<>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Applied layers" : "Capas aplicadas"}</span><br /><strong>{count} / {layers.length}</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Initial validation NLL" : "NLL de validación inicial"}</span><br /><strong>{num(data.training.validation_nll_before, 3)} nats</strong></div>
      <div><span style={{ color: 'var(--ink-2)' }}>{en ? "Final validation NLL" : "NLL de validación final"}</span><br /><strong>{num(data.training.validation_nll_after, 3)} nats</strong></div>
    </>}
  >
    <div style={{ minWidth: 0 }}>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', margin: '0 0 0.5rem' }}>{direction === 'generar' ? (en ? "Start from 256 standard Gaussian points and apply the base-to-data transformations in reverse order to the data-to-base traversal." : 'Partimos de 256 puntos de una gaussiana estándar y aplicamos las transformaciones de base a datos en orden inverso al recorrido de datos a base.') : (en ? "Start from 256 two-moons validation points and apply the data-to-noise layers in forward order." : 'Partimos de 256 puntos de validación de las dos lunas y aplicamos las capas de datos a ruido en orden directo.')}</p>
      <div style={{ maxWidth: 400, margin: '0 auto' }}>
        {mounted ? <Plot x={[-4, 4]} y={[-4, 4]} height={350} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Points and grid transformed by the RealNVP flow" : "Puntos y rejilla transformados por el flujo RealNVP"}>
          {geometry.cells.map((cell, i) => <Polygon key={i} points={cell.boundary} fill={cell.logdet >= 0 ? 'var(--viz-1)' : 'var(--viz-2)'} fillOpacity={Math.abs(cell.logdet) < 1e-12 ? 0 : 0.05 + 0.5 * Math.min(1, Math.abs(cell.logdet) / 3)} stroke="var(--line)" width={0.7} />)}
          {geometry.points.map((point, i) => <PointMark key={i} at={point} color="var(--viz-3)" r={2.2} />)}
        </Plot> : <div style={{ height: 350 }} />}
      </div>
      <div style={{ marginTop: '0.8rem' }}><Legend items={[{ label: (en ? "Local expansion: log |det J| > 0" : 'Expansión local: log |det J| > 0'), color: 'var(--viz-1)' }, { label: (en ? "Local contraction: log |det J| < 0" : 'Contracción local: log |det J| < 0'), color: 'var(--viz-2)' }, { label: (en ? "Transformed samples" : 'Muestras transformadas'), color: 'var(--viz-3)' }]} /></div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{en ? "The table gives the sign at each original cell center: + means expansion, − contraction, and 0 a log determinant within 10⁻¹² of zero. Row and column headings are the original coordinates before transformation. On narrow screens, scroll the table horizontally to see every column." : "La tabla muestra el signo en el centro original de cada celda: + indica expansión, − contracción y 0 un logaritmo del determinante a menos de 10⁻¹² de cero. Los encabezados de fila y columna son las coordenadas antes de la transformación. En pantallas estrechas, desplaza la tabla horizontalmente para ver todas las columnas."}</p>
      <div role="region" tabIndex={0} aria-label={en ? 'Scrollable table of local changes' : 'Tabla desplazable de cambios locales'} style={{ overflowX: 'auto' }}>
        <table aria-label={en ? 'Local change by original grid cell' : 'Cambio local por celda de la rejilla original'} style={{ display: 'table', width: '100%', minWidth: 450, tableLayout: 'fixed', textAlign: 'center', whiteSpace: 'nowrap', fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums' }}>
          <thead><tr><th scope="col" style={{ padding: '0.35em 1px', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>y \ x</th>{Array.from({ length: N }, (_, x) => <th scope="col" key={x} style={{ padding: '0.35em 1px' }}>{num(GRID_MIN + (x + 0.5) * GRID_STEP, 2)}</th>)}</tr></thead>
          <tbody>{Array.from({ length: N }, (_, row) => {
            const y = N - 1 - row;
            return <tr key={y}><th scope="row" style={{ padding: '0.35em 1px', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{num(GRID_MIN + (y + 0.5) * GRID_STEP, 2)}</th>{Array.from({ length: N }, (_, x) => {
              const value = geometry.cells[y * N + x].logdet;
              return <td key={x} style={{ padding: '0.35em 1px' }}>{Math.abs(value) < 1e-12 ? '0' : value > 0 ? '+' : '−'}</td>;
            })}</tr>;
          })}</tbody>
        </table>
      </div>
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', margin: '0.5rem 0 0' }}>
        {en ? <>The lab trains six affine layers with 16-unit networks on synthetic two-moons data with a noise standard deviation of 0.06. It uses an independent validation set and leaves the data unnormalized. The parameters and samples come from a recorded run in Pyodide (seed {data.seed}, {data.training.steps} steps). The mean NLL shows the full model before and after training, independently of the selected layer. The color of each cell uses the sum of log |det J| at the original cell center, a local measure. Line segments approximate the boundaries, the color saturates at magnitude 3, and the frame clips points outside the displayed domain.</> : <>El laboratorio entrena seis capas afines con redes de 16 unidades en dos lunas sintéticas con ruido de desviación 0,06; la validación es independiente y no se normalizan los datos. Los parámetros y las muestras proceden de una ejecución real del laboratorio en Pyodide (semilla {data.seed}, {data.training.steps} pasos). La NLL media corresponde al modelo completo, antes y después del entrenamiento, no a la etapa seleccionada. El color de cada celda evalúa la suma de log |det J| en su centro original: es una medida local, no el área integrada de la celda. Los bordes se aproximan con segmentos y la intensidad se satura a magnitud 3; el marco recorta puntos fuera del dominio visible.</>}
      </p>
    </div>
  </Widget>;
}
