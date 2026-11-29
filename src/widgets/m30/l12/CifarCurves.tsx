import CifarCurvesEnglish from './CifarCurves.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,LineChart,num} from '@/widgets/kit';
import data from './sanity.json';

type Curve={fractions:number[];deletion:number[];insertion:number[];deletion_auc:number;insertion_auc:number};
const curves=data.curves as Record<string,Record<string,Curve>>;
const labels:Record<string,string>={grad:'Gradiente',grad_x_input:'Gradiente × entrada',ig:'IG',gradcam:'Grad-CAM',guided:'Guided Backprop',aleatorio:'Aleatorio'};
/** Borrado e inserción observados en el clasificador CIFAR-10. */
function CifarCurvesSpanish(){
 const [method,setMethod]=useState('grad'),[reference,setReference]=useState('cero');const curve=curves[method][reference];
 return <Widget layout="bottom" hint="La escala es el logit de la clase predicha antes de borrar. Compara órdenes y valores de reemplazo en la misma imagen."
 onReset={()=>{setMethod('grad');setReference('cero')}}
 controls={<><Select label="Orden de atribución" value={method} onChange={setMethod} options={Object.keys(curves).map(v=>({value:v,label:labels[v]}))}/><Select label="Reemplazo" value={reference} onChange={setReference} options={[{value:'cero',label:'Negro'},{value:'media',label:'Media de entrenamiento'},{value:'difuminada',label:'Imagen difuminada'}]}/></>}
 readouts={<><Readout label="Área borrado" value={num(curve.deletion_auc,3)}/><Readout label="Área inserción" value={num(curve.insertion_auc,3)}/></>}>
 <LineChart height={260} x={{label:'Fracción de píxeles',domain:[0,1]}} y={{label:'Logit de la clase objetivo'}} series={[
  {name:'Borrado',color:'var(--viz-1)',points:curve.fractions.map((x,i)=>[x,curve.deletion[i]] as [number,number])},
  {name:'Inserción',color:'var(--viz-2)',points:curve.fractions.map((x,i)=>[x,curve.insertion[i]] as [number,number])}]}/>
 </Widget>;
}


export default function CifarCurves({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <CifarCurvesEnglish /> : <CifarCurvesSpanish />;
}
