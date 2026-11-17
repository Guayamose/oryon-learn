import {useState} from 'react';
import {Widget,LineChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './coverage.json';
type Scale='0.5'|'0.75'|'1.0'|'1.25'|'1.5'|'2.0';
export default function Coverage(){
 const [scale,setScale]=useState<Scale>('1.0');const row=data.rows[scale];
 const series=[{name:'Ideal',color:'var(--ink-2)',points:data.levels.map(x=>[x,x] as [number,number])},{name:'Cobertura empírica',color:'var(--viz-1)',points:data.levels.map((x,i)=>[x,row[i]] as [number,number])}];
 return <Widget layout="bottom" hint="5000 pares generados por un modelo normal conjugado. Se multiplica la desviación posterior exacta por la escala elegida. La cobertura es marginal sobre el prior y solo evalúa intervalos centrales de este modelo." onReset={()=>setScale('1.0')} controls={<Segmented label="Escala posterior" value={scale} onChange={setScale} options={['0.5','0.75','1.0','1.25','1.5','2.0'].map(v=>({value:v as Scale,label:v}))}/>} readouts={<><Readout label="Cobertura nominal 90 %" value={`${num(100*row[8],1)} %`}/><Readout label="Simulaciones" value={String(data.n)}/></>}><LineChart series={series} x={{label:'Cobertura nominal'}} y={{label:'Cobertura observada'}} height={260}/></Widget>
}
