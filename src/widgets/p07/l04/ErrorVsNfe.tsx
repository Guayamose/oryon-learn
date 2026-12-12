import { useMemo, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import { Widget, Slider, Segmented, Readout, LineChart, rng, num, type Series } from '@/widgets/kit';
import { run, type Method, type Field, type Grid, type Point } from './lib';

const COUNT = 32;
const REF = 1024;
const INTERVALS = [4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128];
const METHODS: { id: Method; name: string; nfePerInterval: number; color: string }[] = [
  { id: 'euler', name: 'Euler = DDIM', nfePerInterval: 1, color: 'var(--viz-2)' },
  { id: 'heun', name: 'Heun', nfePerInterval: 2, color: 'var(--viz-1)' },
  { id: 'dpm', name: 'DPM-Solver-2', nfePerInterval: 2, color: 'var(--viz-3)' },
];
const SHORT: Record<string, string> = { euler: 'Euler/DDIM', heun: 'Heun', dpm: 'DPM-2' };

/** Puntos iniciales x_T ~ N(0, I) con semilla fija: los mismos para todos los métodos. */
const starts: Point[] = (() => {
  const g = rng(7);
  return Array.from({ length: COUNT }, () => [g.normal(), g.normal()] as Point);
})();

function curves(field: Field, grid: Grid) {
  const refs = starts.map(p => run('heun', field, grid, REF, p).path[REF]);
  return METHODS.map(m => ({
    ...m,
    points: INTERVALS.map(n => {
      let total = 0, nfe = 0;
      starts.forEach((p, i) => {
        const r = run(m.id, field, grid, n, p);
        const e = r.path[n];
        total += Math.hypot(e[0] - refs[i][0], e[1] - refs[i][1]);
        nfe = r.nfe;
      });
      return [nfe, total / COUNT] as [number, number];
    }),
  }));
}

/** Pendiente por mínimos cuadrados de log(error) frente a log(NFE) en los cuatro puntos de más NFE. */
function slope(points: [number, number][]) {
  const tail = points.slice(-4).map(([x, y]) => [Math.log(x), Math.log(y)]);
  const mx = tail.reduce((s, p) => s + p[0], 0) / tail.length, my = tail.reduce((s, p) => s + p[1], 0) / tail.length;
  const sxy = tail.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0), sxx = tail.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return sxy / sxx;
}

export default function ErrorVsNfe({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [grid, setGrid] = useState<Grid>('karras');
  const [field, setField] = useState<Field>('exact');
  const [budget, setBudget] = useState(24);
  const data = useMemo(() => curves(field, grid), [field, grid]);
  const series: Series[] = data.map(d => ({
    name: `${d.name} (${d.nfePerInterval} NFE ${en ? 'per interval' : 'por intervalo'})`,
    points: d.points,
    color: d.color,
  }));
  const errors = series.flatMap(s => s.points.map(([, error]) => error)).filter(error => Number.isFinite(error) && error > 0);
  const errorDomain: [number, number] = errors.length ? [Math.min(...errors), Math.max(...errors)] : [1e-8, 1];
  let best = { name: '', err: Infinity, nfe: 0 };
  for (const d of data) for (const [nfe, err] of d.points) if (nfe <= budget && err < best.err) best = { name: SHORT[d.id], err, nfe };
  return <Widget locale={locale}
    hint={en ? 'Set an NFE budget and compare the observed errors. Euler can beat Heun at small budgets; fitted slopes describe the trend over the points used.' : 'Fija un presupuesto de NFE y compara los errores observados. Con pocas evaluaciones Euler puede ganar a Heun; las pendientes ajustadas describen la tendencia de los puntos usados.'}
    onReset={() => { setGrid('karras'); setField('exact'); setBudget(24); }}
    controls={<>
      <Segmented label={en ? 'Grid' : 'Malla'} value={grid} onChange={setGrid} options={[{ value: 'karras', label: 'Karras' }, { value: 'time', label: en ? 'Time' : 'Tiempo' }]} />
      <Segmented label="Score" value={field} onChange={setField} options={[{ value: 'exact', label: en ? 'Exact' : 'Exacto' }, { value: 'learned', label: en ? 'Learned' : 'Aprendido' }]} />
      <Slider label={en ? 'Budget (NFE)' : 'Presupuesto (NFE)'} value={budget} min={4} max={256} step={1} onChange={setBudget} format={v => String(v)} />
    </>}
    readouts={<>
      <Readout label={en ? 'Best at this budget' : 'Mejor con ese presupuesto'} value={best.name ? `${best.name}, ${best.nfe} NFE` : (en ? 'none' : 'ninguno')} emphasis />
      <Readout label={en ? 'Mean error of the best method' : 'Su error medio'} value={best.name ? num(best.err, 4) : '-'} />
      {data.map(d => <Readout key={d.id} label={`${en ? 'Slope' : 'Pendiente'} ${SHORT[d.id]}`} value={num(slope(d.points), 2)} />)}
    </>}>
    <p>{en ? 'Each labeled panel uses the same logarithmic scales, so the methods can be compared without relying on color.' : 'Cada panel rotulado usa las mismas escalas logarítmicas para comparar métodos sin depender del color.'}</p>
    {series.map(s => <section key={s.name} aria-label={s.name}>
      <strong>{s.name}</strong>
      <LineChart series={[s]} marker={budget} endDots={false} height={180}
        x={{ label: en ? 'NFE per sample' : 'NFE por muestra', log: true, domain: [4, 256] }}
        y={{ label: en ? 'mean endpoint error' : 'error medio del extremo', log: true, domain: errorDomain }} />
    </section>)}
  </Widget>;
}
