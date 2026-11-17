import {useState} from 'react';
import {Widget,Plot,Curve,Slider,Segmented,Legend,Readout,num} from '@/widgets/kit';
import data from './data.json';
type Kind='exponencial'|'gaussiano';
type Key=keyof typeof data.kl;
export default function KLField(){
 const [kind,setKind]=useState<Kind>('exponencial'),[length,setLength]=useState('0.25'),[m,setM]=useState(4);
 const row=data.kl[(kind+'_'+length) as Key],v=row.values[m-1],points=v.map((y,i)=>[i/(v.length-1),y] as [number,number]);
 return <Widget layout="bottom" hint="Una realización fija de normales; modos y varianza de Nyström en 81 nodos ponderados." onReset={()=>{setKind('exponencial');setLength('0.25');setM(4)}} controls={<><Segmented label="Núcleo" value={kind} onChange={setKind} options={[{value:'exponencial',label:'Exponencial'},{value:'gaussiano',label:'Gaussiano'}]}/><Segmented label="Longitud" value={length} onChange={setLength} options={[{value:'0.1',label:'0,1'},{value:'0.25',label:'0,25'},{value:'0.5',label:'0,5'}]}/><Slider label="Número de modos" value={m} min={1} max={30} step={1} onChange={setM}/></>} readouts={<Readout label="Varianza integrada capturada" value={num(100*row.fraction[m-1],1)+' %'}/>}>
 <Legend items={[{label:'Campo gaussiano truncado',color:'var(--viz-1)',kind:'line'}]}/><Plot x={[0,1]} y={[-2,2]} height={250} equal={false} margin={{left:40,right:15,top:10,bottom:20}} xStep={.2} yStep={1} ariaLabel="Campo aleatorio truncado KL"><Curve points={points} color="var(--viz-1)"/></Plot>
 <p>La fracción es la suma de autovalores retenidos dividida por la traza integrada del núcleo, igual a uno. Cambiar la longitud también cambia los modos; las mismas normales fijan una realización reproducible.</p>
 </Widget>;
}
