import {useState} from 'react';
import {Widget,Select,Readout,LineChart,num} from '@/widgets/kit';
import data from './sanity.json';

type Curve={fractions:number[];deletion:number[];insertion:number[];deletion_auc:number;insertion_auc:number};
const curves=data.curves as Record<string,Record<string,Curve>>;
const labels:Record<string,string>={grad:"Gradient",grad_x_input:"Gradient × input",ig:'IG',gradcam:"Grad-CAM",guided:"Guided Backprop",aleatorio:"Random"};
/** Borrado e inserción observados en el clasificador CIFAR-10. */
export default function CifarCurves(){
 const [method,setMethod]=useState('grad'),[reference,setReference]=useState('cero');const curve=curves[method][reference];
 return <Widget locale="en" layout="bottom" hint="The score is the class logit predicted before deletion. Compare rankings and replacement values for the same image."
 onReset={()=>{setMethod('grad');setReference('cero')}}
 controls={<><Select label="Attribution ranking" value={method} onChange={setMethod} options={Object.keys(curves).map(v=>({value:v,label:labels[v]}))}/><Select label="Replacement" value={reference} onChange={setReference} options={[{value:'cero',label:"Black"},{value:'media',label:"Training mean"},{value:'difuminada',label:"Blurred image"}]}/></>}
 readouts={<><Readout label="Deletion AUC" value={num(curve.deletion_auc,3)}/><Readout label="Insertion AUC" value={num(curve.insertion_auc,3)}/></>}>
 <LineChart height={260} x={{label:"Fraction of pixels",domain:[0,1]}} y={{label:"Logit of the target class"}} series={[
  {name:"Deletion",color:'var(--viz-1)',points:curve.fractions.map((x,i)=>[x,curve.deletion[i]] as [number,number])},
  {name:"Insertion",color:'var(--viz-2)',points:curve.fractions.map((x,i)=>[x,curve.insertion[i]] as [number,number])}]}/>
 </Widget>;
}
