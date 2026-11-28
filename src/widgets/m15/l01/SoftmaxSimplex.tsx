import { useState } from 'react';
import { Arrow, Label, Legend, Plot, PointMark, Polygon, Readout, Segmented, Slider, Widget, num, useNarrow, type Vec2 } from '@/widgets/kit';

// El triángulo representa distribuciones mediante coordenadas baricéntricas.
const vertices: Vec2[] = [[-1, 0], [1, 0], [0, Math.sqrt(3)]];
type ClassIndex = '0' | '1' | '2';

export default function SoftmaxSimplex({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [logits, setLogits] = useState([2, 1, 0]);
  const [label, setLabel] = useState<ClassIndex>('0');
  const narrow = useNarrow();
  const target = Number(label);
  const max = Math.max(...logits);
  const exp = logits.map((z) => Math.exp(z - max));
  const sum = exp.reduce((a, b) => a + b, 0);
  const p = exp.map((v) => v / sum);
  const grad = p.map((v, i) => v - (i === target ? 1 : 0));
  const point: Vec2 = [p.reduce((a, v, i) => a + v * vertices[i][0], 0), p.reduce((a, v, i) => a + v * vertices[i][1], 0)];
  const norm = Math.hypot(...grad);
  const setLogit = (i: number, value: number) => setLogits((prev) => prev.map((v, j) => i === j ? value : v));

  return (
    <Widget
      onReset={() => { setLogits([2, 1, 0]); setLabel('0'); }}
      hint={en ? 'Move logits and change the correct class. The arrow goes from the label to the predicted distribution; compare its length with the numerical gradient norm.' : 'Mueve los logits y cambia la clase correcta. La flecha va de la etiqueta a la distribución predicha; compara su longitud con la norma numérica del gradiente.'}
      controls={
        <>
          {logits.map((v, i) => (
            <Slider key={i} label={`Logit $z_${i + 1}$`} value={v} min={-5} max={5} step={0.1} onChange={(value) => setLogit(i, value)} />
          ))}
          <Segmented label={en ? 'Correct class' : 'Clase correcta'} value={label} onChange={setLabel} options={[
            { value: '0', label: '1' }, { value: '1', label: '2' }, { value: '2', label: '3' },
          ]} />
        </>
      }
      readouts={
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.55fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '0.35rem 0.2rem', minWidth: 0, fontSize: '0.72rem' }} aria-label={en ? 'Probability and gradient by class' : 'Probabilidad y gradiente por clase'}>
            <span>{en ? 'Class' : 'Clase'}</span><span style={{ textAlign: 'right' }}>p</span><span style={{ textAlign: 'right' }}>p − y</span>
            {p.map((value, i) => (
              <div key={i} style={{ display: 'contents' }}>
                <span>{i + 1}</span>
                <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{num(value, 5)}</span>
                <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)' }}>{num(grad[i], 5)}</span>
              </div>
            ))}
          </div>
          <Readout label={en ? 'Gradient norm' : 'Norma del gradiente'} value={`${num(norm, 5)} / √2`} />
          <Readout label={en ? 'Loss' : 'Pérdida'} value={num(-Math.log(p[target]), 3)} />
        </>
      }
    >
      <Plot x={[-1.35, 1.35]} y={[-0.32, 2.05]} height={narrow ? 260 : 340} grid={false} axes={false} ticks={false} ariaLabel={en ? 'Three-probability simplex: the arrow represents p minus the label' : 'Símplex de tres probabilidades: la flecha representa p menos la etiqueta'}>
        <Polygon points={vertices} fill="var(--viz-1)" fillOpacity={0.06} stroke="var(--ink-3)" />
        <Arrow from={vertices[target]} to={point} color="var(--viz-8)" width={2.5} />
        {vertices.map((vertex, i) => <PointMark key={i} at={vertex} color={i === target ? 'var(--viz-8)' : 'var(--ink-3)'} r={i === target ? 6 : 4} />)}
        <PointMark at={point} color="var(--viz-1)" r={6} />
        <Label at={[-1, 0]} text={en ? 'Class 1' : 'Clase 1'} offset={[-12, 20]} />
        <Label at={[1, 0]} text={en ? 'Class 2' : 'Clase 2'} offset={[-20, 20]} />
        <Label at={[0, Math.sqrt(3)]} text={en ? 'Class 3' : 'Clase 3'} offset={[-20, -12]} />
      </Plot>
      <Legend items={[
        { label: en ? 'Predicted distribution p' : 'Distribución predicha p', color: 'var(--viz-1)', kind: 'dot' },
        { label: en ? 'Gradient p − y, projected onto the triangle' : 'Gradiente p − y, proyectado en el triángulo', color: 'var(--viz-8)', kind: 'arrow' },
      ]} />
      <p style={{ color: 'var(--ink-2)', fontSize: '0.875rem', lineHeight: 1.5 }}>
        {en ? 'The arrow is the barycentric image of p − y: its drawn length is not the Euclidean norm in three dimensions. For finite logits, p lies in the interior and the gradient is nonzero. It approaches zero as the correct probability tends to 1; its norm never exceeds √2.' : 'La flecha es la imagen baricéntrica de p − y: su longitud en el dibujo no es la norma euclídea en tres dimensiones. Para logits finitos, p está en el interior y el gradiente no se anula. Se aproxima a cero cuando la probabilidad correcta tiende a 1; su norma nunca supera √2.'}
      </p>
    </Widget>
  );
}
