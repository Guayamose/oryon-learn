import { useMemo, useState } from 'react';
import { Curve, InfiniteLine, Legend, Plot, PointMark, Readout, Segmented, Widget, num, r2, useNarrow, type Vec2 } from '@/widgets/kit';
import weights from './spiral-weights.json';

type Stage = '0' | '1' | '2' | '3' | '4' | '5' | '6';
type Vector = number[];
const names = ['Entrada', 'Afín 1', 'ReLU 1', 'Afín 2', 'ReLU 2', 'Afín 3', 'ReLU 3'];
const W = [weights[0], weights[2], weights[4], weights[6]] as number[][][];
const B = [weights[1][0], weights[3][0], weights[5][0], weights[7][0]] as number[][];
const n = 60;
const data: { x: Vec2; label: number }[] = [];
for (let label = 0; label < 2; label++) {
  for (let i = 0; i < n; i++) {
    const t = 0.35 + i * (2.5 * Math.PI - 0.35) / (n - 1);
    const r = t / (2.5 * Math.PI);
    const s = label ? -1 : 1;
    data.push({ x: [s * r * Math.cos(t), s * r * Math.sin(t)], label });
  }
}

function affine(x: Vector, layer: number): Vector {
  return B[layer].map((b, j) => x.reduce((v, xi, i) => v + xi * W[layer][i][j], b));
}
function represent(x: Vec2, stage: number): Vec2 {
  let h: Vector = x;
  for (let layer = 0; layer < 3; layer++) {
    if (stage <= 2 * layer) break;
    h = affine(h, layer);
    if (stage === 2 * layer + 1) break;
    h = h.map((v) => Math.max(0, v));
  }
  return [r2(h[0]), r2(h[1])];
}
const lines: Vec2[][] = [];
for (let k = -4; k <= 4; k++) {
  const horizontal: Vec2[] = [];
  const vertical: Vec2[] = [];
  for (let i = 0; i <= 40; i++) {
    const q = -1.2 + i * 2.4 / 40;
    horizontal.push([q, k * 0.3]);
    vertical.push([k * 0.3, q]);
  }
  lines.push(horizontal, vertical);
}

export default function SpiralWarp({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const stageNames = en ? ['Input', 'Affine 1', 'ReLU 1', 'Affine 2', 'ReLU 2', 'Affine 3', 'ReLU 3'] : names;
  const [stage, setStage] = useState<Stage>('0');
  const narrow = useNarrow();
  const index = Number(stage);
  const plot = useMemo(() => {
    const points = data.map(({ x, label }) => ({ x: represent(x, index), label }));
    const grid = lines.map((line) => line.map((x) => represent(x, index)));
    const all = [...points.map((p) => p.x), ...grid.flat()];
    const minX = Math.min(...all.map((p) => p[0]));
    const maxX = Math.max(...all.map((p) => p[0]));
    const minY = Math.min(...all.map((p) => p[1]));
    const maxY = Math.max(...all.map((p) => p[1]));
    const px = Math.max(0.3, (maxX - minX) * 0.1);
    const py = Math.max(0.3, (maxY - minY) * 0.1);
    return { points, grid, x: [minX - px, maxX + px] as Vec2, y: [minY - py, maxY + py] as Vec2 };
  }, [index]);
  const a = W[3][0][0], b = W[3][1][0], c = B[3][0];
  const d = a * a + b * b;
  return (
    <Widget
      hint={en ? 'Advance through the stages. In layers of 16 neurons only the first two coordinates are drawn; in the last layer both are shown in full.' : 'Avanza por las etapas. En las capas de 16 neuronas solo se dibujan las dos primeras coordenadas; en la última se ven las dos completas.'}
      onReset={() => setStage('0')}
      controls={<Segmented label={en ? 'Stage' : 'Etapa'} value={stage} onChange={setStage} options={stageNames.map((label, i) => ({ label, value: String(i) as Stage }))} />}
      readouts={<><Readout label={en ? 'Representation' : 'Representación'} value={stageNames[index]} /><Readout label={en ? 'Full dimensions' : 'Dimensiones completas'} value={index === 0 || index >= 5 ? '2' : '16'} /><Readout label={en ? 'Training examples' : 'Ejemplos de entrenamiento'} value="120" /></>}
    >
      <Plot x={plot.x} y={plot.y} equal={false} height={narrow ? 290 : 390} grid={false} ariaLabel={en ? 'Two spirals and grid transformed by the trained network' : 'Dos espirales y rejilla transformadas por la red entrenada'}>
        {plot.grid.map((line, i) => <Curve key={i} points={line} color="var(--ink-3)" opacity={0.35} width={1} />)}
        {index === 6 && d > 1e-12 && <InfiniteLine point={[-c * a / d, -c * b / d]} direction={[-b, a]} color="var(--ink-2)" width={2} />}
        {plot.points.map(({ x, label }, i) => <PointMark key={i} at={x} color={label ? 'var(--viz-2)' : 'var(--viz-1)'} r={4} hollow={label === 1} />)}
      </Plot>
      <Legend items={[{ label: en ? 'Spiral 0: filled' : 'Espiral 0: rellena', color: 'var(--viz-1)', kind: 'dot' }, { label: en ? 'Spiral 1: hollow' : 'Espiral 1: hueca', color: 'var(--viz-2)', kind: 'dot' }, ...(index === 6 ? [{ label: en ? 'Output boundary' : 'Frontera de salida', color: 'var(--ink-2)', kind: 'line' as const }] : [])]} />
      <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>
        {en ? 'Weights obtained in the reproducible run of this lesson’s training cell. Each stage applies the actual transformation to the same spirals and grid; axis scales adjust to each view. Projections of 16 dimensions hide information. The line appears only when the last representation has two dimensions and represents the logit threshold.' : 'Pesos obtenidos en la ejecución reproducible de la celda de entrenamiento de esta lección. Cada etapa aplica la transformación real a las mismas espirales y a la rejilla; las escalas de los ejes se ajustan a cada vista. Las proyecciones de 16 dimensiones ocultan información. La recta aparece solo cuando la última representación tiene dos dimensiones y representa el umbral del logit.'}
      </p>
    </Widget>
  );
}
