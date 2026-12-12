import { useState } from 'react';
import { Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { signModel, times } from './models';

export default function TWFESignFlip({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [g1,setG1]=useState(2),[g2,setG2]=useState(4),[g3,setG3]=useState(6),[early,setEarly]=useState(20),[growth,setGrowth]=useState(1);
  const [ref,width]=useWidth<HTMLDivElement>(640,260), result=signModel([g1,g2,g3],early,growth);
  const ymin=Math.min(0,result.twfe)*1.15-.2,ymax=Math.max(1,...result.effects.flat())*1.1;
  const left=50,right=width-18,top=20,bottom=205,x=(t:number)=>left+t/7*(right-left),y=(v:number)=>bottom-(v-ymin)/(ymax-ymin)*(bottom-top);
  const rawLow=Math.min(0,result.twfe,result.average),rawHigh=Math.max(0,result.twfe,result.average),pad=(rawHigh-rawLow)*.1||1;
  const scaleLow=rawLow-pad,scaleHigh=rawHigh+pad,barLeft=72,barRight=width-16;
  const barX=(v:number)=>barLeft+(v-scaleLow)/(scaleHigh-scaleLow)*(barRight-barLeft);
  const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
  const dashes=[undefined,'9 3','2 3'];
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const negativeWeight=result.weights.flat().filter(v=>v< -1e-10).reduce((a,b)=>a+b,0);
  return <Widget locale={locale} layout="bottom" hint={en ? "Change the dates and dynamics. Compare average effects with TWFE and the contaminated DiD." : "Cambia las fechas y la dinámica. Compara el promedio de efectos con TWFE y con el DiD contaminado."} onReset={()=>{setG1(2);setG2(4);setG3(6);setEarly(20);setGrowth(1);}}
    controls={<><Slider label={en ? "Early adoption" : "Adopción temprana"} min={1} max={3} step={1} value={g1} onChange={v=>setG1(Math.min(v,g2-1))}/><Slider label={en ? "Middle adoption" : "Adopción intermedia"} min={2} max={6} step={1} value={g2} onChange={v=>setG2(Math.max(g1+1,Math.min(v,g3-1)))}/><Slider label={en ? "Late adoption" : "Adopción tardía"} min={3} max={7} step={1} value={g3} onChange={v=>setG3(Math.max(v,g2+1))}/><Slider label={en ? "Early magnitude" : "Amplitud temprana"} min={.2} max={25} step={.2} value={early} onChange={setEarly}/><Slider label={en ? "Effect growth" : "Crecimiento de los efectos"} min={0} max={2} step={.1} value={growth} onChange={setGrowth}/></>}
    readouts={<><Readout label="TWFE" value={num(result.twfe,2)} emphasis/><Readout label={en ? "ATT per exposure" : "ATT por exposición"} value={num(result.average,2)}/><Readout label={en ? "Middle vs early DiD" : "DiD intermedia frente a temprana"} value={num(result.forbidden,2)}/></>}>
    <p style={paragraph}>{en ? <>Lines show each cohort’s true effects since adoption. The dashed line is the TWFE coefficient. {result.twfe<0?'Here TWFE is negative even though all treated effects are positive.':'Here there is no sign reversal.'}</> : <>Las líneas muestran los efectos reales de cada cohorte desde su adopción. La línea discontinua es el coeficiente TWFE. {result.twfe<0?'En este estado, TWFE es negativo aunque todos los efectos tratados son positivos.':'En este estado, no hay inversión de signo.'}</>}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="247" viewBox={'0 0 '+width+' 247'} role="img" aria-label={en ? "Positive cohort effects and fixed-effects coefficient" : "Efectos positivos por cohorte y coeficiente de efectos fijos"}>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--line)"/>
      <line x1={left} x2={right} y1={r2(y(result.twfe))} y2={r2(y(result.twfe))} stroke="var(--ink-2)" strokeDasharray="5 4" strokeWidth="2"/>
      {result.dates.map((g,i)=><polyline key={g} points={times.filter(t=>t>=g).map(t=>r2(x(t))+','+r2(y(result.effects[i][t]))).join(' ')} stroke={colors[i]} strokeDasharray={dashes[i]} fill="none" strokeWidth="2.5"/>)}
      {result.dates.map((g,i)=>times.filter(t=>t>=g).map(t=><circle key={i+'-'+t} cx={r2(x(t))} cy={r2(y(result.effects[i][t]))} r="2.5" fill={colors[i]}/>))}
      <text x={left-7} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(ymax,1)}</text><text x={left-7} y={y(0)+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text>
      {times.map(t=><text key={t} x={x(t)} y="222" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{t}</text>)}<text x={(left+right)/2} y="245" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? 'Period' : 'Período'}</text>
    </svg></div>
    <div style={{display:'flex',flexWrap:'wrap',gap:'.4rem 1rem',fontSize:'var(--text-sm)'}}>
      {[{label:en ? 'Early' : 'Temprana',color:colors[0],dash:undefined},{label:en ? 'Middle' : 'Intermedia',color:colors[1],dash:'9 3'},{label:en ? 'Late' : 'Tardía',color:colors[2],dash:'2 3'},{label:'TWFE',color:'var(--ink-2)',dash:'5 4'}].map(item=><span key={item.label} style={{display:'inline-flex',alignItems:'center',gap:'.3rem'}}><svg width="32" height="8" aria-hidden="true"><line x1="0" x2="32" y1="4" y2="4" stroke={item.color} strokeWidth="2.5" strokeDasharray={item.dash}/></svg>{item.label}</span>)}
    </div>
    <p style={paragraph}>{en ? 'Effects in the final period' : 'Efectos en el último período'} (t={times[times.length-1]}): {en ? 'early' : 'temprana'} {num(result.effects[0][times[times.length-1]],2)}; {en ? 'middle' : 'intermedia'} {num(result.effects[1][times[times.length-1]],2)}; {en ? 'late' : 'tardía'} {num(result.effects[2][times[times.length-1]],2)}.</p>
    <p style={paragraph}>{en ? "Magnified comparison of both estimands against zero:" : "Comparación ampliada de ambos estimandos frente a cero:"}</p>
    <svg width="100%" height="90" viewBox={'0 0 '+width+' 90'} role="img" aria-label={en ? "Magnified comparison of TWFE and ATT per exposure against zero" : "Comparación ampliada de TWFE y del ATT por exposición respecto a cero"}>
      <line x1={r2(barX(0))} x2={r2(barX(0))} y1="6" y2="68" stroke="var(--ink-2)" strokeDasharray="3 3"/>
      {[{label:'TWFE',v:result.twfe,color:'var(--viz-2)',row:23},{label:'ATT',v:result.average,color:'var(--viz-1)',row:53}].map(q=><g key={q.label}>
        <text x="2" y={q.row+4} fill="var(--ink)" fontSize="11">{q.label}</text>
        <line x1={r2(barX(0))} x2={r2(barX(q.v))} y1={q.row} y2={q.row} stroke={q.color} strokeWidth="8" strokeLinecap="round"/>
        <circle cx={r2(barX(q.v))} cy={q.row} r="3" fill={q.color}/>
      </g>)}
      <text x={r2(barX(0))} y="85" textAnchor="middle" fill="var(--ink-2)" fontSize="10">0</text>
    </svg>
    <p style={paragraph}>{en ? "Noise-free population model: 20 units in each treated cohort and 20 never treated, t=0,…,7. Without treatment Y(0)=α_g+0.3t; after adoption, τ(g,t)=a_g[1+b(t−g)²], with adjustable early a, middle and late a equal to 1, and adjustable b. Parallel trends and no anticipation hold by construction." : "Modelo poblacional sin ruido: 20 unidades en cada cohorte tratada y 20 nunca tratadas, t=0,…,7. Sin tratamiento Y(0)=α_g+0,3t; tras adoptar, τ(g,t)=a_g[1+b(t−g)²], con a temprana ajustable, a intermedia y tardía iguales a 1, y b ajustable. Hay tendencias paralelas y no anticipación por construcción."}</p>
    <p style={paragraph}>{en ? <>The shown DiD compares the middle cohort with the already-treated early cohort, using periods between adoptions as pre and the rest as post. Total negative weight on treated-cell effects in TWFE is {num(negativeWeight,3)}. These are distinct from the nonnegative Goodman-Bacon 2×2 comparison weights.</> : <>El DiD mostrado compara la cohorte intermedia con la temprana ya tratada, usando los períodos entre ambas adopciones como pre y el resto como pos. El peso negativo total sobre efectos de celdas tratadas en TWFE es {num(negativeWeight,3)}. Esos pesos no son los pesos, no negativos, de las comparaciones 2×2 de Goodman-Bacon.</>}</p>
    <p style={paragraph}>{en ? 'The average weights each treated exposure equally. In this exact model it matches both aggregation of cohort-time ATTs using never-treated controls and imputation of Y(0) fitted on untreated observations. Changing estimators does not replace their assumptions. See ' : 'El promedio pondera por igual cada exposición tratada. En este modelo exacto coincide tanto con agregar los ATT por cohorte y tiempo usando nunca tratados como con imputar Y(0) ajustado en observaciones no tratadas. Cambiar de estimador no sustituye sus supuestos. Véase '}<a href="https://www.nber.org/papers/w25018" target="_blank" rel="noreferrer">Goodman-Bacon</a>.</p>
  </Widget>;
}
