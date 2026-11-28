import { useMemo, useState } from 'react';
import {
  Widget, Plot, Arrow, Draggable, InfiniteLine, PointMark, Segment,
  Readout, Legend, Player, useStepper, Callout, RichText, num, useNarrow,
  type Vec2,
} from '@/widgets/kit';

type Example = { point: Vec2; label: 1 | -1 };
type Weight = [number, number, number];
type Update = { before: Weight; after: Weight; example: number; margin: number };

const INITIAL: Example[] = [
  { point: [0.8, 1.6], label: 1 },
  { point: [0.6, -1.6], label: 1 },
  { point: [-0.8, 1.6], label: -1 },
  { point: [-0.6, -1.6], label: -1 },
];
const POS = 'var(--viz-1)';
const NEG = 'var(--viz-2)';
const UPDATE = 'var(--viz-4)';
const WEIGHT = 'var(--viz-7)';
const normSq = (w: Weight) => w[0] ** 2 + w[1] ** 2 + w[2] ** 2;

/** Simula el orden fijo de los datos, actualizando también la coordenada del bias. */
function train(examples: Example[]) {
  let w: Weight = [0, 0, 0];
  const updates: Update[] = [];
  // El dominio del interactivo garantiza gamma >= 0,35 y R² <= 13,5.
  // Por tanto la cota es menor que 111 actualizaciones; este límite es solo defensivo.
  for (let epoch = 0; epoch < 300; epoch++) {
    let errors = 0;
    examples.forEach(({ point: [x, z], label: y }, example) => {
      const margin = y * (w[0] * x + w[1] * z + w[2]);
      if (margin <= 0) {
        const before = w;
        w = [w[0] + y * x, w[1] + y * z, w[2] + y];
        updates.push({ before, after: w, example, margin });
        errors++;
      }
    });
    if (errors === 0) return { updates, converged: true };
  }
  return { updates, converged: false };
}

