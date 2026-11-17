import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import data from './data.json';

export default function EnsembleFits(){
  const [kind,setKind]=useState<'poly'|'knn'>('poly'), [choice,setChoice]=useState(1), [index,setIndex]=useState(50);
  const value=kind==='poly'?[1,3,5][choice]:[1,5,15][choice];
  const fits=data.fits[`${kind}${value}` as keyof typeof data.fits];
  const stats=useMemo(()=>data.grid.map((_,i)=>{const mean=fits.reduce((a,f)=>a+f[i],0)/fits.length;return {mean,sd:Math.sqrt(fits.reduce((a,f)=>a+(f[i]-mean)**2,0)/fits.length)};}),[fits]);
  const x=(i:number)=>40+5*i, y=(v:number)=>r2(200-v*45);
  const path=(v:number[])=>v.map((a,i)=>`${i?'L':'M'}${x(i)},${y(a)}`).join(' ');
  const upper=stats.map((s,i)=>`${x(i)},${y(s.mean+s.sd)}`).join(' '), lower=[...stats].reverse().map((s,j)=>`${x(100-j)},${y(s.mean-s.sd)}`).join(' ');
  const b=(stats[index].mean-data.truth[index])**2,v=stats[index].sd**2;
  const drag=(e:React.PointerEvent<SVGSVGElement>)=>{if(e.buttons){const r=e.currentTarget.getBoundingClientRect();setIndex(Math.max(0,Math.min(100,Math.round(((e.clientX-r.left)/r.width*580-40)/5))));}};
  return <Widget onReset={()=>{setKind('poly');setChoice(1);setIndex(50);}} hint="Arrastra la línea vertical o usa el deslizador. Las 50 muestras son independientes; la banda es media ± una desviación típica."
    controls={<><Segmented label="Método" value={kind} onChange={setKind} options={[{value:'poly',label:'Polinomio'},{value:'knn',label:'k-NN'}]}/><Slider label={kind==='poly'?'Grado':'Vecinos k'} min={0} max={2} step={1} value={choice} onChange={setChoice} format={i=>String(kind==='poly'?[1,3,5][i]:[1,5,15][i])}/><Slider label="Punto de test x₀" min={0} max={100} step={1} value={index} onChange={setIndex} format={i=>num(data.grid[i],2)}/></>}
    readouts={<><Readout label="Sesgo al cuadrado" value={num(b,4)}/><Readout label="Varianza de predicciones" value={num(v,4)}/><Readout label="Ruido de test" value="0.0900"/><Readout label="Suma estimada" value={num(b+v+.09,4)} emphasis/></>}>
    <svg viewBox="0 0 580 400" style={{width:'100%',touchAction:'none'}} role="img" aria-label="Cincuenta predicciones, su media, banda de desviación y función verdadera" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e);}} onPointerMove={drag}>
      <line x1="40" x2="540" y1="200" y2="200" stroke="var(--viz-axis)"/><line x1="40" x2="40" y1="25" y2="375" stroke="var(--viz-axis)"/>
      <polygon points={`${upper} ${lower}`} fill="var(--viz-1)" opacity="0.12"/>
      {fits.map((f,i)=><path key={i} d={path(f)} fill="none" stroke="var(--viz-1)" opacity="0.13" strokeWidth="1"/>)}
      <path d={path(stats.map(s=>s.mean))} fill="none" stroke="var(--viz-1)" strokeWidth="3"/><path d={path(data.truth)} fill="none" stroke="var(--viz-2)" strokeWidth="3" strokeDasharray="7 5"/>
      <line x1={x(index)} x2={x(index)} y1="25" y2="375" stroke="var(--ink-2)" strokeDasharray="4 3"/>
      <text x="40" y="395" fill="var(--ink-2)" fontSize="13">−1</text><text x="530" y="395" fill="var(--ink-2)" fontSize="13">1</text><text x="5" y="43" fill="var(--ink-2)" fontSize="13">3.5</text><text x="1" y="370" fill="var(--ink-2)" fontSize="13">−3.5</text>
    </svg><div style={{fontSize:12,color:'var(--ink-2)'}}>Eje x: −1 a 1; eje de predicción: −3.5 a 3.5</div><Legend items={[{label:'50 ajustes y media ± desviación',color:'var(--viz-1)',kind:'line'},{label:'señal verdadera',color:'var(--viz-2)',kind:'dash'}]}/>
    <div style={{marginTop:16,fontSize:13}}>Composición del error en x₀ (barra normalizada)</div><div role="img" aria-label="Proporciones de sesgo cuadrático, varianza y ruido" style={{display:'flex',height:18,marginTop:6}}>{[b,v,.09].map((z,i)=><div key={i} style={{width:`${100*z/(b+v+.09)}%`,background:`var(--viz-${i+1})`}}/>)}</div><Legend items={[{label:'sesgo²',color:'var(--viz-1)',kind:'area'},{label:'varianza',color:'var(--viz-2)',kind:'area'},{label:'ruido',color:'var(--viz-3)',kind:'area'}]}/>
  </Widget>;
}
