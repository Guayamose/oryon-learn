import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import hard from './causal_training.json';
import refined from './causal32_training.json';

/** Errores por tiempo y pesos guardados de dos entrenamientos de convección. */
export default function CausalEvolution({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [step, setStep] = useState(1);
  const [scenario, setScenario] = useState<'hard'|'refined'>('hard');
  const data = scenario==='hard'?hard:refined;
  const standard = data.runs[0].snapshots[step];
  const causal = data.runs[1].snapshots[step];
  const errors = [
    {name:t("Estándar", "Standard"),color:'var(--viz-1)',points:data.times.map((x,i) => [x,standard.rmse_by_time[i]] as [number,number])},
    {name:t("Causal", "Causal"),color:'var(--viz-2)',points:data.times.map((x,i) => [x,causal.rmse_by_time[i]] as [number,number])},
  ];
  const weights = [{name:t("Peso causal", "Causal weight"),color:'var(--viz-2)',points:data.slab_times.map((x,i) => [x,causal.weights[i]] as [number,number])}];
  return <Widget locale={locale} layout="bottom" hint={t("Recorre los estados guardados y compara error por tiempo físico y peso por bloque. No presupongas que el remedio gane.", "Browse saved states and compare error by physical time and weight by block. Do not assume the remedy wins.")}
    onReset={() => {setStep(1);setScenario('hard');}}
    controls={<><Segmented label={t("Convección", "Convection")} value={scenario} onChange={v=>{setScenario(v);setStep(1);}} options={[{value:'hard',label:t("β = 5, 5 bloques", "β = 5, 5 blocks")},{value:'refined',label:t("β = 1, 32 bloques", "β = 1, 32 blocks")}]} />
      <Slider label={t("Estado guardado", "Saved state")} value={step} min={0} max={3} step={1} onChange={setStep} format={v => `${data.runs[0].snapshots[v].step} ${t('pasos', 'steps')}`} /></>}
    readouts={<><Readout label={t("RMSE final estándar", "Final standard RMSE")} value={num(standard.rmse_by_time.at(-1)!,4)} />
      <Readout label={t("RMSE final causal", "Final causal RMSE")} value={num(causal.rmse_by_time.at(-1)!,4)} />
      <Readout label={t("Peso del último bloque", "Last block weight")} value={num(causal.weights.at(-1)!,4)} /></>}>
    <LineChart series={errors} x={{label:t("Tiempo físico", "Physical time"),domain:[0,1]}} y={{label:t("RMSE espacial", "Spatial RMSE")}} height={220} />
    <LineChart series={weights} x={{label:t('Centro del bloque', 'Block center'),domain:[0,1]}} y={{label:t("Peso causal", "Causal weight"),domain:[0,1]}} height={200} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t('Convección periódica manufacturada', 'Manufactured periodic convection')}, β = {data.beta}, ε = {data.epsilon}, {data.slab_times.length} {t('bloques y semilla 25. En cada caso ambos modelos usan la misma arquitectura y presupuesto. Las curvas son ejecuciones reales, no una garantía de mejora; la evaluación usa puntos espaciales distintos de los de colocación.', 'blocks and seed 25. In each case both models use the same architecture and budget. Curves are actual runs, not a guarantee of improvement; evaluation uses spatial points distinct from collocation.')}</p>
  </Widget>;
}
