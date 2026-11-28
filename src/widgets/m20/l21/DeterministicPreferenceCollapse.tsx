import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Legend, Plot, Slider, Widget, num, usePlot } from '@/widgets/kit';
import { binaryExperiment } from './preferenceMath';

type Result = ReturnType<typeof binaryExperiment>;
function probability(value: number) {
  return value > 0 && value < .0001 ? '< 0,0001' : num(value, 4);
}
function Lines({ result, step }: { result: Result; step: number }) {
  const { sx, sy } = usePlot();
  const path = (field: 'dpoRejected' | 'ipoRejected') => result.rows.map((row, i) => `${i ? 'L' : 'M'} ${sx(row.step)} ${sy(row[field])}`).join(' ');
  return <><line x1={sx(0)} x2={sx(200)} y1={sy(result.rlhfRejected)} y2={sy(result.rlhfRejected)} stroke="var(--viz-3)" strokeWidth="2" strokeDasharray="6 4" />
    <path d={path('dpoRejected')} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" /><path d={path('ipoRejected')} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" />
    <circle cx={sx(step)} cy={sy(result.rows[step].dpoRejected)} r="4" fill="var(--viz-1)" /><circle cx={sx(step)} cy={sy(result.rows[step].ipoRejected)} r="4" fill="var(--viz-2)" /></>;
}
export default function DeterministicPreferenceCollapse({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [beta, setBeta] = useState(1), [tau, setTau] = useState(.5), [n, setN] = useState(10), [penalty, setPenalty] = useState(1), [step, setStep] = useState(100);
  const result = useMemo(() => binaryExperiment(beta, tau, n, penalty), [beta, tau, n, penalty]), row = result.rows[step];
  return <Widget locale={locale} layout="bottom" hint={tr("Compara dos optimizaciones tabulares y el óptimo RLHF de una recompensa ajustada con regularización finita.")} onReset={() => { setBeta(1); setTau(.5); setN(10); setPenalty(1); setStep(100); }}
    controls={<><Slider label={tr("β de DPO y RLHF")} value={beta} min={.2} max={2} step={.1} onChange={setBeta} /><Slider label={tr("τ de IPO")} value={tau} min={.25} max={2} step={.05} onChange={setTau} /><Slider label={tr("Victorias observadas")} value={n} min={1} max={50} step={1} onChange={setN} /><Slider label={tr("L2 del reward model")} value={penalty} min={.2} max={5} step={.1} onChange={setPenalty} /><Slider label={tr("Actualización")} value={step} min={0} max={200} step={1} onChange={setStep} /></>}
    readouts={<><div><span>{""}{tr("π rechazada DPO")}{""}</span><br/><strong>{(en ? probability(row.dpoRejected).replace(',', '.') : probability(row.dpoRejected))}</strong></div><div><span>{""}{tr("π rechazada IPO")}{""}</span><br/><strong>{(en ? probability(row.ipoRejected).replace(',', '.') : probability(row.ipoRejected))}</strong></div><div><span>{""}{tr("Óptimo IPO")}{""}</span><br/><strong>{(en ? probability(result.ipoLimit).replace(',', '.') : probability(result.ipoLimit))}</strong></div><div><span>{""}{tr("Óptimo RLHF con RM regularizado")}{""}</span><br/><strong>{(en ? probability(result.rlhfRejected).replace(',', '.') : probability(result.rlhfRejected))}</strong></div><div><span>{""}{tr("Diferencia ajustada del RM")}{""}</span><br/><strong>{num(result.rewardGap, 3)}</strong></div></>}>
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-sm)' }}>{""}{tr("Probabilidad de la respuesta rechazada por actualización.")}{""}</p>
    <Plot x={[0, 200]} y={[0, .55]} equal={false} height={280} margin={{left: 42, right: 20, bottom: 25, top: 20}} xStep={50} ariaLabel={tr("Probabilidad de la respuesta rechazada para DPO, IPO y RLHF regularizado")}><Lines result={result} step={step} /></Plot>
    <Legend items={[{ label: tr("DPO: trayectoria"), color: 'var(--viz-1)' }, { label: tr("IPO: trayectoria"), color: 'var(--viz-2)' }, { label: tr("RLHF: óptimo con RM ajustado"), color: 'var(--viz-3)' }]} />
    <p style={{ color: 'var(--ink-2)', fontSize: 'var(--text-xs)' }}>{""}{tr("Dos respuestas y referencia uniforme. Todas las comparaciones observadas prefieren la misma respuesta. DPO e IPO parten de θ = 0 y aplican 200 pasos de descenso de gradiente de tasa 0,1; la línea de RLHF es un óptimo, no otra trayectoria. El reward model ajusta una diferencia d con pérdida n·softplus(−d) + λd²/2: la penalización λ hace finito d y sesga el ajuste. RLHF asigna a la rechazada σ(−d/β). Para DPO, π rechazada tiende a cero cuando θ crece sin límite, pero nunca es cero con logit finito; el límite IPO es σ(−1/(2τ)). Son conclusiones del ejemplo binario, no garantías con soporte o cobertura incompletos.")}{""}</p>
  </Widget>;
}
