import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Plot, Curve, Polygon, PointMark, Slider, Segmented, Toggle, Button, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { grid, kernel, posterior } from '../l16/lib';
import { ei, normalCdf } from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';

type Strategy = 'pi' | 'ei' | 'ucb';
const GRID = grid(-2.5, 2.5, 101);
const truth = (x: number) => 0.6*Math.sin(3*x)+0.2*Math.cos(7*x)+0.15*(x-1)**2;
const INITIAL = [-2, 0.2, 2];
/** Bucle determinista de minimización con GP RBF y candidatos en una malla. */
export default function BOLoop({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en=useWidgetLocale(localeOverride)==='en';
  const [points, setPoints] = useState(INITIAL);
  const [strategy, setStrategy] = useState<Strategy>('ei');
  const [beta, setBeta] = useState(2);
  const [show, setShow] = useState(false);
  const fit = useMemo(() => posterior(points, points.map(truth), GRID, kernel('rbf', 0.6, 1), 1e-5), [points]);
  const sd = fit.cov.map((r, i) => Math.sqrt(Math.max(0, r[i])));
  const best = Math.min(...points.map(truth));
  const acquisition = GRID.map((x, i) => {
    if (points.some(p => Math.abs(p-x) < 0.025)) return -Infinity;
    if (strategy === 'pi') return sd[i] > 0 ? normalCdf((best-fit.mean[i])/sd[i]) : 0;
    if (strategy === 'ei') return ei(fit.mean[i], sd[i], best);
    return -fit.mean[i]+Math.sqrt(beta)*sd[i];
  });
  const max = Math.max(...acquisition);
  const next = GRID[acquisition.indexOf(max)];
  const finite = acquisition.filter(Number.isFinite);
  const low = Math.min(...finite), high = Math.max(...finite);
  const curve: Vec2[] = GRID.map((x, i) => [x, Number.isFinite(acquisition[i]) ? (acquisition[i]-low)/Math.max(1e-12, high-low) : NaN]);
  const band: Vec2[] = [...GRID.map((x,i): Vec2 => [x,fit.mean[i]+2*sd[i]]), ...GRID.map((x,i): Vec2 => [x,fit.mean[i]-2*sd[i]]).reverse()];
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Choose a strategy and step; reveal the function only to inspect what the algorithm does not know.':'Elige estrategia y pulsa un paso; revela la función solo para comprobar lo que el algoritmo no sabe.'} onReset={() => { setPoints(INITIAL); setStrategy('ei'); setBeta(2); setShow(false); }}
    controls={<><Segmented label={en?'Acquisition':'Adquisición'} value={strategy} onChange={setStrategy} options={[{ value: 'pi', label: 'PI' }, { value: 'ei', label: 'EI' }, { value: 'ucb', label: 'GP-UCB' }]} /><Slider label={en?'UCB parameter β':'Parámetro β de UCB'} value={beta} min={0} max={9} step={0.5} onChange={setBeta} /><Toggle label={en?'Reveal function':'Revelar función'} checked={show} onChange={setShow} /><Button onClick={() => setPoints(p => [...p, next])} disabled={points.length >= 20}>{en?'Evaluate next point':'Evaluar siguiente punto'}</Button></>}
    readouts={<><Readout label={en?'Evaluations':'Evaluaciones'} value={String(points.length)} /><Readout label={en?'Best observed value':'Mejor valor observado'} value={num(best, 3)} /><Readout label={en?'Next x':'Siguiente x'} value={num(next, 2)} /></>}>
    <Legend items={[{ label: en?'GP mean':'Media GP', color: 'var(--viz-1)', kind: 'line' }, { label: en?'±2σ band':'Banda ±2σ', color: 'var(--viz-1)', kind: 'area' }, { label: en?'Evaluations':'Evaluaciones', color: 'var(--ink-2)', kind: 'dot' }, ...(show ? [{ label: en?'True function':'Función real', color: 'var(--viz-2)', kind: 'dash' as const }] : [])]} />
    <Plot x={[-2.5,2.5]} y={[-2,3]} equal={false} height={220} xLabel="x" ariaLabel={en?'Surrogate model and evaluations':'Modelo sustituto y evaluaciones'}>
      <Polygon points={band} fill="var(--viz-1)" fillOpacity={0.12} stroke="none" />
      {show && <Curve points={GRID.map(x => [x,truth(x)])} color="var(--viz-2)" dashed />}
      <Curve points={GRID.map((x,i) => [x,fit.mean[i]])} color="var(--viz-1)" />
      {points.map((x,i) => <PointMark key={i} at={[x,truth(x)]} color="var(--ink-2)" r={4} />)}
    </Plot>
    <div style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)', padding: '0.4rem 0.5rem' }}>{en?'Acquisition rescaled between 0 and 1, maximum at the marked point.':'Adquisición reescalada entre 0 y 1, máximo en el punto marcado.'}</div>
    <Plot x={[-2.5,2.5]} y={[0,1.1]} equal={false} height={160} xLabel="x" ariaLabel={en?'Rescaled acquisition function':'Función de adquisición reescalada'}>
      <Curve points={curve} color="var(--viz-5)" /><PointMark at={[next,1]} color="var(--viz-5)" r={5} />
    </Plot>
  </Widget>;
}
