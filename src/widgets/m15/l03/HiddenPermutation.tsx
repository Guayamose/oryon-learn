import { useState } from 'react';
import { Curve, InfiniteLine, Legend, Plot, PointMark, Polygon, Readout, RichText, Slider, Toggle, Widget, num, type Vec2 } from '@/widgets/kit';

type Network = { incoming: [number, number]; outgoing: [number, number] };
const A: Network = { incoming: [1, -1], outgoing: [1, -1] };
const EXAMPLES: Vec2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const POS = 'var(--viz-1)';
const NEG = 'var(--viz-8)';
const CURVE = 'var(--viz-5)';
const ALIGNED = 'var(--ink-2)';
const relu = (x: number) => Math.max(0, x);
const output = (net: Network, u: number) => net.outgoing[0] * relu(net.incoming[0] * u) + net.outgoing[1] * relu(net.incoming[1] * u);
const interpolate = (a: Network, b: Network, t: number): Network => ({
  incoming: [0, 1].map((i) => (1 - t) * a.incoming[i] + t * b.incoming[i]) as [number, number],
  outgoing: [0, 1].map((i) => (1 - t) * a.outgoing[i] + t * b.outgoing[i]) as [number, number],
});
const loss = (net: Network) => EXAMPLES.reduce((sum, [x1, x2]) => {
  const u = x1 + x2;
  return sum + (output(net, u) - u) ** 2;
}, 0) / EXAMPLES.length;
const signFill = (value: number) => Math.abs(value) < 1e-10 ? 'var(--surface-3)' : value > 0 ? POS : NEG;

