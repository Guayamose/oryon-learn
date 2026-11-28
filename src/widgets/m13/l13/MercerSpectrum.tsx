import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './mercer.json';
export default function MercerSpectrum({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [ell,setEll]=useState('0.3'),r=data.find(v=>v.ell===Number(ell))!,series=r.eigenfunctions.map((f,i)=>({name:`${tr("autofunción", "eigenfunction")} ${i+1}`,color:`var(--viz-${i+1})`,points:r.x.map((x,j)=>[x,f[j]] as [number,number])})),spec=r.eigenvalues.map((v,i)=>[i+1,Math.log10(Math.max(v,1e-14))] as [number,number]);
 return <Widget locale={locale} onReset={()=>setEll('0.3')} hint={tr("Nyström usa K/81 sobre 81 puntos equiespaciados de [−1,1]. Los signos de autovectores se fijan por convenio; autovalores por debajo de 10⁻¹⁴ se recortan para representar logaritmos.", "Nyström uses K/81 on 81 equally spaced points in [−1,1]. Eigenvector signs are fixed by convention; eigenvalues below 10⁻¹⁴ are clipped for logarithmic plotting.")}
 controls={<Segmented label={tr("Ancho ℓ", "Width ℓ")} value={ell} onChange={setEll} options={['0.15','0.3','0.6','1'].map(value=>({value,label:value}))}/>}
 readouts={<><Readout label={tr("Primer autovalor", "First eigenvalue")} value={num(r.eigenvalues[0],4)} emphasis/><Readout label={tr("Traza de K/81", "Trace of K/81")} value="1"/></>}>
 <LineChart height={220} series={series} x={{label:'x',domain:[-1,1]}} y={{label:tr("autofunciones discretas", "discrete eigenfunctions"),domain:[-2.5,2.5]}}/><LineChart height={200} series={[{name:tr("espectro", "spectrum"),color:'var(--viz-1)',points:spec}]} x={{label:tr("índice", "index"),domain:[1,20]}} y={{label:tr("log₁₀ autovalor", "log₁₀ eigenvalue"),domain:[-14,0]}}/>
 </Widget>;
}
