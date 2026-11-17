import {useState} from 'react';
import {Widget,LineChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './calibration.json';
type Noise='0.0'|'0.25'|'0.5'|'1.0'|'2.0';type Temp='ajustada'|'sin ajustar';
export default function CalibrationShift(){
 const [noise,setNoise]=useState<Noise>('0.0'),[temp,setTemp]=useState<Temp>('ajustada'),r=data.cases[noise][temp];
 const series=[{name:'Ideal',color:'var(--ink-2)',points:[[.5,.5],[1,1]] as [number,number][]},{name:'Grupos observados',color:'var(--viz-1)',points:r.points.map(p=>[p[0],p[1]] as [number,number])}];
 return <Widget layout="bottom" hint="Gradient boosting sobre Wisconsin Breast Cancer; temperatura ajustada solo en validación limpia. Test fijo de 114 casos; una misma matriz de ruido gaussiano se escala en cada nivel. ECE depende de los bins y fluctúa." onReset={()=>{setNoise('0.0');setTemp('ajustada')}} controls={<><Segmented label="Corrupción" value={noise} onChange={setNoise} options={['0.0','0.25','0.5','1.0','2.0'].map(v=>({value:v as Noise,label:v}))}/><Segmented label="Temperatura" value={temp} onChange={setTemp} options={[{value:'ajustada',label:'Validación'},{value:'sin ajustar',label:'Sin ajustar'}]}/></>} readouts={<><Readout label="ECE" value={num(r.ece,3)}/><Readout label="Exactitud" value={num(r.accuracy,3)}/><Readout label="NLL" value={num(r.nll,3)}/></>}><LineChart series={series} x={{label:'Confianza media'}} y={{label:'Exactitud por grupo'}} height={260}/></Widget>
}
