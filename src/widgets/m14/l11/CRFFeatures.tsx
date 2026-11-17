import {useState} from 'react';
import {Widget,Toggle,Readout,Select} from '@/widgets/kit';
import {fitted,baselineAccuracy} from './crf-fitted';
const samples=[{label:'Lucia vive en Astoria',words:['Lucia','vive','en','Astoria'],truth:[0,0,0,1],hmm:[0,0,0,1]},{label:'Daria visita Berlin',words:['Daria','visita','Berlin'],truth:[0,0,1],hmm:[0,0,1]},{label:'Pablo llama a Lucia',words:['Pablo','llama','a','Lucia'],truth:[0,0,0,0],hmm:[0,0,0,1]}];
export function decode(theta:number[],words:string[],mask:boolean[]){
 const X=words.map((w,i)=>[1,Number(mask[0]&&/^[A-Z]/.test(w)),Number(mask[1]&&w.toLowerCase().endsWith('ia')),Number(mask[2]&&i>0&&words[i-1].toLowerCase()==='en')]);
 const em=X.map(row=>[0,1].map(k=>row.reduce((s,v,j)=>s+v*theta[k*4+j],0))),C=[[theta[8],theta[9]],[theta[10],theta[11]]],back:number[][]=[[0,0]];let d=em[0];
 for(let t=1;t<words.length;t++){const next:number[]=[],p:number[]=[];for(let j=0;j<2;j++){const vals=d.map((v,i)=>v+C[i][j]),i=vals[1]>vals[0]?1:0;p.push(i);next.push(vals[i]+em[t][j]);}d=next;back.push(p);}
 const z=Array(words.length).fill(0);z[z.length-1]=d[1]>d[0]?1:0;for(let t=z.length-2;t>=0;t--)z[t]=back[t+1][z[t+1]];return z;
}
export default function CRFFeatures(){
 const [cap,setCap]=useState(true),[suffix,setSuffix]=useState(true),[prev,setPrev]=useState(true),[idx,setIdx]=useState('0'),mask=[cap,suffix,prev],key=mask.map(Number).join(''),model=fitted[key],sample=samples[Number(idx)],pred=decode(model.theta,sample.words,mask);
 return <Widget layout="bottom" hint="Activa características y compara los modelos entrenados de antemano en el corpus sintético; los pesos y la evaluación proceden del laboratorio." onReset={()=>{setCap(true);setSuffix(true);setPrev(true);setIdx('0');}} controls={<><Toggle label="Mayúscula inicial" checked={cap} onChange={setCap}/><Toggle label="Sufijo ia" checked={suffix} onChange={setSuffix}/><Toggle label="Palabra anterior en" checked={prev} onChange={setPrev}/><Select label="Frase de prueba" value={idx} onChange={setIdx} options={samples.map((s,i)=>({value:String(i),label:s.label}))}/></>} readouts={<><Readout label="Exactitud CRF en 40 frases de prueba" value={`${(100*model.accuracy).toFixed(1)} %`}/><Readout label="Exactitud HMM en las mismas frases" value={`${(100*baselineAccuracy).toFixed(1)} %`}/><Readout label="Peso para ubicación: mayúscula / sufijo / anterior" value={model.theta.slice(5,8).map(x=>x.toFixed(2)).join(' · ')}/></>}>
 <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',textAlign:'center'}}><thead><tr><th>Palabra</th>{sample.words.map((w,i)=><th key={i}>{w}</th>)}</tr></thead><tbody>{[['Verdad',sample.truth],['CRF',pred],['HMM',sample.hmm]].map(([label,values])=><tr key={String(label)}><th>{label as string}</th>{(values as number[]).map((v,i)=><td key={i} style={{padding:'.4rem',color:v?'var(--viz-1)':'var(--ink-2)'}}>{v?'Lugar':'Otro'}</td>)}</tr>)}</tbody></table></div>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Etiquetas binarias, 80 frases de entrenamiento y 40 de prueba sintéticas con vocabulario de nombres y lugares separado. Los ocho CRF se entrenaron con L-BFGS y regularización 0.2; el HMM supervisado usa palabras y una categoría desconocida. Exactitud por token para esta muestra, no una clasificación universal.</p>
 </Widget>;
}
