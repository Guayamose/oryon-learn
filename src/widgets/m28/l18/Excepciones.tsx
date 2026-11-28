import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

const phi=(x:number)=>Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
function cdf(x:number) {
  const a=Math.abs(x),t=1/(1+.2316419*a);
  const q=phi(a)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>=0?1-q:q;
}
function ll(success:number,total:number,p:number) {
  if(total===0) return 0;
  const f=total-success;
  return (success ? success*Math.log(p) : 0)+(f ? f*Math.log(1-p) : 0);
}
function tests(hit:number[]) {
  const n=hit.length,k=hit.reduce((a,b)=>a+b,0),ph=k/n;
  const uc=Math.max(0,2*(ll(k,n,ph)-ll(k,n,.05)));
  const c=[[0,0],[0,0]];
  for(let i=1;i<n;i++) c[hit[i-1]][hit[i]]++;
  const n0=c[0][0]+c[0][1],n1=c[1][0]+c[1][1];
  const p0=n0?c[0][1]/n0:0,p1=n1?c[1][1]/n1:0;
  const p=(c[0][1]+c[1][1])/(n-1);
  const ind=Math.max(0,2*(ll(c[0][1],n0,p0)+ll(c[1][1],n1,p1)-ll(c[0][1]+c[1][1],n-1,p)));
  const pvalor=(v:number)=>Math.min(1,Math.max(0,2*(1-cdf(Math.sqrt(v)))));
  return {k,uc,ind,puc:pvalor(uc),pind:pvalor(ind)};
}

/** Compara excepciones con probabilidad cambiante frente a una cobertura condicional constante. */
export default function Excepciones({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [ratio,setRatio]=useState(3);
  const result=useMemo(()=>{
    const random=rng(281806), z=Array.from({length:500},()=>random.normal());
    let lo=0,hi=20;
    for(let i=0;i<60;i++) {const mid=(lo+hi)/2; if(.5*cdf(mid)+.5*cdf(mid/ratio)<.95) lo=mid; else hi=mid;}
    const q=(lo+hi)/2;
    const fijo=z.map((v,i)=>v*(i<250?1:ratio)>q?1:0);
    const filtrado=z.map(v=>v>1.6448536269514722?1:0);
    return {fijo,filtrado,a:tests(fijo),b:tests(filtrado),q};
  },[ratio]);
  const series=(values:number[])=>[{name:(en ? "Exception" : "Excepción"),points:values.map((v,i)=>[i+1,v] as [number,number])}];
  return <Widget locale={locale} layout="bottom" hint={en ? "Increase the scale change and compare coverage with independence. A model can pass either test while still being misspecified." : "Aumenta el cambio de escala. Compara cobertura e independencia: pasar una prueba no demuestra que el modelo sea correcto."} onReset={()=>setRatio(3)}
    controls={<Slider label={en ? "Volatility of second regime / first regime" : "Volatilidad del segundo régimen / primero"} value={ratio} min={1} max={4} step={.25} onChange={setRatio} format={v=>num(v,2)} />}
    readouts={<><Readout label={en ? "Fixed: exceptions" : "Fijo: excepciones"} value={`${result.a.k} / 500`} /><Readout label={en ? "Fixed: coverage / independence p-values" : "Fijo: p cobertura / independencia"} value={`${num(result.a.puc,3)} / ${num(result.a.pind,3)}`} /><Readout label={en ? "Filtered: exceptions" : "Filtrado: excepciones"} value={`${result.b.k} / 500`} /><Readout label={en ? "Filtered: coverage / independence p-values" : "Filtrado: p cobertura / independencia"} value={`${num(result.b.puc,3)} / ${num(result.b.pind,3)}`} /></>}>
    <p>{en ? "The 500 normal innovations use seed 281806 to show how the tests can disagree. Other samples can differ. In the second half the control multiplies the standard deviation. Fixed VaR is the quantile of the equal-weight mixture, while filtered VaR knows each regime's scale. Fixed-VaR exceptions are independent and have different probabilities in the two halves. The test for stationary independence can reject them. Both tests are asymptotic, and the filter uses oracle information." : "500 innovaciones normales con semilla 281806, elegida para mostrar una posible discrepancia entre pruebas; otras muestras pueden diferir. En la segunda mitad su desviación se multiplica por el control. El VaR fijo es el cuantil de la mezcla a partes iguales, mientras el filtrado conoce la escala de cada régimen. Las excepciones del VaR fijo son independientes pero tienen probabilidades distintas entre mitades: el contraste de independencia estacionaria puede rechazarlas. Ambas pruebas son asintóticas; el filtro es un oráculo, no una estimación real."}</p>
    <p>{en ? "Fixed VaR" : "VaR fijo"}</p><LineChart series={series(result.fijo)} x={{label:(en ? "Period" : "Periodo")}} y={{label:(en ? "Exception" : "Excepción"),domain:[-.1,1.1]}} marker={250} height={160} endDots={false} />
    <p>{en ? "Filtered VaR" : "VaR filtrado"}</p><LineChart series={series(result.filtrado)} x={{label:(en ? "Period" : "Periodo")}} y={{label:(en ? "Exception" : "Excepción"),domain:[-.1,1.1]}} marker={250} height={160} endDots={false} />
  </Widget>;
}
