import { useState } from 'react';
import {
  Widget, Plot, InfiniteLine, PointMark, Draggable, Slider, Readout,
  Legend, RichText, num, useNarrow, type Vec2,
} from '@/widgets/kit';

type Example = { x: Vec2; label: 0 | 1; name: string };
type Unit = { angle: number; bias: number };
const DATA: Example[] = [
  { x: [0, 0], label: 0, name: '00' },
  { x: [1, 0], label: 1, name: '10' },
  { x: [0, 1], label: 1, name: '01' },
  { x: [1, 1], label: 0, name: '11' },
];
const POS = 'var(--viz-1)';
const NEG = 'var(--viz-8)';
const FIRST = 'var(--viz-4)';
const SECOND = 'var(--viz-3)';
const INIT1: Unit = { angle: 45, bias: 0 };
const INIT2: Unit = { angle: 45, bias: -1 };
const normal = (u: Unit): Vec2 => [Math.SQRT2 * Math.cos(u.angle * Math.PI / 180), Math.SQRT2 * Math.sin(u.angle * Math.PI / 180)];
const activation = (u: Unit, x: Vec2) => {
  const n = normal(u);
  return Math.max(0, n[0] * x[0] + n[1] * x[1] + u.bias);
};
const foot = (u: Unit): Vec2 => {
  const n = normal(u);
  return [-u.bias * n[0] / 2, -u.bias * n[1] / 2];
};
const handle = (u: Unit): Vec2 => {
  const p = foot(u);
  const n = normal(u);
  return [p[0] - 0.25 * n[1], p[1] + 0.25 * n[0]];
};

