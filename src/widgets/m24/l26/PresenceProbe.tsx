import {useState} from 'react';
import {Widget,Segmented,Readout,BarChart,pct} from '@/widgets/kit';
import data from './groundData.json';
type Model='clip'|'before'|'after';type Negative='aleatorio'|'correlacionado';
type Result={n:number;yes:number;correct:number};
type Probe={presente:Result;'ausente aleatorio':Result;'ausente correlacionado':Result;'prior texto'?:Result};

/** Compara respuestas de presencia sobre positivos y negativos controlados. */
export default function PresenceProbe({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [model,setModel]=useState<Model>('before'),[negative,setNegative]=useState<Negative>('correlacionado');
 const probe=(model==='clip'?data.clip:model==='before'?data.pope_before:data.pope_after) as Probe;
 const pos=probe.presente,neg=probe[`ausente ${negative}`],total=pos.n+neg.n,yes=pos.yes+neg.yes;
 const precision=yes?pos.yes/yes:null,accuracy=(pos.correct+neg.correct)/total;
 return <Widget layout="bottom" hint={english ? "Compare a random negative with a correlated one and change method. This synthetic test is not the official POPE benchmark." : "Compara un negativo aleatorio con uno correlacionado y cambia el método. La prueba es sintética y no es el benchmark oficial POPE."} onReset={()=>{setModel('before');setNegative('correlacionado')}}
 controls={<><Segmented label={english ? "Model" : "Modelo"} value={model} onChange={setModel} options={[{value:'clip',label:'OpenCLIP'},{value:'before',label:(english ? 'VLM before DPO' : 'VLM antes DPO')},{value:'after',label:(english ? 'VLM after DPO' : 'VLM después DPO')}]}/><Segmented label={english ? "Negatives" : "Negativos"} value={negative} onChange={setNegative} options={[{value:'aleatorio',label:(english ? 'Random' : 'Aleatorios')},{value:'correlacionado',label:(english ? 'Correlated' : 'Correlacionados')}]}/></>}
 readouts={<><Readout label={english ? "Accuracy" : "Exactitud"} value={pct(accuracy)}/><Readout label={english ? "Yes rate" : "Tasa de síes"} value={pct(yes/total)}/><Readout label={english ? "Yes precision" : "Precisión del sí"} value={precision==null?(english ? 'Undefined' : 'Indefinida'):pct(precision)}/><Readout label={english ? "Yes recall" : "Recall del sí"} value={pct(pos.yes/pos.n)}/><Readout label={english ? "Yes with zero vector" : "Sí con vector nulo"} value={probe['prior texto']?`${probe['prior texto'].yes}/${probe['prior texto'].n}`:(english ? 'Not applied' : 'No aplicado')}/></>}>
 <p style={{padding:'0 .8rem'}}>{english ? "Percentage of yes answers" : "Porcentaje de respuestas «sí»"}</p>
 <BarChart data={[{label:(english ? 'Object present' : 'Objeto presente'),value:pos.yes/pos.n},{label:(english ? 'Object absent' : 'Objeto ausente'),value:neg.yes/neg.n}]} y={{domain:[0,1]}} format={v=>pct(v,0)} height={220}/>
 <p style={{padding:'0 .8rem'}}>{english ? "Original scenes contain red and blue blocks. The correlated negative removes red pixels and retains blue; the random negative asks about an absent color chosen with a fixed seed. The VLM forces a choice between yes and no logits; OpenCLIP compares similarity to positive and negative phrases. These are different mechanisms, not a general ranking. The zero control repeats the same zeroed visual input; these are not independent samples." : "Las escenas originales tienen bloques rojo y azul. El negativo correlacionado elimina los píxeles rojos y conserva el azul; el aleatorio pregunta por un color ausente elegido con semilla fija. El VLM fuerza la elección entre los logits de «yes» y «no»; OpenCLIP compara similitudes con frases positiva y negativa. Son mecanismos diferentes, no un ranking general. El control nulo repite la misma entrada visual anulada; no son muestras independientes."}</p>
 </Widget>;
}
