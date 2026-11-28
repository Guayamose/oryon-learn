import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

/** Contrasta un factor triple con tres factores por pares en el mismo grafo triangular. */
export default function FactorAmbiguity({ locale: localeOverride }: { locale?: Locale } = {}){
  const en=useWidgetLocale(localeOverride)==='en';
  const [mode,setMode]=useState<'pairs'|'triple'>('pairs'),[j,setJ]=useState(.4),[k,setK]=useState(.8);
  const states=Array.from({length:8},(_,i)=>[i&1?1:-1,i&2?1:-1,i&4?1:-1]);
  const weights=states.map(([a,b,c])=>Math.exp(j*(a*b+b*c+a*c)+(mode==='triple'?k*a*b*c:0))),z=weights.reduce((a,b)=>a+b,0);
  const third=states.reduce((s,[a,b,c],i)=>s+weights[i]*a*b*c,0)/z;
  return <Widget locale={localeOverride} layout="bottom" hint={en?'Change the factorization and move K. Both models have triangular graphs, but the triple factor can express a third-order interaction.':'Cambia de factorización y mueve K. Ambos modelos tienen grafo triangular, pero el factor triple puede expresar una interacción de orden tres.'} onReset={()=>{setMode('pairs');setJ(.4);setK(.8);}} controls={<><Segmented label={en?'Factors':'Factores'} value={mode} onChange={setMode} options={[{value:'pairs',label:en?'Three pairs':'Tres pares'},{value:'triple',label:en?'One triple':'Un triple'}]}/><Slider label={en?'Pair interaction J':'Interacción por pares J'} value={j} min={-.5} max={1} step={.1} onChange={setJ}/><Slider label={en?'Triple interaction K (triple model only)':'Interacción triple K (solo modelo triple)'} value={k} min={-1} max={1} step={.1} onChange={setK}/></>} readouts={<><Readout label={en?'General-family dimension':'Dimensión de familia general'} value={mode==='pairs'?'6':'7'}/><Readout label="E[X₁X₂X₃]" value={third.toFixed(3)}/><Readout label="P(+,+,+)" value={(weights[7]/z).toFixed(3)}/></>}>
    <svg viewBox="0 0 360 230" role="img" aria-label={en?'Factor graph over three variables':'Grafo de factores sobre tres variables'} style={{width:'100%',maxHeight:270}}>
      {mode==='pairs'?<><line x1="75" y1="50" x2="180" y2="50" stroke="var(--line-strong)"/><line x1="180" y1="50" x2="285" y2="50" stroke="var(--line-strong)"/><line x1="75" y1="50" x2="125" y2="115" stroke="var(--line-strong)"/><line x1="125" y1="115" x2="180" y2="180" stroke="var(--line-strong)"/><line x1="285" y1="50" x2="235" y2="115" stroke="var(--line-strong)"/><line x1="235" y1="115" x2="180" y2="180" stroke="var(--line-strong)"/>{[[180,50],[125,115],[235,115]].map(([x,y],i)=><rect key={i} x={x-7} y={y-7} width="14" height="14" fill="var(--viz-5)"/>)}</>:<><line x1="75" y1="50" x2="180" y2="100" stroke="var(--line-strong)"/><line x1="285" y1="50" x2="180" y2="100" stroke="var(--line-strong)"/><line x1="180" y1="180" x2="180" y2="100" stroke="var(--line-strong)"/><rect x="172" y="92" width="16" height="16" fill="var(--viz-5)"/></>}
      {[[75,50,'X₁'],[285,50,'X₂'],[180,180,'X₃']].map(([x,y,label])=><g key={label}><circle cx={x} cy={y} r="20" fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth="2"/><text x={x} y={Number(y)+5} textAnchor="middle" fill="var(--ink)">{label}</text></g>)}
    </svg><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Circles are variables; squares are factors. The dimensions refer to general positive families, not the symmetric two-slider example.':'Círculos: variables; cuadrados: factores. Las dimensiones indicadas son de las familias generales positivas, no del ejemplo simétrico de dos deslizadores.'}</p>
  </Widget>;
}
