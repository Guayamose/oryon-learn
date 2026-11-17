import {useState} from 'react';
import {Widget, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './mercer.json';
export default function MercerSpectrum(){const [ell,setEll]=useState('0.3'),r=data.find(v=>v.ell===Number(ell))!,series=r.eigenfunctions.map((f,i)=>({name:`autofunción ${i+1}`,color:`var(--viz-${i+1})`,points:r.x.map((x,j)=>[x,f[j]] as [number,number])})),spec=r.eigenvalues.map((v,i)=>[i+1,Math.log10(Math.max(v,1e-14))] as [number,number]);
 return <Widget onReset={()=>setEll('0.3')} hint="Nyström usa K/81 sobre 81 puntos equiespaciados de [−1,1]. Los signos de autovectores se fijan por convenio; autovalores por debajo de 10⁻¹⁴ se recortan para representar logaritmos."
 controls={<Segmented label="Ancho ℓ" value={ell} onChange={setEll} options={['0.15','0.3','0.6','1'].map(value=>({value,label:value}))}/>}
 readouts={<><Readout label="Primer autovalor" value={num(r.eigenvalues[0],4)} emphasis/><Readout label="Traza de K/81" value="1"/></>}>
 <LineChart height={220} series={series} x={{label:'x',domain:[-1,1]}} y={{label:'autofunciones discretas',domain:[-2.5,2.5]}}/><LineChart height={200} series={[{name:'espectro',color:'var(--viz-1)',points:spec}]} x={{label:'índice',domain:[1,20]}} y={{label:'log₁₀ autovalor',domain:[-14,0]}}/>
 </Widget>;
}
