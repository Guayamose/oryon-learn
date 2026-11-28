import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './control_data.json';

/** Trayectorias guardadas de dos optimizaciones diferenciables reales. */
export default function DifferentiableControl({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [scenario,setScenario]=useState('0');
  const [iteration,setIteration]=useState(0);
  const [horizon,setHorizon]=useState(20);
  const run=data.experiments[Number(scenario)],snap=run.snapshots[iteration];
  const points=(values:number[])=>values.map((y,i)=>[2*Math.PI*i/values.length,y] as [number,number]);
  return <Widget locale={locale} layout="bottom" hint={t("Elige uno de los dos perfiles objetivo y recorre las iteraciones reales. El mapa caótico es un ejemplo separado, no el solver de Burgers.", "Choose one of the two target profiles and browse actual iterations. The chaotic map is a separate example, not the Burgers solver.")}
    onReset={()=>{setScenario('0');setIteration(0);setHorizon(20);}}
    controls={<><Segmented label={t("Perfil objetivo", "Target profile")} value={scenario} onChange={v=>{setScenario(v);setIteration(0);}} options={[{value:'0',label:t("Objetivo A", "Target A")},{value:'1',label:t("Objetivo B", "Target B")}]} />
      <Slider label={t("Iteración guardada", "Saved iteration")} value={iteration} min={0} max={4} step={1} onChange={setIteration} format={v=>`${run.snapshots[v].iteration}`} />
      <Slider label={t("Horizonte del mapa caótico", "Chaotic map horizon")} value={horizon} min={1} max={60} step={1} onChange={setHorizon} /></>}
    readouts={<><Readout label={t("Objetivo regularizado", "Regularized objective")} value={num(snap.loss,5)} /><Readout label={t("Coeficiente seno", "Sine coefficient")} value={num(snap.params[0],3)} />
      <Readout label={t("log10 de sensibilidad", "log10 sensitivity")} value={num(data.chaos_log10[horizon-1][1],2)} /></>}>
    <LineChart series={[
      {name:t("Objetivo", "Target"),color:'var(--ink-2)',dashed:true,points:points(run.target)},
      {name:t("Estado final", "Final state"),color:'var(--viz-1)',points:points(snap.prediction)},
    ]} x={{label:t("Posición periódica", "Periodic position"),domain:[0,2*Math.PI]}} y={{label:t("Estado", "State")}} height={220} />
    <LineChart series={[{name:t("Sensibilidad del mapa", "Map sensitivity"),color:'var(--viz-2)',points:data.chaos_log10 as [number,number][]}]}
      x={{label:t("Número de iteraciones", "Number of iterations")}} y={{label:t("log10 |derivada|", "log10 |derivative|")}} marker={horizon} height={200} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Control: Burgers periódico, 160 pasos RK4 y dos modos de forzamiento. La segunda gráfica muestra la derivada del mapa logístico caótico; sus picos dependen de la trayectoria y no son una garantía de crecimiento monótono.", "Control: periodic Burgers, 160 RK4 steps and two forcing modes. The second plot shows the chaotic logistic-map derivative; its peaks depend on the trajectory and do not guarantee monotonic growth.")}</p>
  </Widget>;
}
