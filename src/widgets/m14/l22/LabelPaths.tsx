import { useState } from 'react';
import { Widget,LineChart,Segmented,Readout } from '@/widgets/kit';
import paths from './label_paths.json';
export default function LabelPaths(){
 const [chain,setChain]=useState<'0'|'1'>('0'),[alignment,setAlignment]=useState<'raw'|'ordered'>('raw');
 const samples=paths[Number(chain)].map(v=>alignment==='raw'?v:[...v].sort((a,b)=>a-b));
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-5)'];
 return <Widget layout="bottom" hint="Son dos cadenas reales del Gibbs simple de esta lección con semillas 1 y 2. En estas ejecuciones cada cadena mantiene su orden de etiquetas; al comparar entre ellas el orden cambia." onReset={()=>{setChain('0');setAlignment('raw');}}
 controls={<><Segmented label="Cadena" value={chain} onChange={setChain} options={[{value:'0',label:'Semilla 1'},{value:'1',label:'Semilla 2'}]}/><Segmented label="Representación" value={alignment} onChange={setAlignment} options={[{value:'raw',label:'Etiquetas originales'},{value:'ordered',label:'Medias ordenadas'}]}/></>} readouts={<Readout label="Barridos por cadena" value="250"/>}>
 <LineChart series={colors.map((color,k)=>({name:`Componente ${k+1}`,color,points:samples.map((v,t)=>[t,v[k]] as [number,number])}))} x={{label:'Barrido'}} y={{label:'Media del componente'}} height={260}/>
 </Widget>;
}
