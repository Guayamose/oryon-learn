import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './hybrid_data.json';

/** Trayectorias y métricas reales de los dos horizontes de entrenamiento. */
export default function HybridRollout({ locale = 'es' }: { locale?: Locale }) {
  const t = (es: string, en: string) => locale === 'en' ? en : es;
  const [frame,setFrame]=useState(1);
  const [view,setView]=useState<'profile'|'error'|'energy'>('profile');
  const snap=data.frames[frame],step=snap.step;
  const points=(a:number[])=>a.map((v,i)=>[2*Math.PI*i/a.length,v] as [number,number]);
  const times=(a:number[])=>a.map((v,i)=>[i*data.dt,v] as [number,number]);
  const series=view==='profile'?[
    {name:t("Referencia", "Reference"),color:'var(--ink-2)',dashed:true,points:points(snap.reference)},
    {name:t("Grueso", "Coarse"),color:'var(--viz-1)',points:points(snap.grueso)},
    {name:t("Un paso", "One step"),color:'var(--viz-2)',points:points(snap.un_paso)},
    {name:t("Ocho pasos", "Eight steps"),color:'var(--viz-3)',points:points(snap.ocho_pasos)},
  ]:view==='error'?[
    {name:t("Grueso", "Coarse"),color:'var(--viz-1)',points:times(data.errors.grueso)},
    {name:t("Un paso", "One step"),color:'var(--viz-2)',points:times(data.errors.un_paso)},
    {name:t("Ocho pasos", "Eight steps"),color:'var(--viz-3)',points:times(data.errors.ocho_pasos)},
  ]:[
    {name:t("Referencia", "Reference"),color:'var(--ink-2)',dashed:true,points:times(data.reference_energy)},
    {name:t("Grueso", "Coarse"),color:'var(--viz-1)',points:times(data.energy.grueso)},
    {name:t("Un paso", "One step"),color:'var(--viz-2)',points:times(data.energy.un_paso)},
    {name:t("Ocho pasos", "Eight steps"),color:'var(--viz-3)',points:times(data.energy.ocho_pasos)},
  ];
  return <Widget locale={locale} layout="bottom" hint={t("Recorre los pasos guardados y cambia entre un perfil, el error medio y la energía; el entrenamiento de ocho pasos cuesta más.", "Browse saved steps and switch between profile, mean error and energy; eight-step training costs more.")}
    onReset={()=>{setFrame(1);setView('profile');}}
    controls={<><Segmented label={t("Vista", "View")} value={view} onChange={setView} options={[{value:'profile',label:t("Perfil", "Profile")},{value:'error',label:'Error'},{value:'energy',label:t("Energía", "Energy")}]} />
      <Slider label={t("Estado guardado", "Saved state")} value={frame} min={0} max={4} step={1} onChange={setFrame} format={v=>`${data.frames[v].step} ${t('pasos', 'steps')}`} /></>}
    readouts={<><Readout label={t("Error medio grueso", "Mean coarse error")} value={num(data.errors.grueso[step],4)} />
      <Readout label={t("Error medio un paso", "Mean one-step error")} value={num(data.errors.un_paso[step],4)} />
      <Readout label={t("Error medio ocho pasos", "Mean eight-step error")} value={num(data.errors.ocho_pasos[step],4)} /></>}>
    <LineChart series={series} x={{label:view==='profile'?t("Posición periódica", "Periodic position"):t("Tiempo físico", "Physical time")}}
      y={{label:view==='profile'?t("Estado", "State"):view==='error'?t("Error relativo medio", "Mean relative error"):t("Energía media", "Mean energy")}} marker={view==='profile'?undefined:step*data.dt} height={250} />
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>{t("Burgers periódico sin forzamiento, 12 entradas reservadas y una semilla; perfil de la primera entrada, métricas promediadas sobre las 12. La referencia de 64 puntos no es exacta y la conservación de media no garantiza estabilidad futura.", "Unforced periodic Burgers, 12 held-out inputs and one seed; profile of the first input, metrics averaged over all 12. The 64-point reference is not exact and mean conservation does not guarantee future stability.")}</p>
  </Widget>;
}
