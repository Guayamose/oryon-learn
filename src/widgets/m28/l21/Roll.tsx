import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
import {random} from './random';
export default function Roll(){
 const [spread,setSpread]=useState(1),[sigma,setSigma]=useState(.5),[seed,setSeed]=useState(103);
 const base=useMemo(()=>{const r=random(282000+seed);return Array.from({length:160},()=>({z:r.normal(),sign:r.uniform()<.5?-1:1}))},[seed]);
 let efficient=100;const prices=base.map(({z,sign})=>{efficient+=sigma*z;return efficient+spread*sign/2});
 const delta=prices.slice(1).map((v,i)=>v-prices[i]),a=delta.slice(1),b=delta.slice(0,-1),ma=a.reduce((s,v)=>s+v,0)/a.length,mb=b.reduce((s,v)=>s+v,0)/b.length,cov=a.reduce((s,v,i)=>s+(v-ma)*(b[i]-mb),0)/a.length;
 const lo=Math.min(...prices),hi=Math.max(...prices),height=Math.max(hi-lo,.001);const x=(i:number)=>45+i*430/(prices.length-1),y=(p:number)=>180-145*(p-lo)/height;
 return <Widget layout="bottom" hint="Aumenta el spread o la volatilidad eficiente y cambia la semilla. Una sola muestra puede dar autocovarianza positiva." onReset={()=>{setSpread(1);setSigma(.5);setSeed(103)}} controls={<><Slider label="Spread verdadero" value={spread} min={.05} max={2} step={.05} onChange={setSpread} format={v=>num(v,2)}/><Slider label="Volatilidad por evento" value={sigma} min={0} max={3} step={.1} onChange={setSigma} format={v=>num(v,1)}/><Slider label="Semilla (282000 + valor)" value={seed} min={101} max={105} step={1} onChange={setSeed}/></>} readouts={<><Readout label="Autocovarianza muestral" value={num(cov,4)}/><Readout label="Spread Roll" value={cov<0?num(2*Math.sqrt(-cov),3):'No definido'}/><Readout label="Autocovarianza teórica" value={num(-(spread**2)/4,4)}/></>}>
 <p>160 transacciones sintéticas. La línea une precios de ejecución alrededor de un precio eficiente aleatorio; los signos son independientes, no necesariamente alternos. El cambio de semilla genera otra muestra.</p>
 <svg viewBox="0 0 500 220" style={{width:'100%',maxWidth:600}} role="img" aria-label="Serie sintética de precios de transacción"><line x1="45" x2="475" y1="180" y2="180" stroke="var(--line-strong)"/><line x1="45" x2="45" y1="35" y2="180" stroke="var(--line-strong)"/><polyline points={prices.map((p,i)=>`${x(i)},${y(p)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><text x="42" y="40" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(hi,1)}</text><text x="42" y="184" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(lo,1)}</text><text x="260" y="210" textAnchor="middle" fill="var(--ink-2)" fontSize="15">Transacciones 1 a 160</text></svg>
 <p>La fórmula requiere covarianza negativa. Una estimación positiva no demuestra que el spread verdadero sea cero; puede reflejar ruido o violaciones del modelo.</p>
 </Widget>;
}
