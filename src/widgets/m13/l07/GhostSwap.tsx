import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {Widget, Player, useStepper, Readout} from '@/widgets/kit';
export default function GhostSwap({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
 const stepper=useStepper(5,{interval:850}), s=stepper.step, sign=[1,-1,-1,1];
 return <Widget locale={locale} onReset={stepper.reset} hint={tr("Las dos muestras son intercambiables porque cada pareja es i.i.d. El signo cambia la orientación de la diferencia de cada pareja.", "The two samples are exchangeable because each pair is i.i.d. The sign changes the orientation of each pair's difference.")}
 controls={<Player locale={locale} stepper={stepper} label={n=>`${n} ${tr("de 4 parejas procesadas", "of 4 pairs processed")}`}/>}
 readouts={<><Readout label={tr("Parejas procesadas", "Pairs processed")} value={`${s}/4`}/><Readout label={tr("Intercambios", "Swaps")} value={String(sign.slice(0,s).filter(v=>v<0).length)} emphasis/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{sign.map((v,i)=>{const swapped=i<s&&v<0;return <div key={i} style={{border:'1px solid var(--viz-axis)',borderRadius:6,padding:12,color:'var(--ink)',textAlign:'center'}}><strong>{tr("Pareja ", "Pair ")}{i+1}</strong><div>σ = {v>0?'+1':'−1'}</div><div style={{color:'var(--viz-1)'}}>{swapped?`z′${i+1} | z${i+1}`:`z${i+1} | z′${i+1}`}</div><small>{i>=s?tr("pendiente", "pending"):swapped?tr("intercambiada", "swapped"):tr("sin intercambio", "not swapped")}</small></div>;})}</div>
 </Widget>;
}
