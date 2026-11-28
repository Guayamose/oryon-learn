import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Slider, Readout, ScatterPlot } from '@/widgets/kit';

/** Presupuesto ilustrativo de respuesta, sin predecir decisiones de un comité real. */
export default function RebuttalTriage({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [selected,setSelected]=useState([true,true,false]); const [hours,setHours]=useState(8); const [words,setWords]=useState(400);
  const items=[{label:tr("Baseline comparable"),cost:5,space:180,severity:3},{label:tr("Ablación con varias semillas"),cost:3,space:160,severity:2},{label:tr("Notación confusa"),cost:1,space:100,severity:1}];
  const used=items.reduce((s,x,i)=>s+(selected[i]?x.cost:0),0);const text=items.reduce((s,x,i)=>s+(selected[i]?x.space:0),0);
  return <Widget locale={locale} layout="bottom" hint={tr("Selecciona objeciones y modifica el presupuesto. Costes y gravedad son hipotéticos, no predicen el veredicto.")} onReset={()=>{setSelected([true,true,false]);setHours(8);setWords(400);}} controls={<><Slider label={tr("Horas disponibles")} value={hours} min={1} max={12} step={1} onChange={setHours}/><Slider label={tr("Palabras disponibles")} value={words} min={100} max={600} step={50} onChange={setWords}/>{items.map((x,i)=><Toggle key={x.label} label={x.label} checked={selected[i]} onChange={value=>setSelected(s=>s.map((v,j)=>i===j?value:v))}/>)}</>} readouts={<><Readout label={tr("Horas necesarias / disponibles")} value={`${used} / ${hours}`}/><Readout label={tr("Palabras necesarias / disponibles")} value={`${text} / ${words}`}/></>}>
    <ScatterPlot points={items.map((x,i)=>({x:x.cost,y:x.severity,group:selected[i]?0:1,label:x.label}))} groups={[tr("Seleccionada"),tr("Sin cubrir")]} x={{label:tr("Horas estimadas"),domain:[0,6]}} y={{label:tr("Gravedad ilustrativa"),domain:[0,4]}} height={220}/>
    <p>{used<=hours&&text<=words?tr("El plan cabe en ambos presupuestos. Aún debes comprobar si las respuestas abordan las objeciones."):tr("El plan supera al menos un presupuesto: recorta alcance o explica qué queda pendiente.")}</p>
    <ul>{items.map((x,i)=><li key={x.label}>{x.label}: {x.cost} h {en ? "and" : "y"} {x.space} {" "}{tr("palabras")}{" "}{selected[i]?tr("(seleccionada)"):tr("(sin cubrir)")}</li>)}</ul>
  </Widget>;
}
