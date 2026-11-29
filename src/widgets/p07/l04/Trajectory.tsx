import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import { run, type Method, type Field, type Grid, type Point } from './lib';

const start: Point = [.5, -.4];
const REF = 1024;

export default function Trajectory({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [method, setMethod] = useState<Method>('euler');
  const [field, setField] = useState<Field>('exact');
  const [grid, setGrid] = useState<Grid>('karras');
  const [steps, setSteps] = useState(12);
  const [progress, setProgress] = useState(100);
  const result = useMemo(() => run(method, field, grid, steps, start), [method, field, grid, steps]);
  const ref = useMemo(() => run('heun', field, 'karras', REF, start), [field]);
  const k = Math.round(progress * steps / 100), last = result.path[steps], truth = ref.path[REF];
  const error = Math.hypot(last[0] - truth[0], last[1] - truth[1]);
  const points: Point[] = [...result.path, ...ref.path, [0, 0]];
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
  const cx = (xmin + xmax) / 2, cy = (ymin + ymax) / 2;
  const scale = 420 / Math.max(xmax - xmin, ymax - ymin, .25);
  const px = (x: number) => 240 + scale * (x - cx), py = (y: number) => 240 - scale * (y - cy);
  const xy = ([x, y]: Point) => `${r2(px(x))},${r2(py(y))}`;
  const shown = result.path.slice(0, k + 1);
  return <Widget locale={locale}
    hint={en ? 'Start with Euler and 12 intervals. Switch to Heun or DPM-2 and see how close the blue endpoint gets to the magenta point. Then compare the time grid with the Karras grid.' : 'Empieza con Euler y 12 intervalos; cambia a Heun o DPM-2 y mira cuánto se acerca el extremo azul al punto magenta. Después compara la malla en tiempo con la de Karras.'}
    onReset={() => { setMethod('euler'); setField('exact'); setGrid('karras'); setSteps(12); setProgress(100); }}
    controls={<>
      <Segmented label={en ? 'Method' : 'Método'} value={method} onChange={setMethod} options={[{ value: 'euler', label: 'Euler' }, { value: 'heun', label: 'Heun' }, { value: 'ddim', label: 'DDIM' }, { value: 'dpm', label: 'DPM-2' }]} />
      <Segmented label="Score" value={field} onChange={setField} options={[{ value: 'exact', label: en ? 'Exact' : 'Exacto' }, { value: 'learned', label: en ? 'Learned' : 'Aprendido' }]} />
      <Segmented label={en ? 'Grid' : 'Malla'} value={grid} onChange={setGrid} options={[{ value: 'time', label: en ? 'Time' : 'Tiempo' }, { value: 'karras', label: 'Karras' }]} />
      <Slider label={en ? 'Intervals' : 'Intervalos'} value={steps} min={4} max={100} step={1} onChange={setSteps} format={v => String(v)} />
      <Slider label={en ? 'Progress (%)' : 'Progreso (%)'} value={progress} min={0} max={100} step={1} onChange={setProgress} format={v => String(v)} />
    </>}
    readouts={<>
      <Readout label={en ? 'Total NFE' : 'NFE total'} value={String(result.nfe)} emphasis />
      <Readout label={en ? 'Displayed step' : 'Paso mostrado'} value={`${k} ${en ? 'of' : 'de'} ${steps}`} />
      <Readout label={en ? 'Final error' : 'Error final'} value={num(error, 4)} />
      <Readout label={en ? 'Visible width' : 'Ancho visible'} value={`${num(480 / scale, 2)} ${en ? 'units' : 'unidades'}`} />
    </>}>
    <svg viewBox="0 0 480 480" role="img" aria-label={en ? 'Reverse trajectory in two dimensions' : 'Trayectoria inversa en dos dimensiones'} style={{ width: '100%', maxHeight: 480 }}>
      <line x1="20" y1={r2(py(0))} x2="460" y2={r2(py(0))} stroke="var(--ink-2)" opacity="0.7" /><line x1={r2(px(0))} y1="20" x2={r2(px(0))} y2="460" stroke="var(--ink-2)" opacity="0.7" />
      <polyline points={ref.path.map(xy).join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="5 4" />
      <polyline points={shown.map(xy).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3" />
      {shown.map((p, i) => <circle key={i} cx={r2(px(p[0]))} cy={r2(py(p[1]))} r="3" fill="var(--viz-1)" />)}
      <circle cx={r2(px(start[0]))} cy={r2(py(start[1]))} r="5" fill="none" stroke="var(--ink)" strokeWidth="2" />
      <circle cx={r2(px(truth[0]))} cy={r2(py(truth[1]))} r="5" fill="var(--viz-5)" />
      <text x="443" y={r2(py(0) - 8)} fill="var(--ink-2)" fontSize="14">x₁</text><text x={r2(px(0) + 8)} y="30" fill="var(--ink-2)" fontSize="14">x₂</text>
    </svg>
    <Legend items={[
      { label: en ? 'Trajectory of the selected method' : 'Trayectoria del método elegido', color: 'var(--viz-1)', kind: 'line' },
      { label: en ? 'Reference: Heun with 1024 intervals' : 'Referencia: Heun con 1024 intervalos', color: 'var(--ink-2)', kind: 'dash' },
      { label: en ? 'Reference endpoint' : 'Extremo de la referencia', color: 'var(--viz-5)', kind: 'dot' },
      { label: en ? 'Initial state at t = 1' : 'Estado inicial en t = 1', color: 'var(--ink)', kind: 'dot' },
    ]} />
  </Widget>;
}
