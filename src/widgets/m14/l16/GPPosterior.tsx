import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, PointMark, Slider, Button, Legend, Readout, num, type Vec2 } from '@/widgets/kit';
import { grid, kernel, posterior, sample } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

const GRID = grid(-4, 4, 80);
const INITIAL: Vec2[] = [[-2, -0.8], [0, 1], [2, -0.5]];
/** Condiciona una gaussiana conjunta cuando se añaden observaciones. */
export default function GPPosterior({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [points, setPoints] = useState<Vec2[]>(INITIAL);
  const [noise, setNoise] = useState(0.05);
  const [px, setPx] = useState(1);
  const [py, setPy] = useState(0);
  const X = useMemo(() => [...new Set([...GRID, ...points.map(p => p[0])])].sort((a, b) => a-b), [points]);
  const result = useMemo(() => {
    const p = posterior(points.map(v => v[0]), points.map(v => v[1]), X, kernel('rbf', 1, 1), noise);
    return { ...p, paths: sample(p.mean, p.cov, 57, 3) };
  }, [points, noise, X]);
  const sd = result.cov.map((row, i) => Math.sqrt(Math.max(0, row[i])));
  const band: Vec2[] = [...X.map((x, i): Vec2 => [x, result.mean[i] + 2 * sd[i]]), ...X.map((x, i): Vec2 => [x, result.mean[i] - 2 * sd[i]]).reverse()];
  const add = (p: Vec2) => setPoints(prev => prev.length < 15 ? [...prev, p] : prev);
  return <Widget locale={localeOverride} hint={en?'Click the plane to add a datum, or use sliders and button. Reset to start again.':'Pulsa el plano para añadir un dato, o usa los deslizadores y el botón. Restablece si quieres empezar otra vez.'} onReset={() => { setPoints(INITIAL); setNoise(0.05); setPx(1); setPy(0); }}
    controls={<><Slider label={en?'Noise variance':'Varianza del ruido'} min={0} max={0.5} step={0.01} value={noise} onChange={setNoise} />
      <Slider label={en?'Datum x coordinate':'Coordenada x del dato'} min={-4} max={4} step={0.1} value={px} onChange={setPx} />
      <Slider label={en?'Datum y coordinate':'Coordenada y del dato'} min={-3} max={3} step={0.1} value={py} onChange={setPy} />
      <Button onClick={() => add([px, py])}>{en?'Add datum':'Añadir dato'}</Button><Button onClick={() => setPoints([])}>{en?'Clear data':'Borrar datos'}</Button></>}
    readouts={<><Readout label={en?'Data':'Datos'} value={String(points.length)} /><Readout label={en?'Log evidence':'Log evidencia'} value={num(result.logEvidence, 2)} /></>}>
    <Legend items={[{ label: en?'Posterior mean':'Media posterior', color: 'var(--viz-1)', kind: 'line' }, { label: en?'±2 standard deviation band':'Banda ±2 desviaciones', color: 'var(--viz-1)', kind: 'area' }, { label: en?'Posterior samples':'Muestras posteriores', color: 'var(--viz-5)', kind: 'dash' }, { label: en?'Data':'Datos', color: 'var(--ink-2)', kind: 'dot' }]} />
    <Plot x={[-4, 4]} y={[-3, 3]} equal={false} height={300} xLabel="x" yLabel="f(x)" onClick={add} ariaLabel={en?'GP posterior; click to add data':'Posterior GP; pulsa para añadir datos'}>
      <g style={{ pointerEvents: 'none' }}>
        <Polygon points={band} fill="var(--viz-1)" fillOpacity={0.12} stroke="none" />
        {result.paths.map((p, i) => <Curve key={i} points={X.map((x, j) => [x, p[j]])} color="var(--viz-5)" width={1} opacity={0.55} dashed />)}
        <Curve points={X.map((x, i) => [x, result.mean[i]])} color="var(--viz-1)" width={2.5} />
        {points.map((p, i) => <PointMark key={i} at={p} color="var(--ink-2)" r={5} />)}
      </g>
    </Plot>
  </Widget>;
}