/** Permutación y reescalado preservan una red ReLU, aunque interpolar sus parámetros puede elevar la pérdida. */
export default function HiddenPermutation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [swap, setSwap] = useState(true);
  const [alpha, setAlpha] = useState(1);
  const [fraction, setFraction] = useState(0.5);

  // Una neurona se reescala antes de permutar; se reordena también su peso de salida.
  const aligned: Network = { incoming: [alpha, -1], outgoing: [1 / alpha, -1] };
  const endpoint: Network = swap
    ? { incoming: [aligned.incoming[1], aligned.incoming[0]], outgoing: [aligned.outgoing[1], aligned.outgoing[0]] }
    : aligned;
  const current = interpolate(A, endpoint, fraction);
  const curve: Vec2[] = Array.from({ length: 101 }, (_, i) => [i / 100, loss(interpolate(A, endpoint, i / 100))]);
  const alignedCurve: Vec2[] = Array.from({ length: 101 }, (_, i) => [i / 100, loss(interpolate(A, aligned, i / 100))]);
  const maxLoss = Math.max(1, ...curve.map((p) => p[1]), ...alignedCurve.map((p) => p[1])) * 1.1;
  const now = loss(current);
  const plus = output(current, 1);
  const minus = output(current, -1);
  const extent = 1.3;
  const fillExtent = 100;

  return <Widget
    layout="bottom"
    hint={en ? 'Move the interpolation. At the endpoints the networks compute the same function; observe what happens between them and compare with the aligned curve.' : 'Mueve la interpolación. En los extremos las redes calculan lo mismo; observa qué pasa entre ellos y compara con la curva alineada.'}
    onReset={() => { setSwap(true); setAlpha(1); setFraction(0.5); }}
    controls={<>
      <Toggle label={en ? 'Permute endpoint neurons' : 'Permutar las neuronas del extremo'} checked={swap} onChange={setSwap} />
      <Slider label={en ? String.raw`Positive scale $\alpha$` : String.raw`Escala positiva $\alpha$`} value={alpha} min={0.5} max={2} step={0.05} onChange={setAlpha} />
      <Slider label={en ? 'Interpolation $t$' : 'Interpolación $t$'} value={fraction} min={0} max={1} step={0.01} onChange={setFraction} />
    </>}
    readouts={<>
      <Readout label={en ? 'Current loss' : 'Pérdida actual'} value={num(now, 3)} emphasis />
      <Readout label={en ? 'Output at $x_1+x_2=1$' : 'Salida en $x_1+x_2=1$'} value={num(plus, 3)} />
      <Readout label={en ? 'Output at $x_1+x_2=-1$' : 'Salida en $x_1+x_2=-1$'} value={num(minus, 3)} />
    </>}
  >
    <div style={{ padding: '0.4rem 0.55rem', color: 'var(--ink-2)' }}>
      <p style={{ margin: '0 0 0.5rem' }}><RichText text={en ? String.raw`Reference network: with $u=x_1+x_2$, it computes $h_1=\operatorname{ReLU}(u)$, $h_2=\operatorname{ReLU}(-u)$ and $f=h_1-h_2=u$. The other endpoint rescales the first neuron and, if you enable the switch, swaps both neurons together with their output weights.` : String.raw`Red de referencia: con $u=x_1+x_2$, calcula $h_1=\operatorname{ReLU}(u)$, $h_2=\operatorname{ReLU}(-u)$ y $f=h_1-h_2=u$. El otro extremo reescala la primera neurona y, si activas el interruptor, intercambia ambas neuronas junto con sus pesos de salida.`} /></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))', gap: '1rem' }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)' }}>{en ? 'Output of the interpolated network' : 'Salida de la red interpolada'}</strong>
          <Legend items={[
            { label: '$f>0$', color: POS, kind: 'area' }, { label: '$f<0$', color: NEG, kind: 'area' },
          ]} />
          <Plot x={[-extent, extent]} y={[-extent, extent]} height={240} ariaLabel={en ? 'Sign of the interpolated network output on the input plane' : 'Signo de la salida de la red interpolada en el plano de entrada'}>
            <Polygon points={[[-fillExtent, fillExtent], [fillExtent, -fillExtent], [fillExtent, fillExtent]]} fill={signFill(plus)} fillOpacity={0.2} stroke="var(--line)" />
            <Polygon points={[[-fillExtent, -fillExtent], [fillExtent, -fillExtent], [-fillExtent, fillExtent]]} fill={signFill(minus)} fillOpacity={0.2} stroke="var(--line)" />
            <InfiniteLine point={[0, 0]} direction={[1, -1]} color="var(--ink-2)" dashed />
            {EXAMPLES.map((p, i) => <PointMark key={i} at={p} color={p[0] + p[1] > 0 ? POS : NEG} r={5} />)}
          </Plot>
          <p style={{ margin: '0.25rem 0', fontSize: 'var(--text-sm)' }}>{en ? 'The points are the four examples. Gray indicates zero output; the dashed line is the reference network boundary.' : 'Los puntos son los cuatro ejemplos. Gris indica salida cero; la recta discontinua es la frontera de la red de referencia.'}</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <strong style={{ color: 'var(--ink)' }}>{en ? 'Loss during interpolation' : 'Pérdida al interpolar'}</strong>
          <Legend items={[
            { label: en ? 'Selected endpoint' : 'Extremo elegido', color: CURVE, kind: 'line' }, { label: en ? 'With aligned neurons' : 'Con neuronas alineadas', color: ALIGNED, kind: 'dash' },
          ]} />
          <Plot x={[0, 1]} y={[0, maxLoss]} equal={false} height={250} margin={{ bottom: 28, left: 32, right: 15 }} xLabel="t" yLabel={en ? 'MSE' : 'ECM'} ariaLabel={en ? 'Mean squared interpolation error on four examples' : 'Error cuadrático medio de la interpolación en cuatro ejemplos'}>
            <Curve points={curve} color={CURVE} width={2.5} />
            <Curve points={alignedCurve} color={ALIGNED} width={1.8} dashed />
            <PointMark at={[fraction, now]} color={CURVE} r={5} />
          </Plot>
          <p style={{ margin: '0.25rem 0', fontSize: 'var(--text-sm)' }}><RichText text={en ? 'MSE on $(1,0)$, $(0,1)$, $(-1,0)$ and $(0,-1)$, with target $u$. The dashed curve undoes the permutation before interpolation; it retains the rescaling.' : 'ECM sobre $(1,0)$, $(0,1)$, $(-1,0)$ y $(0,-1)$, con objetivo $u$. La curva discontinua deshace la permutación antes de interpolar; conserva el reescalado.'} /></p>
        </div>
      </div>
      <p style={{ marginBottom: 0 }}><RichText text={en ? String.raw`Endpoint equivalence follows because $\operatorname{ReLU}(\alpha u)=\alpha\operatorname{ReLU}(u)$ if $\alpha>0$. In the initial case, interpolation with permutation sets every weight to zero at $t=0.5$ and loss is 1; when aligned, both networks coincide. Alignment does not guarantee removal of barriers between arbitrary networks.` : String.raw`La equivalencia en los extremos se comprueba porque $\operatorname{ReLU}(\alpha u)=\alpha\operatorname{ReLU}(u)$ si $\alpha>0$. En el caso inicial, la interpolación con permutación anula todos los pesos en $t=0.5$ y la pérdida vale 1; al alinear, ambas redes coinciden. La alineación no garantiza eliminar barreras entre redes arbitrarias.`} /></p>
    </div>
  </Widget>;
}
