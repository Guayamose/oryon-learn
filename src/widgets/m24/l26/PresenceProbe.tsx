import {useState} from 'react';
import {Widget,Segmented,Readout,BarChart,pct} from '@/widgets/kit';
import data from './groundData.json';
type Model='clip'|'before'|'after';type Negative='aleatorio'|'correlacionado';
type Result={n:number;yes:number;correct:number};
type Probe={presente:Result;'ausente aleatorio':Result;'ausente correlacionado':Result;'prior texto'?:Result};

/** Compara respuestas de presencia sobre positivos y negativos controlados. */
export default function PresenceProbe(){
 const [model,setModel]=useState<Model>('before'),[negative,setNegative]=useState<Negative>('correlacionado');
 const probe=(model==='clip'?data.clip:model==='before'?data.pope_before:data.pope_after) as Probe;
 const pos=probe.presente,neg=probe[`ausente ${negative}`],total=pos.n+neg.n,yes=pos.yes+neg.yes;
 const precision=yes?pos.yes/yes:null,accuracy=(pos.correct+neg.correct)/total;
 return <Widget layout="bottom" hint="Compara un negativo aleatorio con uno correlacionado y cambia el método. La prueba es sintética y no es el benchmark oficial POPE." onReset={()=>{setModel('before');setNegative('correlacionado')}}
 controls={<><Segmented label="Modelo" value={model} onChange={setModel} options={[{value:'clip',label:'OpenCLIP'},{value:'before',label:'VLM antes DPO'},{value:'after',label:'VLM después DPO'}]}/><Segmented label="Negativos" value={negative} onChange={setNegative} options={[{value:'aleatorio',label:'Aleatorios'},{value:'correlacionado',label:'Correlacionados'}]}/></>}
 readouts={<><Readout label="Exactitud" value={pct(accuracy)}/><Readout label="Tasa de síes" value={pct(yes/total)}/><Readout label="Precisión del sí" value={precision==null?'Indefinida':pct(precision)}/><Readout label="Recall del sí" value={pct(pos.yes/pos.n)}/><Readout label="Sí con vector nulo" value={probe['prior texto']?`${probe['prior texto'].yes}/${probe['prior texto'].n}`:'No aplicado'}/></>}>
 <p style={{padding:'0 .8rem'}}>Porcentaje de respuestas «sí»</p>
 <BarChart data={[{label:'Objeto presente',value:pos.yes/pos.n},{label:'Objeto ausente',value:neg.yes/neg.n}]} y={{domain:[0,1]}} format={v=>pct(v,0)} height={220}/>
 <p style={{padding:'0 .8rem'}}>Las escenas originales tienen bloques rojo y azul. El negativo correlacionado elimina los píxeles rojos y conserva el azul; el aleatorio pregunta por un color ausente elegido con semilla fija. El VLM fuerza la elección entre los logits de «yes» y «no»; OpenCLIP compara similitudes con frases positiva y negativa. Son mecanismos diferentes, no un ranking general. El control nulo repite la misma entrada visual anulada; no son muestras independientes.</p>
 </Widget>;
}
