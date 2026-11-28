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
export default function GradientHighway({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const tr = (es: string, en: string) => locale === 'en' ? en : es;
  const globalsEn: Record<string, string> = {};
  const [depth, setDepth] = useState(50), [first, setFirst] = useState(0.02), [last, setLast] = useState(-0.03), [progress, setProgress] = useState(0);
  const a = Number((first + (last - first) * progress / 100).toFixed(4));
  const result = useMemo(() => simulate(depth, a), [depth, a]);
  const cancelResidual = 1 + a === 0, cancelFlat = a === 0;
  const reset = () => { setDepth(50); setFirst(0.02); setLast(-0.03); setProgress(0); };
  return <Widget locale={locale} layout="bottom" hint={tr("Mueve el estado hipotético o fuerza la cancelación para comprobar el límite del atajo.", "Change the hypothetical state or force cancellation to test the shortcut's limit.")} onReset={reset}
    controls={<><Slider label={tr("Número de bloques", "Number of blocks")} min={1} max={100} step={1} value={depth} onChange={setDepth} format={v => String(v)}/><Slider label={tr("Derivada inicial del residuo a", "Initial residual derivative a")} min={-1.5} max={0.5} step={0.01} value={first} onChange={setFirst} format={v => num(v, 2)}/><Slider label={tr("Derivada final hipotética", "Hypothetical final derivative")} min={-1.5} max={0.5} step={0.01} value={last} onChange={setLast} format={v => num(v, 2)}/><Slider label={tr("Interpolación entre estados", "Interpolation between states")} min={0} max={100} step={1} value={progress} onChange={setProgress} format={v => `${v} %`}/><Button onClick={() => { setFirst(-1); setLast(-1); setProgress(0); }}>{tr("Ejemplo de cancelación", "Cancellation example")}</Button></>}
    readouts={<><Readout label={tr("Derivada a en este estado", "Derivative a in this state")} value={num(a, 4)} emphasis/><Readout label={tr("Gradiente plano en la entrada", "Plain input gradient")} value={scientific(result.flatInput)}/><Readout label={tr("Gradiente residual en la entrada", "Residual input gradient")} value={scientific(result.residualInput)}/></>}>
    <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-2)' }}>{tr("Cadena escalar simplificada, con el mismo parámetro en todos los bloques y gradiente de salida igual a uno. La curva muestra el logaritmo decimal de la magnitud del gradiente en cada profundidad. La interpolación permite explorar estados hipotéticos: no simula ni mide entrenamiento.", "Simplified scalar chain with the same parameter in every block and output gradient equal to one. The curve shows the base-10 logarithm of gradient magnitude at each depth. Interpolation explores hypothetical states; it does not simulate or measure training.")}</p>
    <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{tr("log10 de la magnitud del gradiente", "log10 gradient magnitude")}</div>
    <LineChart height={250} series={[{ name: tr("Red plana", "Plain network"), points: result.flat, color: 'var(--viz-1)' }, { name: tr("Red residual", "Residual network"), points: result.residual, color: 'var(--viz-2)' }]} x={{ label: tr("Profundidad del estado", "State depth"), domain: [0, depth] }} y={{ format: v => num(v, Math.abs(v) < 1 ? 1 : 0) }}/>
    {(cancelFlat || cancelResidual) && <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{cancelFlat ? tr("En la red plana a = 0: el gradiente es exactamente cero antes del último estado.", "In the plain network a = 0: the gradient is exactly zero before the final state.") : tr("En la red residual 1 + a = 0: el gradiente es exactamente cero antes del último estado.", "In the residual network 1 + a = 0: the gradient is exactly zero before the final state.")} {tr(" El logaritmo de cero no existe, por eso esa curva solo muestra el punto de salida.", " The logarithm of zero is undefined, so that curve only shows the output point.")}</p>}
    <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}>{tr("La magnitud no muestra el signo: un factor negativo invierte el signo en cada bloque. Valores por encima de 0 en el eje vertical indican amplificación; valores por debajo, atenuación.", "Magnitude does not show sign: a negative factor reverses sign in each block. Values above 0 on the vertical axis indicate amplification; values below it indicate attenuation.")}</p>
    <details style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-2)' }}><summary style={{ cursor: 'pointer', color: 'var(--ink)', fontWeight: 600 }}>{tr("Modelo y límites", "Model and limits")}</summary><p>{tr("En la red plana, xₗ₊₁ = a xₗ; en la residual, xₗ₊₁ = xₗ + a xₗ. Para L bloques y derivada de salida igual a uno, las magnitudes en el estado l son |a|", "In the plain network, xₗ₊₁ = a xₗ; in the residual network, xₗ₊₁ = xₗ + a xₗ. For L blocks and output derivative one, the magnitudes at state l are |a|")}<sup>L−l</sup> {tr(" y |1 + a|", " and |1 + a|")}<sup>L−l</sup>{tr(". El control interpola linealmente entre los dos valores de a elegidos.", ". The control interpolates linearly between the two selected values of a.")}</p><p>{tr("El atajo aporta un sumando identidad al Jacobiano de cada bloque, pero el residuo puede cancelarlo: con a = −1 la derivada total es cero. También puede amplificar el gradiente. Una red real tiene matrices, activaciones y Jacobianos distintos por capa; una ReLU tras la suma o una proyección modifican el camino. Esta figura no demuestra que una ResNet mantenga siempre la norma.", "The shortcut adds an identity term to each block's Jacobian, but the residual can cancel it: at a = −1 the total derivative is zero. It can also amplify the gradient. A real network has matrices, activations and Jacobians that vary by layer; a ReLU after addition or a projection changes the path. This figure does not establish that a ResNet always preserves the norm.")}</p></details>
  </Widget>;
}
