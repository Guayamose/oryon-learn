import {useState} from 'react';
import {Widget,LineChart,Segmented,Readout,num} from '@/widgets/kit';
import data from './calibration.json';
type Noise='0.0'|'0.25'|'0.5'|'1.0'|'2.0';type Temp='ajustada'|'sin ajustar';
export default function CalibrationShift({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [noise,setNoise]=useState<Noise>('0.0'),[temp,setTemp]=useState<Temp>('ajustada'),r=data.cases[noise][temp];
 const series=[{name:'Ideal',color:'var(--ink-2)',points:[[.5,.5],[1,1]] as [number,number][]},{name:(en ? 'Observed groups' : 'Grupos observados'),color:'var(--viz-1)',points:r.points.map(p=>[p[0],p[1]] as [number,number])}];
 return <Widget locale={locale} layout="bottom" hint={en ? "Gradient boosting on Wisconsin Breast Cancer; temperature fitted only on clean validation. Fixed 114-case test; the same Gaussian noise matrix is scaled at each level. ECE depends on bins and fluctuates." : "Gradient boosting sobre Wisconsin Breast Cancer; temperatura ajustada solo en validación limpia. Test fijo de 114 casos; una misma matriz de ruido gaussiano se escala en cada nivel. ECE depende de los bins y fluctúa."} onReset={()=>{setNoise('0.0');setTemp('ajustada')}} controls={<><Segmented label={en ? "Corruption" : "Corrupción"} value={noise} onChange={setNoise} options={['0.0','0.25','0.5','1.0','2.0'].map(v=>({value:v as Noise,label:v}))}/><Segmented label={en ? "Temperature" : "Temperatura"} value={temp} onChange={setTemp} options={[{value:'ajustada',label:(en ? 'Validation' : 'Validación')},{value:'sin ajustar',label:(en ? 'Unadjusted' : 'Sin ajustar')}]}/></>} readouts={<><Readout label="ECE" value={num(r.ece,3)}/><Readout label={en ? "Accuracy" : "Exactitud"} value={num(r.accuracy,3)}/><Readout label="NLL" value={num(r.nll,3)}/></>}><LineChart series={series} x={{label:(en ? 'Mean confidence' : 'Confianza media')}} y={{label:(en ? 'Accuracy by group' : 'Exactitud por grupo')}} height={260}/></Widget>
}
