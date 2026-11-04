import { useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { panel, placeboSelection } from './sdid-model';

export default function PlaceboSpaghetti(){
  const [k,setK]=useState(5),[ref,width]=useWidth<HTMLDivElement>(640,260),{treated,retained,rank,total,fraction}=placeboSelection(k);
  const values=[...treated.gap,...retained.flatMap(p=>p.gap)],range=Math.max(.5,...values.map(Math.abs))*1.1;
  const left=48,right=width-16,top=17,bottom=235,x=(t:number)=>left+t/(panel.periods-1)*(right-left),y=(v:number)=>bottom-(v+range)/(2*range)*(bottom-top);
  const path=(a:number[])=>a.map((v,t)=>r2(x(t))+','+r2(y(v))).join(' '),paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Cambia el filtro de ajuste previo y observa qué placebos y rangos quedan." onReset={()=>setK(5)}
    controls={<Slider label="Máximo RMSPE previo relativo k" min={1} max={10} step={.5} value={k} onChange={setK}/>}
    readouts={<><Readout label="Placebos retenidos" value={`${retained.length} / ${panel.placebos.length-1}`}/><Readout label="Razón tratada pos/pre" value={num(treated.ratio,2)}/><Readout label="Rango descriptivo" value={`${rank} / ${total} = ${num(fraction,3)}`} emphasis/></>}>
    <p style={paragraph}>La línea naranja es la brecha de la unidad tratada; las grises son reasignaciones placebo cuyo RMSPE previo no supera k veces el de la tratada. Cada comparación vuelve a ajustar los pesos con sus propios donantes.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="270" viewBox={'0 0 '+width+' 270'} role="img" aria-label="Brechas de la unidad tratada y de los placebos retenidos">
      <rect x={r2(x(panel.pre_periods-.5))} y={top} width={r2(right-x(panel.pre_periods-.5))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".07"/>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--ink-2)" strokeDasharray="4 4"/>
      {retained.map(p=><polyline key={p.unit} points={path(p.gap)} fill="none" stroke="var(--ink-2)" strokeOpacity=".55" strokeWidth="1.5"/>)}
      <polyline points={path(treated.gap)} fill="none" stroke="var(--viz-2)" strokeWidth="3"/>
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(range,1)}</text><text x={left-6} y={y(0)+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text><text x={left-6} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(-range,1)}</text>
      {[0,3,6,9,12,15,17].map(t=><text key={t} x={x(t)} y="252" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{t}</text>)}<text x={(left+right)/2} y="269" textAnchor="middle" fill="var(--ink)" fontSize="12">Período</text>
    </svg></div>
    <Legend items={[{label:'Tratada',color:'var(--viz-2)'},{label:'Placebos retenidos',color:'var(--ink-2)'},{label:'Después de la intervención',color:'var(--viz-1)',kind:'area'}]}/>
    <p style={paragraph}>Modelo simulado: 11 unidades, 12 períodos previos y 6 posteriores; factores latentes, tendencia común y ruido, con semilla 2722. Solo la unidad 0 recibe un efecto de −2 después del corte. No son datos de California.</p>
    <p style={paragraph}>Cada unidad se compara con la combinación convexa de las otras diez que minimiza el error cuadrático previo. La razón divide RMSPE posterior entre RMSPE previo; el rango cuenta la tratada y las razones retenidas al menos tan grandes, incluidos empates. Se {panel.placebos.length-1-retained.length===1?'excluye':'excluyen'} {panel.placebos.length-1-retained.length} placebo{panel.placebos.length-1-retained.length===1?'':'s'} con peor ajuste que el umbral elegido.</p>
    <p style={paragraph}>El rango filtrado es descriptivo: cambiar el filtro cambia también su denominador y no garantiza una prueba exacta. Sin filtro, una interpretación como valor p requiere una asignación compatible con el nulo y la permutación; aquí la unidad 0 se fijó por diseño. La unidad efectivamente tratada participa como donante en otros placebos y, si hay efecto, puede contaminarlos. Véase <a href="https://economics.mit.edu/sites/default/files/publications/jel.20191450.pdf" target="_blank" rel="noreferrer">Abadie (2021)</a>.</p>
  </Widget>;
}
