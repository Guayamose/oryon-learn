import type { Locale } from '@/lib/i18n';
import { Widget, Readout, Player, useStepper } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

/** Muestra cómo un colisionador se moraliza y pierde una independencia marginal. */
export default function Moralize({ locale: localeOverride }: { locale?: Locale } = {}){
  const en=useWidgetLocale(localeOverride)==='en';
  const stepper=useStepper(3,{interval:900});
  const stage=stepper.step;
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Move from the directed network to the moral graph. The link between parents represents permitted dependence, not a measurement.':'Avanza de la red dirigida al grafo moral. El vínculo entre los padres representa una dependencia permitida, no una medición.'} onReset={stepper.reset} controls={<Player locale={localeOverride} stepper={stepper} label={s=>(en?['DAG','Connect parents','Remove arrows']:['DAG','Unir padres','Quitar flechas'])[s]}/>} readouts={<><Readout label={en?'Before':'Antes'} value={en?'A ⟂ B marginally':'A ⟂ B marginalmente'}/><Readout label={en?'After':'Después'} value={stage===0?'A ⟂ B':en?'A ⟂ B not guaranteed':'sin garantía de A ⟂ B'}/></>}>
    <svg viewBox="0 0 360 220" role="img" aria-label={en?'Moralization of a collider':'Moralización de un colisionador'} style={{width:'100%',maxHeight:260}}>
      <defs><marker id="moral-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-3)"/></marker></defs>
      <line x1="85" y1="67" x2="164" y2="153" stroke="var(--ink-3)" strokeWidth="2" markerEnd={stage<2?'url(#moral-arrow)':undefined}/>
      <line x1="275" y1="67" x2="196" y2="153" stroke="var(--ink-3)" strokeWidth="2" markerEnd={stage<2?'url(#moral-arrow)':undefined}/>
      {stage>0&&<line x1="93" y1="50" x2="267" y2="50" stroke="var(--viz-5)" strokeWidth="3"/>}
      {[[75,50,'A'],[285,50,'B'],[180,170,'C']].map(([x,y,label])=><g key={label}><circle cx={x} cy={y} r="20" fill="var(--viz-surface)" stroke="var(--line-strong)" strokeWidth="2"/><text x={x} y={Number(y)+5} textAnchor="middle" fill="var(--ink)">{label}</text></g>)}
    </svg>
    <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'In DAG A → C ← B the collider blocks the marginal path. The new A-B edge means the moral graph no longer separates it; the original joint distribution stays the same.':'En el DAG A → C ← B el colisionador bloquea el camino marginal. La arista nueva A-B hace que el grafo moral no lo separe; la conjunta original sigue siendo la misma.'}</p>
  </Widget>;
}
