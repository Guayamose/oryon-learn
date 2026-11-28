import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Plot, Segmented, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { fitDistribution, vocabulary, type Divergence } from './distillMath';

type Fit = ReturnType<typeof fitDistribution>;
function Points({ fit }: { fit: Fit }) {
  const { sx, sy } = usePlot();
  const line = (data: number[]) => data.map((value, i) => `${i ? 'L' : 'M'} ${sx(vocabulary[i])} ${sy(value)}`).join(' ');
  return <><path d={line(fit.teacher)} fill="none" stroke="var(--viz-1)" strokeWidth="2" /><path d={line(fit.student)} fill="none" stroke="var(--viz-2)" strokeWidth="2" />
    {vocabulary.map((x,i) => <g key={x}><circle cx={sx(x)} cy={sy(fit.teacher[i])} r="4" fill="var(--viz-1)" /><circle cx={sx(x)} cy={sy(fit.student[i])} r="4" fill="var(--viz-2)" /></g>)}</>;
}
export default function ForwardReverseKlFit({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [weight, setWeight] = useState(.5), [beta, setBeta] = useState(.5), [method, setMethod] = useState<Divergence>('forward');
  const fit = useMemo(() => fitDistribution(weight,method,beta), [weight,method,beta]);
  const top = Math.max(...fit.teacher,...fit.student)*1.15;
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia la masa entre modos y el objetivo; cada alumno se ajusta por búsqueda exhaustiva en su familia.")} onReset={() => { setWeight(.5); setBeta(.5); setMethod('forward'); }}
    controls={<><Slider label={tr("Peso del modo izquierdo")} value={weight} min={.1} max={.9} step={.05} onChange={setWeight} />
      <Segmented label={tr("Objetivo de ajuste")} value={method} onChange={v => setMethod(v as Divergence)} options={[{ value: 'forward', label: tr("KL directa") }, { value: 'reverse', label: tr("KL inversa") }, { value: 'jsd', label: tr("JSD normalizada") }]} />
      {method === 'jsd' && <Slider label={tr("β de mezcla JSD")} value={beta} min={0} max={1} step={.05} onChange={setBeta} />}</>}
    readouts={<><div><span>{""}{tr("Centro elegido")}{""}</span><br/><strong>{num(fit.center, 2)}</strong></div><div><span>{""}{tr("Pérdida elegida")}{""}</span><br/><strong>{num(fit.loss, 4)}</strong></div><div><span>{""}{tr("KL maestro ‖ alumno")}{""}</span><br/><strong>{num(fit.forward, 4)}</strong></div><div><span>{""}{tr("KL alumno ‖ maestro")}{""}</span><br/><strong>{num(fit.reverse, 4)}</strong></div></>}>
    <Plot x={[-3.5, 3.5]} y={[0,top]} equal={false} height={260} grid="major" xStep={1} margin={{top:12,right:14,bottom:28,left:14}} ariaLabel={tr("Distribución multimodal del maestro y alumno ajustado")}><Points fit={fit} /></Plot>
    <Legend items={[{ label: tr("maestro"), color: 'var(--viz-1)' }, { label: tr("alumno"), color: 'var(--viz-2)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Eje horizontal: token representado por su posición. Eje vertical: probabilidad.")}{""}</p>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Maestro: mezcla explícita de dos campanas discretizadas en siete tokens. Alumno: una campana de anchura fija y uno de 601 centros entre −3 y 3. Se evalúan todos los centros; en empate numérico se conserva el primero. Para maestro P y alumno Q, M = βP + (1−β)Q. La JSD mostrada es [β KL(P ‖ M) + (1−β) KL(Q ‖ M)] / [β(1−β)]; sus límites son la KL directa para β = 0 y la inversa para β = 1. La JSD sin esa escala tendería a cero en ambos extremos. La elección de centro depende de esta familia restringida y no demuestra un comportamiento universal de los LLM.")}{""}</p>
  </Widget>;
}
