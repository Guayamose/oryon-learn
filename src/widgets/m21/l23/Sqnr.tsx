import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useMemo, useState } from 'react';
import { Widget, LineChart, Segmented, Readout, rng, num } from '@/widgets/kit';
import weights from './weights.json';

const random=rng(31);
const normal=Array.from({length:512},()=>random.normal());
const laplace=Array.from({length:512},()=>{const u=random.uniform()-0.5;return -Math.sign(u)*Math.log(1-2*Math.abs(u))/Math.sqrt(2);});
const cases=[{name:'Normal simulada',data:normal,color:'var(--viz-1)'},{name:'Laplaciana simulada',data:laplace,color:'var(--viz-2)'},{name:'Pesos reales',data:weights.flat(),color:'var(--viz-3)'}];
/** Calcula SQNR para distribuciones simuladas y una muestra real bajo dos calibraciones. */
export default function Sqnr({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [calibration,setCalibration]=useState<'max'|'mse'>('max');
  const series=useMemo(()=>cases.map(item=>{const power=item.data.reduce((s,x)=>s+x*x,0)/item.data.length,max=Math.max(...item.data.map(Math.abs));
    const points:[number,number][]=Array.from({length:7},(_,i)=>{const bits=i+2,q=2**(bits-1)-1;
      const mse=(bound:number)=>{const scale=bound/q;return item.data.reduce((s,x)=>s+(x-Math.max(-q,Math.min(q,Math.round(x/scale)))*scale)**2,0)/item.data.length;};
      const error=calibration==='max'?mse(max):Math.min(...Array.from({length:40},(_,k)=>mse(max*(0.1+0.9*k/39))));
      return [bits,10*Math.log10(power/error)];});return {name:tr(item.name),color:item.color,points};}),[calibration,en]);
  const ys=series.flatMap(s=>s.points.map(p=>p[1]));
  return <Widget locale={locale} hint={tr("Compara máximo y búsqueda de MSE. Los dos conjuntos simulados usan una semilla fija; los pesos son la muestra documentada.")} onReset={()=>setCalibration('max')} controls={<Segmented label={tr("Calibración")} value={calibration} onChange={setCalibration} options={[{value:'max',label:tr("Máximo")},{value:'mse',label:'MSE'}]}/>}
    readouts={<Readout label={tr("Pesos: ganancia de 7 a 8 bits")} value={`${num(series[2].points[6][1]-series[2].points[5][1],2)} dB`}/>}>
    <LineChart series={series} x={{label:'Bits',domain:[2,8]}} y={{label:'SQNR (dB)',domain:[Math.floor(Math.min(...ys)/5)*5,Math.ceil(Math.max(...ys)/5)*5]}} height={260}/>
  </Widget>;
}
