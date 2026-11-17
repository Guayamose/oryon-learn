import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
export default function Delta(){
 const [angle,setAngle]=useState(60),[value,setValue]=useState(.5),[step,setStep]=useState(3);
 const th=angle*Math.PI/180,k1=[1,0],k2=[Math.cos(th),Math.sin(th)],pairs=[[k1,1],[k2,-1],[k1,value]] as [number[],number][];
 let add=[0,0],delta=[0,0];for(const [k,v] of pairs.slice(0,step)){const old=delta[0]*k[0]+delta[1]*k[1];add=add.map((z,i)=>z+v*k[i]);delta=delta.map((z,i)=>z+(v-old)*k[i]);}
 const query=(s:number[],k:number[])=>s[0]*k[0]+s[1]*k[1];
 return <Widget hint="Dos claves unitarias y valores escalares. La última escritura reemplaza la primera clave; β = 1. Si las claves se parecen, una corrección sobre una también altera la otra." onReset={()=>{setAngle(60);setValue(.5);setStep(3);}} controls={<><Slider label="Ángulo entre claves" min={0} max={90} step={5} value={angle} onChange={setAngle}/><Slider label="Nuevo valor de la primera clave" min={-1} max={1} step={.1} value={value} onChange={setValue}/><Slider label="Escrituras realizadas" min={1} max={3} step={1} value={step} onChange={setStep}/></>} readouts={<><Readout label="Producto entre claves" value={num(k2[0],3)}/><Readout label="Aditiva: consulta clave 1" value={num(query(add,k1),3)}/><Readout label="Delta: consulta clave 1" value={num(query(delta,k1),3)} emphasis/><Readout label="Aditiva: consulta clave 2" value={num(query(add,k2),3)}/><Readout label="Delta: consulta clave 2" value={num(query(delta,k2),3)}/></>}><div style={{padding:16,lineHeight:1.6}}>Escrituras: <strong>k₁ → 1</strong>, <strong>k₂ → −1</strong>, <strong>k₁ → {num(value,1)}</strong>. Consulta ambas claves tras cada paso y compara el objetivo más reciente con las lecturas.</div></Widget>;
}
