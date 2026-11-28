import { useState } from 'react';
import { Widget, Slider, BarChart, Readout, num } from '@/widgets/kit';

// Árbol completo: en el nivel j se consulta Xj; hojas enumeradas por bits x1,x2,x3.
const leaves=[-1,0,1,2,3,4,5,7], point=[1,0,1];
function branches(mask:number){return leaves.map((v,leaf)=>{
  let probability=1;
  for(let j=0;j<3;j++){
    const bit=(leaf>>j)&1;
    probability*=mask&(1<<j)?(bit===point[j]?1:0):.5;
  }
  return {probability,contribution:probability*v};
})}
const value=(mask:number)=>branches(mask).reduce((s,p)=>s+p.contribution,0);
const coalition=(feature:number,code:number)=>[0,1,2].filter(j=>j!==feature).reduce((mask,j,k)=>mask | ((code&(1<<k))?(1<<j):0),0);
function exact(feature:number){return [0,1,2,3].reduce((s,c)=>{const mask=coalition(feature,c), n=((c&1)?1:0)+((c&2)?1:0),w=n===1?1/6:1/3;return s+w*(value(mask|(1<<feature))-value(mask))},0)}
/** Muestra fracciones de cobertura y pesos Shapley exactos en un árbol conocido. */
export default function TreePaths({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [f,setF]=useState(0),[c,setC]=useState(0),[leaf,setLeaf]=useState(0);
  const mask=coalition(f,c), data=branches(mask), bits=[0,1,2].filter(j=>mask&(1<<j)).map(j=>`x${j+1}`).join(', ') || (en?'empty':'vacía');
  const weight=c===0||c===3?1/3:1/6;
  return <Widget layout="bottom" hint={en?"Choose the feature and preceding coalition. Leaves receive their compatible coverage fraction; then add the feature and calculate its contribution.":"Elige la variable y la coalición previa. Las hojas reciben la fracción de cobertura compatible; después añade la variable y calcula su contribución."}
    onReset={()=>{setF(0);setC(0);setLeaf(0)}} controls={<><Slider label={en?"Feature j":"Variable j"} value={f} min={0} max={2} step={1} onChange={setF} format={v=>`x${v+1}`}/><Slider label={en?"Preceding coalition":"Coalición previa"} value={c} min={0} max={3} step={1} onChange={setC}/><Slider label={en?"Selected leaf":"Hoja recorrida"} value={leaf} min={0} max={7} step={1} onChange={setLeaf}/></>}
    readouts={<><Readout label={en?"Coalition":"Coalición"} value={bits}/><Readout label={en?"Leaf fraction":"Fracción en hoja"} value={num(data[leaf].probability,3)}/><Readout label={en?"Coalition weight":"Peso de la coalición"} value={num(weight,3)}/><Readout label={en?"Marginal contribution":"Contribución marginal"} value={num(value(mask|(1<<f))-value(mask),3)}/><Readout label={en?"Exact Shapley":"Shapley exacto"} value={num(exact(f),3)}/></>}>
    <BarChart data={data.map((p,i)=>({label:String(i),value:p.probability}))} highlight={String(leaf)} format={x=>num(x,2)}/>
  </Widget>;
}
