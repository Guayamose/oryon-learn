import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useState} from 'react';
import {Widget,Slider,Readout,LineChart,num} from '@/widgets/kit';
import d from './spectral.json';
export default function SpectralFilter({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [logLambda,setLogLambda]=useState(-2),lambda=10**logLambda,n=d.x.length,filters=d.eig.map(v=>Math.max(v,0)/(Math.max(v,0)+n*lambda)),degrees=filters.reduce((a,b)=>a+b,0),c=d.eig.map((_,j)=>d.U.reduce((s,row,i)=>s+row[j]*d.y[i],0)),fit=d.x.map((x,i)=>[x,d.U[i].reduce((s,u,j)=>s+u*filters[j]*c[j],0)] as [number,number]);
return <Widget locale={locale} onReset={()=>setLogLambda(-2)} hint={tr("40 puntos fijos; λ multiplica la norma en el objetivo con pérdida media. Las curvas se calculan a partir de la matriz Gram, no de una ley inventada.", "40 fixed points; λ multiplies the norm in the objective with mean loss. Curves are computed from the Gram matrix, not from an invented law.")} controls={<Slider label="log₁₀ λ" min={-5} max={0} step={.1} value={logLambda} onChange={setLogLambda} format={v=>num(v,1)}/>} readouts={<><Readout label={tr("Dimensión efectiva", "Effective dimension")} value={num(degrees,2)} emphasis/><Readout label="λ" value={num(lambda,5)}/></>}>
<LineChart height={195} series={[{name:'log₁₀(μᵢ/n)',color:'var(--viz-1)',points:d.eig.map((v,i)=>[i+1,Math.log10(Math.max(v/n,1e-12))] as [number,number])},{name:'log₁₀ λ',color:'var(--viz-2)',dashed:true,points:[[1,logLambda],[n,logLambda]] as [number,number][]}]} x={{label:tr("índice", "index"),domain:[1,n]}} y={{label:tr("escala logarítmica", "logarithmic scale"),domain:[-12,0]}}/>
<LineChart height={150} series={[{name:tr("factor de filtro", "filter factor"),color:'var(--viz-3)',points:filters.map((v,i)=>[i+1,v] as [number,number])}]} x={{label:tr("índice", "index"),domain:[1,n]}} y={{label:'μᵢ/(μᵢ+nλ)',domain:[0,1]}}/>
<LineChart height={210} series={[{name:tr("ajuste KRR", "KRR fit"),color:'var(--viz-1)',points:fit},{name:tr("señal", "signal"),color:'var(--viz-2)',dashed:true,points:d.x.map((x,i)=>[x,d.f[i]] as [number,number])},{name:tr("datos", "data"),color:'var(--viz-3)',points:d.x.map((x,i)=>[x,d.y[i]] as [number,number])}]} x={{label:'x',domain:[-2,2]}} y={{label:tr("valor", "value"),domain:[-1.7,1.7]}}/>
</Widget>}
