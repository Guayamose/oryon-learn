import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, rng, num } from '@/widgets/kit';

type Cartera={w:number[];media:number;sd:number;es:number};

/** Compara ambas fronteras sobre la misma muestra sintética y una malla de pesos. */
export default function Frontera() {
  const [objetivo,setObjetivo]=useState(.001);
  const carteras=useMemo(()=>{
    const random=rng(281810);
    const rows=Array.from({length:500},()=>[.0002,.0015+.012*random.normal(),.003-(random.uniform()<.01?.16:0)]);
    const result:Cartera[]=[];
    for(let i=0;i<=20;i++) for(let j=0;j<=20-i;j++) {
      const w=[i/20,j/20,(20-i-j)/20];
      const r=rows.map(row=>row[0]*w[0]+row[1]*w[1]+row[2]*w[2]);
      const media=r.reduce((a,b)=>a+b,0)/r.length;
      const sd=Math.sqrt(r.reduce((a,b)=>a+(b-media)**2,0)/r.length);
      const losses=r.map(x=>-x).sort((a,b)=>b-a);
      const es=losses.slice(0,25).reduce((a,b)=>a+b,0)/25;
      result.push({w,media,sd,es});
    }
    return result;
  },[]);
  const elegir=(target:number,key:'sd'|'es')=>carteras.filter(c=>c.media>=target).reduce<Cartera|null>((best,c)=>!best||c[key]<best[key]?c:best,null);
  const targets=Array.from({length:20},(_,i)=>.0002+i*.0001);
  const series=(key:'sd'|'es')=>targets.map(t=>elegir(t,key)).filter((c):c is Cartera=>c!==null).map(c=>[c.es*100,c.media*100] as [number,number]);
  const a=elegir(objetivo,'sd'), b=elegir(objetivo,'es');
  const pesos=(c:Cartera|null)=>c?c.w.map(x=>num(100*x,0)).join(' / '):'Sin cartera factible';
  return <Widget layout="bottom" hint="Mueve el rendimiento mínimo y compara los pesos y el ES de las dos carteras elegidas." onReset={()=>setObjetivo(.001)}
    controls={<Slider label="Rendimiento mínimo por periodo" value={objetivo} min={.0002} max={.0021} step={.0001} onChange={setObjetivo} format={v=>`${num(v*100,2)} %`} />}
    readouts={<><Readout label="Pesos mínima varianza: seguro / mercado / venta" value={pesos(a)} /><Readout label="Pesos mínimo ES: seguro / mercado / venta" value={pesos(b)} /><Readout label="ES mínima varianza (%)" value={a?num(a.es*100,3):'N/D'} /><Readout label="ES mínimo (%)" value={b?num(b.es*100,3):'N/D'} /></>}>
    <p>Malla larga sin apalancamiento en pasos del 5 %, 500 escenarios equiprobables. La semilla 281810 se eligió para ilustrar una diferencia entre criterios; otras muestras pueden dar otra respuesta. Rendimientos: seguro 0.02 %, mercado normal con media 0.15 % y desviación 1.2 %, venta hipotética de opción 0.3 % menos 16 % en un evento Bernoulli independiente de probabilidad 1 %. Son supuestos para el experimento, no datos reales. El ES es al 95 %.</p>
    <LineChart series={[{name:'Minimizar desviación',points:series('sd')},{name:'Minimizar ES',points:series('es')}]} x={{label:'ES de pérdida (%)'}} y={{label:'Rendimiento medio (%)'}} height={240} endDots={false} />
  </Widget>;
}