/** Dos neuronas ReLU recolocan las cuatro entradas de XOR en un espacio oculto de dimensión dos. */
export default function XorHidden({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [u1, setU1] = useState<Unit>(INIT1);
  const [u2, setU2] = useState<Unit>(INIT2);
  const [v1, setV1] = useState(1);
  const [v2, setV2] = useState(-2);
  const [b, setB] = useState(-0.5);
  const narrow = useNarrow();
  const mapped = DATA.map((e) => ({ ...e, h: [activation(u1, e.x), activation(u2, e.x)] as Vec2 }));
  const correct = mapped.filter((e) => (v1 * e.h[0] + v2 * e.h[1] + b > 0 ? 1 : 0) === e.label).length;
  const outNorm = v1 * v1 + v2 * v2;
  const hiddenMax = Math.max(2.5, ...mapped.flatMap((e) => e.h)) + 0.3;
  const groups: { h: Vec2; examples: typeof mapped }[] = [];
  for (const e of mapped) {
    const group = groups.find((g) => Math.hypot(g.h[0] - e.h[0], g.h[1] - e.h[1]) < 1e-8);
    if (group) group.examples.push(e);
    else groups.push({ h: e.h, examples: [e] });
  }
  const changeLine = (unit: Unit, set: (u: Unit) => void, point: Vec2) => {
    const n = normal(unit);
    set({ ...unit, bias: Math.max(-2, Math.min(2, -n[0] * point[0] - n[1] * point[1])) });
  };
  const changeAngle = (unit: Unit, set: (u: Unit) => void, angle: number) => set({ ...unit, angle });

  return (
    <Widget
      layout="bottom"
      hint={en ? 'Drag the line handles to move them. Rotate them with the sliders and adjust the output to test whether it separates the representations.' : 'Arrastra las asas de las rectas para desplazarlas. Gíralas con los deslizadores y ajusta la salida para probar si separa las representaciones.'}
      onReset={() => { setU1(INIT1); setU2(INIT2); setV1(1); setV2(-2); setB(-0.5); }}
      controls={<>
        <Slider label={en ? 'Neuron 1 angle' : 'Ángulo de la neurona 1'} value={u1.angle} min={-180} max={180} step={1} onChange={(a) => changeAngle(u1, setU1, a)} format={(a) => `${num(a, 0)}°`} color={FIRST} />
        <Slider label={en ? 'Neuron 2 angle' : 'Ángulo de la neurona 2'} value={u2.angle} min={-180} max={180} step={1} onChange={(a) => changeAngle(u2, setU2, a)} format={(a) => `${num(a, 0)}°`} color={SECOND} />
        <Slider label={en ? 'Output weight $v_1$' : 'Peso de salida $v_1$'} value={v1} min={-3} max={3} step={0.1} onChange={setV1} />
        <Slider label={en ? 'Output weight $v_2$' : 'Peso de salida $v_2$'} value={v2} min={-3} max={3} step={0.1} onChange={setV2} />
        <Slider label={en ? 'Output bias $c$' : 'Bias de salida $c$'} value={b} min={-2} max={2} step={0.1} onChange={setB} />
      </>}
      readouts={<>
        <Readout label={en ? 'Neuron 1 bias' : 'Bias de la neurona 1'} value={num(u1.bias, 2)} />
        <Readout label={en ? 'Neuron 2 bias' : 'Bias de la neurona 2'} value={num(u2.bias, 2)} />
        <Readout label={en ? 'Correct with this output' : 'Aciertos de esta salida'} value={`${correct} / 4`} emphasis />
        {mapped.map((e) => <Readout key={e.name} label={`h(${e.name})`} value={`(${num(e.h[0], 2)}, ${num(e.h[1], 2)})`} />)}
      </>}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 20rem), 1fr))', gap: '0.5rem' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, padding: '0.3rem' }}>{en ? 'Input: two activation lines' : 'Entrada: dos rectas de activación'}</div>
          <Plot x={[-0.8, 1.8]} y={[-0.8, 1.8]} height={narrow ? 280 : 300} grid="major" xLabel="x₁" yLabel="x₂" ariaLabel={en ? 'XOR inputs and lines of the two hidden neurons' : 'Entradas XOR y rectas de las dos neuronas ocultas'}>
            {[u1, u2].map((u, i) => {
              const n = normal(u);
              return <InfiniteLine key={i} point={foot(u)} direction={[-n[1], n[0]]} color={i ? SECOND : FIRST} width={2} dashed={i === 1} />;
            })}
            {DATA.map((e) => <PointMark key={e.name} at={e.x} color={e.label ? POS : NEG} r={6} label={e.name} labelOffset={[9, -10]} />)}
            <Draggable value={handle(u1)} onChange={(p) => changeLine(u1, setU1, p)} color={FIRST} r={7} name={en ? 'move neuron 1 line' : 'desplazar recta de neurona 1'} />
            <Draggable value={handle(u2)} onChange={(p) => changeLine(u2, setU2, p)} color={SECOND} r={7} name={en ? 'move neuron 2 line' : 'desplazar recta de neurona 2'} />
          </Plot>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)', fontWeight: 600, padding: '0.3rem' }}>{en ? 'Hidden layer: ReLU coordinates' : 'Capa oculta: coordenadas ReLU'}</div>
          <Plot x={[-0.4, hiddenMax]} y={[-0.4, hiddenMax]} height={narrow ? 280 : 300} grid="major" xLabel="h₁" yLabel="h₂" ariaLabel={en ? 'Hidden representations and output layer line' : 'Representaciones ocultas y recta de la capa de salida'}>
            {outNorm > 1e-12 && <InfiniteLine point={[-b * v1 / outNorm, -b * v2 / outNorm]} direction={[-v2, v1]} color="var(--ink-2)" width={2} />}
            {groups.map((g, index) => {
              const first = g.examples[0];
              const mixed = g.examples.some((e) => e.label !== first.label);
              const nearEarlier = groups.slice(0, index).some((previous) => Math.hypot(previous.h[0] - g.h[0], previous.h[1] - g.h[1]) < 0.35);
              return <g key={g.examples.map((e) => e.name).join('-')}>
                {mixed && <PointMark at={g.h} color={first.label ? NEG : POS} r={10} hollow />}
                <PointMark at={g.h} color={first.label ? POS : NEG} r={6} label={g.examples.map((e) => e.name).join(',')} labelOffset={nearEarlier ? [10, 17] : [9, -10]} />
              </g>;
            })}
          </Plot>
        </div>
      </div>
      <Legend items={[
        { label: 'XOR = 1', color: POS, kind: 'dot' },
        { label: 'XOR = 0', color: NEG, kind: 'dot' },
        { label: en ? 'Neuron 1 line' : 'Recta de neurona 1', color: FIRST, kind: 'line' },
        { label: en ? 'Neuron 2 line' : 'Recta de neurona 2', color: SECOND, kind: 'dash' },
        { label: en ? 'Output boundary' : 'Frontera de salida', color: 'var(--ink-2)', kind: 'line' },
      ]} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? String.raw`Each label identifies an input: 10 is $(1,0)$. Each neuron has $h_i=\max(0,\vb{w}_i\cdot\vb{x}+b_i)$; the lines mark zero preactivation. The output predicts 1 if $v_1h_1+v_2h_2+c>0$. Coincident points share a label; if they belong to different classes, a ring in the second color appears. Correct predictions evaluate only the selected output.` : String.raw`Cada etiqueta identifica una entrada: 10 es $(1,0)$. En cada neurona $h_i=\max(0,\vb{w}_i\cdot\vb{x}+b_i)$; las rectas marcan preactivación cero. La salida predice 1 si $v_1h_1+v_2h_2+c>0$. Puntos coincidentes comparten etiqueta; si pertenecen a clases distintas, aparecen con un anillo del segundo color. Los aciertos solo evalúan la salida seleccionada.`} />
      </div>
    </Widget>
  );
}