/** Muestra cada corrección y las dos desigualdades de la prueba con vectores aumentados. */
export default function PerceptronSteps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [examples, setExamples] = useState<Example[]>(INITIAL);
  const trajectory = useMemo(() => train(examples), [examples]);
  const stepper = useStepper(trajectory.updates.length + 1, { interval: 950 });
  const narrow = useNarrow();
  const k = Math.min(stepper.step, trajectory.updates.length);
  const update = k ? trajectory.updates[k - 1] : null;
  const w: Weight = update?.after ?? [0, 0, 0];
  // El separador de referencia aumentado es (1, 0, 0), de norma uno.
  const gamma = Math.min(...examples.map(({ point, label }) => label * point[0]));
  const radiusSq = Math.max(...examples.map(({ point }) => point[0] ** 2 + point[1] ** 2 + 1));
  const bound = radiusSq / (gamma * gamma);
  const spatialNormSq = w[0] ** 2 + w[1] ** 2;
  const foot: Vec2 = spatialNormSq > 1e-12 ? [-w[2] * w[0] / spatialNormSq, -w[2] * w[1] / spatialNormSq] : [0, 0];
  const deltaProjection = update ? update.after[0] - update.before[0] : 0;
  const deltaNormSq = update ? normSq(update.after) - normSq(update.before) : 0;

  const move = (index: number, point: Vec2) => {
    const y = examples[index].label;
    // Mantener cada clase en su semiplano hace válido el separador de referencia tras cada arrastre.
    const next: Vec2 = [y > 0 ? Math.min(2.5, Math.max(0.35, point[0])) : Math.max(-2.5, Math.min(-0.35, point[0])), Math.max(-2.5, Math.min(2.5, point[1]))];
    setExamples((old) => old.map((e, i) => i === index ? { ...e, point: next } : e));
    stepper.reset();
  };

  return (
    <Widget
      hint={en ? 'Drag the points within their half-plane and advance one correction at a time. Moving a point restarts training.' : 'Arrastra los puntos dentro de su semiplano y avanza una corrección cada vez. Al mover un punto, el entrenamiento vuelve al principio.'}
      onReset={() => { setExamples(INITIAL); stepper.reset(); }}
      controls={<Player stepper={stepper} label={(step) => `${step} / ${trajectory.updates.length} ${en ? 'corrections' : 'correcciones'}`} />}
      readouts={
        <>
          <Readout label={en ? String.raw`Margin $\gamma$` : String.raw`Margen $\gamma$`} value={num(gamma, 2)} />
          <Readout label={en ? 'Augmented radius $R^2$' : 'Radio aumentado $R^2$'} value={num(radiusSq, 2)} />
          <Readout label={en ? String.raw`Bound $(R/\gamma)^2$` : String.raw`Cota $(R/\gamma)^2$`} value={num(bound, 1)} />
          <Readout label={en ? String.raw`Product $\tilde{\vb{w}}\cdot\tilde{\vb{w}}^*$` : String.raw`Producto $\tilde{\vb{w}}\cdot\tilde{\vb{w}}^*$`} value={`${num(w[0], 2)} ≥ ${num(k * gamma, 2)}`} />
          <Readout label="$\|\tilde{\vb{w}}\|^2$" value={`${num(normSq(w), 2)} ≤ ${num(k * radiusSq, 2)}`} />
          {update && <Readout label={en ? 'Latest product increase' : 'Última subida del producto'} value={`${num(deltaProjection, 2)} ≥ ${num(gamma, 2)}`} />}
          {update && <Readout label={en ? 'Latest change in squared norm' : 'Último cambio de norma²'} value={`${num(deltaNormSq, 2)} ≤ ${num(radiusSq, 2)}`} />}
          <Readout label={en ? 'Current bias' : 'Bias actual'} value={num(w[2], 2)} />
          {!trajectory.converged && <Callout tone="warn">{en ? 'The simulation safeguard limit was reached.' : 'Se alcanzó el límite defensivo de simulación.'}</Callout>}
        </>
      }
    >
      <Plot x={[-4, 4]} y={[-3, 3]} height={narrow ? 300 : 400} grid="major" ariaLabel={en ? 'Training points, boundary and perceptron correction' : 'Puntos de entrenamiento, frontera y corrección del perceptrón'}>
        {spatialNormSq > 1e-12 && <InfiniteLine point={foot} direction={[-w[1], w[0]]} color="var(--ink-2)" width={2} />}
        {update && <Arrow from={[update.before[0], update.before[1]]} to={[w[0], w[1]]} color={UPDATE} width={6} />}
        {spatialNormSq > 1e-12 && <Arrow to={[w[0], w[1]]} color={WEIGHT} width={2} />}
        {update && <PointMark at={examples[update.example].point} color={UPDATE} r={12} hollow />}
        {examples.map((e, i) => <Draggable key={i} value={e.point} onChange={(p) => move(i, p)} color={e.label > 0 ? POS : NEG} r={6} name={en ? `point ${i + 1}, ${e.label > 0 ? 'positive' : 'negative'} class` : `punto ${i + 1}, clase ${e.label > 0 ? 'positiva' : 'negativa'}`} />)}
        <Segment from={[0, -3]} to={[0, 3]} color="var(--ink-3)" width={1} dashed />
      </Plot>
      <Legend items={[
        { label: en ? 'Class +1' : 'Clase +1', color: POS, kind: 'dot' },
        { label: en ? 'Class −1' : 'Clase −1', color: NEG, kind: 'dot' },
        { label: en ? 'Current spatial weights' : 'Pesos espaciales actuales', color: WEIGHT, kind: 'arrow' },
        { label: en ? 'Latest spatial correction' : 'Última corrección espacial', color: UPDATE, kind: 'arrow' },
      ]} />
      <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', marginTop: '0.5rem' }}>
        <RichText text={en ? 'The dashed line is the fixed reference separator $x_1=0$; points stay on their side so the margin is positive. The ring marks the latest updated point. Arrows represent only the first two coordinates; bounds and bias use the augmented vector $(w_1,w_2,b)$. Ties also trigger updates.' : 'La recta discontinua es el separador de referencia fijo $x_1=0$; los puntos se mantienen en su lado para que el margen sea positivo. El anillo señala el último punto actualizado. Las flechas representan solo las dos primeras coordenadas; las cotas y el bias usan el vector aumentado $(w_1,w_2,b)$. Se actualiza también en empate.'} />
      </div>
    </Widget>
  );
}
