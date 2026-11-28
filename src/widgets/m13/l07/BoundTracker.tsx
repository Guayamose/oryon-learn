import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './tracker.json';
export default function BoundTracker({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
 const [d,setD]=useState('2'),[B,setB]=useState('1');const rows=data.filter(r=>r.d===Number(d)&&r.B===Number(B));
 const series=[{name:tr("cota rampa", "ramp bound"),points:rows.map(r=>[r.n,r.bound] as [number,number]),color:'var(--viz-1)'},{name:tr("error de test", "test error"),points:rows.map(r=>[r.n,r.test] as [number,number]),color:'var(--viz-2)'},{name:tr("cota trivial", "trivial bound"),points:rows.map(r=>[r.n,1] as [number,number]),color:'var(--viz-3)',dashed:true}];
 const first=rows.find(r=>r.bound<1);
 return <Widget locale={locale} onReset={()=>{setD('2');setB('1');}} hint={tr("Datos sintéticos de generate_tracker.py: una muestra fija, clasificador de dirección media, test independiente de 2000 puntos. La cota usa una cota empírica de la complejidad lineal y pérdida rampa.", "Synthetic data from generate_tracker.py: a fixed sample, mean-direction classifier and independent 2000-point test set. The bound uses an empirical linear complexity bound and ramp loss.")}
 controls={<><Segmented label={tr("Dimensión", "Dimension")} value={d} onChange={setD} options={['2','10','50'].map(value=>({value,label:value}))}/><Segmented label={tr("Norma máxima B", "Maximum norm B")} value={B} onChange={setB} options={['0.25','1','4'].map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label={tr("Primer n con cota < 1", "First n with bound < 1")} value={first?String(first.n):tr("ninguno en la rejilla", "none on the grid")} emphasis/><Readout label={tr("Error de test en n=3000", "Test error at n=3000")} value={num(rows.at(-1)!.test,3)}/><Readout label={tr("Cota en n=3000", "Bound at n=3000")} value={num(rows.at(-1)!.bound,3)}/></>}>
 <LineChart height={260} series={series} x={{label:tr("n de entrenamiento", "training n"),domain:[50,3000]}} y={{label:tr("cota y error", "bound and error"),domain:[0,Math.max(1.1,...rows.map(r=>r.bound))*1.05]}}/>
 </Widget>;
}
