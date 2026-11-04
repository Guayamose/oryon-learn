import { useMemo, useState } from 'react';
import { Button, LineChart, Readout, Slider, Widget, num } from '@/widgets/kit';

type Curves = { flat: [number, number][]; residual: [number, number][]; flatInput: number; residualInput: number };

/** En cada bloque escalar se usa el mismo Jacobiano a: a en la red plana, 1+a en la residual. */
function simulate(depth: number, a: number): Curves {
  const curve = (factor: number): [number, number][] => {
    if (factor === 0) return [[depth, 0]];
    return Array.from({ length: depth + 1 }, (_, layer) => [layer, (depth - layer) * Math.log10(Math.abs(factor))] as [number, number]);
  };
  return { flat: curve(a), residual: curve(1 + a), flatInput: Math.abs(a) ** depth, residualInput: Math.abs(1 + a) ** depth };
}

function scientific(x: number): string {
  if (x === 0) return '0';
  if (x >= 0.001 && x < 10000) return num(x, 3);
  return x.toExponential(3).replace('-', '−');
}

/** Compara el producto de Jacobianos de una cadena escalar plana con el de una residual. */
export default function GradientHighway() {
  const [depth, setDepth] = useState(50), [first, setFirst] = useState(0.02), [last, setLast] = useState(-0.03), [progress, setProgress] = useState(0);
  const a = Number((first + (last - first) * progress / 100).toFixed(4));
  const result = useMemo(() => simulate(depth, a), [depth, a]);
  const cancelResidual = 1 + a === 0, cancelFlat = a === 0;
  const reset = () => { setDepth(50); setFirst(0.02); setLast(-0.03); setProgress(0); };
  return <Widget layout="bottom" hint="Mueve el estado hipotético o fuerza la cancelación para comprobar el límite del atajo." onReset={reset}
    controls={<><Slider label="Número de bloques" min={1} max={100} step={1} value={depth} onChange={setDepth} format={v => String(v)}/><Slider label="Derivada inicial del residuo a" min={-1.5} max={0.5} step={0.01} value={first} onChange={setFirst} format={v => num(v, 2)}/><Slider label="Derivada final hipotética" min={-1.5} max={0.5} step={0.01} value={last} onChange={setLast} format={v => num(v, 2)}/><Slider label="Interpolación entre estados" min={0} max={100} step={1} value={progress} onChange={setProgress} format={v => `${v} %`}/><Button onClick={() => { setFirst(-1); setLast(-1); setProgress(0); }}>Ejemplo de cancelación</Button></>}
    readouts={<><Readout label="Derivada a en este estado" value={num(a, 4)} emphasis/><Readout label="Gradiente plano en la entrada" value={scientific(result.flatInput)}/><Readout label="Gradiente residual en la entrada" value={scientific(result.residualInput)}/></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>Cadena escalar simplificada, con el mismo parámetro en todos los bloques y gradiente de salida igual a uno. La curva muestra el logaritmo decimal de la magnitud del gradiente en cada profundidad. La interpolación permite explorar estados hipotéticos: no simula ni mide entrenamiento.</p>
    <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>log10 de la magnitud del gradiente</div>
    <LineChart height={250} series={[{ name: 'Red plana', points: result.flat, color: 'var(--viz-1)' }, { name: 'Red residual', points: result.residual, color: 'var(--viz-2)' }]} x={{ label: 'Profundidad del estado', domain: [0, depth] }} y={{ format: v => num(v, Math.abs(v) < 1 ? 1 : 0) }}/>
    {(cancelFlat || cancelResidual) && <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{cancelFlat ? 'En la red plana a = 0: el gradiente es exactamente cero antes del último estado.' : 'En la red residual 1 + a = 0: el gradiente es exactamente cero antes del último estado.'} El logaritmo de cero no existe, por eso esa curva solo muestra el punto de salida.</p>}
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>La magnitud no muestra el signo: un factor negativo invierte el signo en cada bloque. Valores por encima de 0 en el eje vertical indican amplificación; valores por debajo, atenuación.</p>
    <details style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}><summary style={{ cursor: 'pointer', color: 'var(--ink)', fontWeight: 600 }}>Modelo y límites</summary><p>En la red plana, xₗ₊₁ = a xₗ; en la residual, xₗ₊₁ = xₗ + a xₗ. Para L bloques y derivada de salida igual a uno, las magnitudes en el estado l son |a|<sup>L−l</sup> y |1 + a|<sup>L−l</sup>. El control interpola linealmente entre los dos valores de a elegidos.</p><p>El atajo aporta un sumando identidad al Jacobiano de cada bloque, pero el residuo puede cancelarlo: con a = −1 la derivada total es cero. También puede amplificar el gradiente. Una red real tiene matrices, activaciones y Jacobianos distintos por capa; una ReLU tras la suma o una proyección modifican el camino. Esta figura no demuestra que una ResNet mantenga siempre la norma.</p></details>
  </Widget>;
}
