import { useState } from 'react';
import { Curve, Legend, Player, Plot, PointMark, Readout, RichText, Segment, Slider, Toggle, Widget, num, useStepper, type Vec2 } from '@/widgets/kit';

const DEPTHS = 8;
const relu = (x: number) => Math.max(0, x);
const tent = (x: number) => 2 * relu(x) - 4 * relu(x - 0.5) + 2 * relu(x - 1);
function iterate(x: number, k: number): number {
  let value = x;
  for (let i = 0; i < k; i++) value = tent(value);
  return value;
}

/** Evalúa exactamente los extremos de cada tramo diádico de la tienda compuesta. */
function vertices(k: number): Vec2[] {
  const pieces = 2 ** k;
  return Array.from({ length: pieces + 1 }, (_, i) => {
    const x = i / pieces;
    return [x, iterate(x, k)];
  });
}

/** Cada composición de la tienda duplica los tramos y fuerza más codos a una red ReLU de una capa. */
export default function SawtoothDepth({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const stepper = useStepper(DEPTHS, { interval: 1100 });
  const [x, setX] = useState(0.3);
  const [previous, setPrevious] = useState(true);
  const k = stepper.step + 1;
  const pieces = 2 ** k;
  const bends = pieces - 1;
  const y = iterate(x, k);
  // A partir de 128 tramos, mostrarlos todos en móvil los convierte en una mancha.
  const zoom = k >= 7;
  const first = Math.max(0, Math.min(pieces - 4, Math.floor(x * pieces) - 2));
  const detailStart = first / pieces;
  const detailEnd = (first + 4) / pieces;
  const padding = 0.15 / pieces;
  const domain: [number, number] = zoom ? [detailStart - padding, detailEnd + padding] : [-0.02, 1.02];

  return <Widget
    hint={en ? 'Advance one composition at a time. Move x to follow its value and compare with the previous stage.' : 'Avanza una composición cada vez. Mueve x para seguir su valor y compara con la etapa anterior.'}
    onReset={() => { stepper.reset(); setX(0.3); setPrevious(true); }}
    controls={<>
      <Slider label={en ? 'Input $x$' : 'Entrada $x$'} value={x} min={0} max={1} step={0.001} onChange={setX} format={(v) => num(v, 3)} />
      <Toggle label={en ? 'Show previous stage' : 'Mostrar etapa anterior'} checked={previous} onChange={setPrevious} />
    </>}
    readouts={<>
      <Readout label={en ? 'Compositions $k$' : 'Composiciones $k$'} value={String(k)} />
      <Readout label={en ? 'Pieces on $[0,1]$' : 'Tramos en $[0,1]$'} value={String(pieces)} emphasis />
      <Readout label={en ? 'Interior bends' : 'Codos interiores'} value={String(bends)} />
      <Readout label={en ? 'ReLUs needed in one layer' : 'ReLU necesarias en una capa'} value={`≥ ${bends}`} />
      <Readout label="$T^k(x)$" value={num(y, 4)} color="var(--viz-5)" />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.6rem' }}><RichText text={en ? String.raw`The tent $T(x)=2\operatorname{ReLU}(x)-4\operatorname{ReLU}(x-\tfrac12)+2\operatorname{ReLU}(x-1)$ rises from 0 to 1 and falls to 0 on $[0,1]$. $T^k$ means composing it $k$ times, not raising its value to the $k$th power.` : String.raw`La tienda $T(x)=2\operatorname{ReLU}(x)-4\operatorname{ReLU}(x-\tfrac12)+2\operatorname{ReLU}(x-1)$ sube de 0 a 1 y baja a 0 en $[0,1]$. $T^k$ significa componerla $k$ veces, no elevar su valor a la potencia $k$.`} /></p>
      <Player stepper={stepper} label={(s) => `k = ${s + 1}`} />
      <div style={{ paddingTop: '0.6rem' }}><Legend items={[
        { label: en ? 'Current composition $T^k$' : 'Composición actual $T^k$', color: 'var(--viz-1)', kind: 'line' },
        ...(previous ? [{ label: en ? 'Previous stage $T^{k-1}$' : 'Etapa anterior $T^{k-1}$', color: 'var(--ink-2)', kind: 'dash' as const }] : []),
      ]} /></div>
      {zoom && <p style={{ margin: '0.4rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'Detail of four pieces around x: [' : 'Detalle de cuatro tramos alrededor de x: ['}{num(detailStart, 5)}, {num(detailEnd, 5)}]{en ? '. The plot adds a margin; counts refer to all of [0, 1].' : '. El gráfico añade un margen; los contadores se refieren a todo [0, 1].'}</p>}
      <Plot x={domain} y={[-0.08, 1.1]} equal={false} height={290} grid="major" xStep={zoom ? 2 / pieces : 0.25} yStep={0.25} margin={{ bottom: 28, left: 38, right: 18, top: 12 }} xLabel="x" ariaLabel={en ? 'Plot of the iterated tent function composition' : 'Gráfica de la composición iterada de la función tienda'}>
        {previous && <Curve points={vertices(k - 1)} color="var(--ink-2)" width={1.5} dashed />}
        <Curve points={vertices(k)} color="var(--viz-1)" width={2.25} />
        <Segment from={[x, 0]} to={[x, y]} color="var(--viz-5)" dashed />
        <PointMark at={[x, y]} color="var(--viz-5)" r={5} />
      </Plot>
      <p style={{ margin: '0.4rem 0 0' }}><RichText text={en ? String.raw`Each piece of $T^k$ traverses $[0,1]$ once. Applying $T$ divides it in two: by induction there are $2^k$ pieces and $2^k-1$ interior bends. A single layer with $m$ ReLUs has at most $m$ bends on the line, even with a direct affine output. To represent this function exactly on $[0,1]$ it needs $m\ge 2^k-1$.` : String.raw`Cada tramo de $T^k$ recorre $[0,1]$ una vez. Al aplicarle $T$, lo divide en dos: por inducción hay $2^k$ tramos y $2^k-1$ codos interiores. Una sola capa con $m$ ReLU tiene como máximo $m$ codos en la recta, también si se permite una salida afín directa. Para representar exactamente esta función en $[0,1]$ necesita $m\ge 2^k-1$.`} /></p>
      <p style={{ margin: '0.4rem 0 0', fontSize: 'var(--text-sm)' }}>{en ? 'The neuron count is a lower bound for exact representation, not a claim about approximation error or the exact minimum across all architectures. Each composition uses at most three ReLUs; chaining them gives a construction of width 3 and k hidden layers.' : 'La cifra de neuronas es una cota inferior para representación exacta, no una afirmación sobre error aproximado ni el mínimo exacto de todas las arquitecturas. Cada composición usa como máximo tres ReLU; al encadenarlas se obtiene una construcción de anchura 3 y k capas ocultas.'}</p>
    </div>
  </Widget>;
}
