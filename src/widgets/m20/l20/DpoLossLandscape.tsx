import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Plot, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { sigmoid, softplus, trajectory } from './dpoMath';

function Curve({ beta, delta }: { beta: number; delta: number }) {
  const { sx, sy } = usePlot();
  const path = (fn: (x: number) => number) => Array.from({ length: 161 }, (_, i) => { const x = -4 + i / 20; return `${i ? 'L' : 'M'} ${sx(x)} ${sy(fn(x))}`; }).join(' ');
  return <><path d={path(x => softplus(-beta * x))} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" /><path d={path(x => sigmoid(-beta * x))} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" /><line x1={sx(delta)} x2={sx(delta)} y1={sy(0)} y2={sy(8.1)} stroke="var(--ink-3)" strokeDasharray="5 4" /></>;
}
function Trace({ rows, selected }: { rows: ReturnType<typeof trajectory>; selected: number }) {
  const { sx, sy } = usePlot();
  const path = (key: 'chosen' | 'rejected') => rows.map((row, i) => `${i ? 'L' : 'M'} ${sx(row.step)} ${sy(row[key])}`).join(' ');
  return <><path d={path('chosen')} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" /><path d={path('rejected')} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />{(['chosen', 'rejected'] as const).map((key, i) => <circle key={key} cx={sx(selected)} cy={sy(rows[selected][key])} r="4" fill={i === 0 ? 'var(--viz-1)' : 'var(--viz-2)'} />)}</>;
}

export default function DpoLossLandscape({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [beta, setBeta] = useState(.7), [delta, setDelta] = useState(0), [step, setStep] = useState(40);
  const rows = useMemo(() => trajectory(beta), [beta]);
  const selected = rows[step], bottom = Math.floor(Math.min(...rows.map(row => row.rejected)) * 1.1);
  const margin = beta * delta;
  return <Widget locale={locale} layout="bottom" hint={tr("Compara la pérdida y el peso con el margen; después recorre una actualización donde ambas log-probabilidades bajan.")} onReset={() => { setBeta(.7); setDelta(0); setStep(40); }}
    controls={<><Slider label="β" value={beta} min={.2} max={2} step={.1} onChange={setBeta} /><Slider label={tr("Diferencia de log-ratios Δ")} value={delta} min={-4} max={4} step={.1} onChange={setDelta} /><Slider label={tr("Actualización del ejemplo")} value={step} min={0} max={60} step={1} onChange={setStep} /></>}
    readouts={<><div><span>{""}{tr("Margen βΔ")}{""}</span><br/><strong>{num(margin, 3)}</strong></div><div><span>{""}{tr("Pérdida")}{""}</span><br/><strong>{num(softplus(-margin), 3)}</strong></div><div><span>{""}{tr("Peso σ(−βΔ)")}{""}</span><br/><strong>{num(sigmoid(-margin), 3)}</strong></div><div><span>{""}{tr("Probabilidad de la tercera respuesta")}{""}</span><br/><strong>{num(selected.other, 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Pérdida y peso frente a Δ, diferencia de log-ratios.")}{""}</p>
    <Plot x={[-4, 4]} y={[0, 8.1]} equal={false} height={220} margin={{left: 36, bottom: 24, top: 16}} xStep={2} ariaLabel={tr("Pérdida DPO y peso del gradiente frente a la diferencia de log-ratios")}><Curve beta={beta} delta={delta} /></Plot>
    <Legend items={[{ label: tr("pérdida"), color: 'var(--viz-1)' }, { label: tr("peso σ(−βΔ)"), color: 'var(--viz-2)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("El peso no es por sí solo el gradiente respecto a Δ: la derivada de la pérdida es −β·peso. La línea vertical indica el valor elegido en el control.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Log-probabilidad por actualización.")}{""}</p>
    <Plot x={[0, 60]} y={[bottom, 0]} equal={false} height={220} margin={{left: 36, bottom: 24, top: 20}} xStep={10} ariaLabel={tr("Log probabilidades elegida y rechazada durante el entrenamiento tabular")}><Trace rows={rows} selected={step} /></Plot>
    <Legend items={[{ label: tr("respuesta elegida"), color: 'var(--viz-1)' }, { label: tr("respuesta rechazada"), color: 'var(--viz-2)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Ejemplo explícito: logits (rechazada, elegida, otra) = (0, θ, 2θ), con θ inicial 1 y referencia congelada en ese punto. Se aplica descenso de gradiente DPO exacto sobre un único par con tasa 0,2 durante 60 pasos. Aumenta el margen, pero ambas log-probabilidades bajan porque crece la probabilidad de la tercera respuesta. Es una propiedad de esta parametrización, no una garantía para todos los modelos ni un experimento con un LLM.")}{""}</p>
  </Widget>;
}
