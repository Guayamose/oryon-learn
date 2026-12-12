import { useEffect, useMemo, useState } from 'react';
import { LineChart, Readout, Select, Widget, num, rng, type Series } from '@/widgets/kit';

type Layer={w:number[][];b:number[]};
type Snapshot={step:number;loss:number;ratios:(number|null)[]};
const dims=[2,8,8,1];
const steps=100;

/** Entrena un MLP pequeño con SGD real, desde la misma semilla para cada tasa. */
function simulate(rate:number) {
  const random=rng(1919);
  const examples=Array.from({length:24},()=>{
    const x=[2*random.uniform()-1,2*random.uniform()-1];
    return {x,y:(x[0]+0.5*x[1]*x[1])/2};
  });
  const layers:Layer[]=dims.slice(0,-1).map((size,l)=>({
    w:Array.from({length:dims[l+1]},()=>Array.from({length:size},()=>(2*random.uniform()-1)*Math.sqrt(6/size))),
    b:Array(dims[l+1]).fill(0),
  }));
  const history:Snapshot[]=[];
  let status='completo';
  for(let step=0;step<steps;step++) {
    const gw=layers.map(layer=>layer.w.map(row=>row.map(()=>0)));
    const gb=layers.map(layer=>layer.b.map(()=>0));
    let loss=0;
    for(const example of examples) {
      const activations=[example.x], pre:number[][]=[];
      for(let l=0;l<layers.length;l++) {
        const z=layers[l].w.map((row,j)=>row.reduce((s,w,i)=>s+w*activations[l][i],layers[l].b[j]));
        pre.push(z);
        activations.push(l===layers.length-1?z:z.map(v=>Math.max(0,v)));
      }
      const error=activations.at(-1)![0]-example.y;
      loss+=error*error/examples.length;
      let delta=[2*error/examples.length];
      for(let l=layers.length-1;l>=0;l--) {
        for(let j=0;j<layers[l].w.length;j++) {
          gb[l][j]+=delta[j];
          for(let i=0;i<layers[l].w[j].length;i++) gw[l][j][i]+=delta[j]*activations[l][i];
        }
        if(l>0) delta=layers[l-1].b.map((_,i)=>layers[l].w.reduce((s,row,j)=>s+row[i]*delta[j],0)*(pre[l-1][i]>0?1:0));
      }
    }
    const ratios=layers.map((layer,l)=>{
      let norm=0,change=0;
      layer.w.forEach((row,j)=>row.forEach((w,i)=>{
        const next=w-rate*gw[l][j][i];
        norm+=w*w; change+=(next-w)**2;
      }));
      return norm>0?Math.sqrt(change/norm):null;
    });
    if(!Number.isFinite(loss)||ratios.some(r=>r!==null&&!Number.isFinite(r))) {status='no finito';break;}
    history.push({step,loss,ratios});
    layers.forEach((layer,l)=>{
      layer.w.forEach((row,j)=>row.forEach((w,i)=>{row[i]=w-rate*gw[l][j][i];}));
      layer.b.forEach((b,j)=>{layer.b[j]=b-rate*gb[l][j];});
    });
  }
  return {history,status};
}

export default function UpdateRatioThermometer({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en = locale === 'en';
  const [rate,setRate]=useState('0.03');
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const result=useMemo(()=>simulate(Number(rate)),[rate]);
  const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)'];
  const ratios:Series[]=colors.map((color,i)=>({name:`${en ? 'Matrix' : 'Matriz'} ${i+1}`,color,dashed:i===1,points:result.history.filter(r=>(r.ratios[i]??0)>0).map(r=>[r.step,r.ratios[i]!] )}));
  const positives=ratios.flatMap(series=>series.points.map(point=>point[1]));
  const lower=Math.min(1e-4,...positives)*0.7, upper=Math.max(1e-2,...positives)*1.4;
  const last=result.history.at(-1);
  const loss:Series[]=[{name:'MSE',color:'var(--viz-1)',points:result.history.map(r=>[r.step,r.loss])}];
  return <Widget layout="bottom" hint={en ? 'Change η and compare loss and relative matrix changes. Each trajectory restarts from the same data and weights.' : 'Cambia η y compara pérdida y cambios relativos de las matrices. Cada trayectoria vuelve a empezar con los mismos datos y pesos.'} onReset={()=>setRate('0.03')}
    controls={<Select label={en ? 'Learning rate η' : 'Tasa de aprendizaje η'} value={rate} onChange={setRate} options={['0.001','0.01','0.03','0.1','0.3','1'].map(v=>({value:v,label:v}))}/>}
    readouts={<><Readout label={en ? 'Finite steps' : 'Pasos finitos'} value={String(result.history.length)} /><Readout label={en ? 'Status' : 'Estado'} value={en ? (result.status==='completo' ? 'complete' : 'non-finite') : result.status} /><Readout label={en ? 'Last observed loss' : 'Última pérdida observada'} value={last?num(last.loss,5):(en ? 'Unavailable' : 'No disponible')} emphasis />{last?.ratios.map((r,i)=><Readout key={i} label={`${en ? 'Last ratio matrix' : 'Última razón matriz'} ${i+1}`} value={r===null?(en ? 'Undefined' : 'No definida'):r===0?(en ? '0 (no change)' : '0 (sin cambio)'):r<1e-4?r.toExponential(2):num(r,6)} />)}</>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en ? 'This MLP trains when the control moves: 24 fixed synthetic pairs, 2→8→8→1 network with ReLU, MSE and full-batch SGD without momentum or decay. Each rate starts from the same seed and weights.' : 'Este MLP se entrena al mover el control: 24 pares sintéticos fijos, red 2→8→8→1 con ReLU, MSE y SGD de lote completo sin momento ni decay. Cada tasa parte de la misma semilla y pesos.'}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'Measured per-matrix ratio: ‖W after − W before‖/‖W before‖. Biases are excluded; if prior norm is zero the ratio is undefined. Exactly zero changes are omitted on log scale. Gray lines mark 3×10⁻⁴ and 3×10⁻³ to guide around 10⁻³, without guaranteeing good training.' : 'Razón medida por matriz: ‖W después − W antes‖/‖W antes‖. Se excluyen sesgos; si la norma anterior es cero, la razón no está definida. En escala log no se dibujan cambios exactamente cero. Las líneas grises delimitan 3×10⁻⁴ y 3×10⁻³ para orientar alrededor de 10⁻³, sin garantizar un buen entrenamiento.'}</p>
    {ready?<><LineChart series={[...ratios,{name:en ? 'Lower reference' : 'Referencia inferior',color:'var(--ink-3)',dashed:true,points:[[0,3e-4],[steps-1,3e-4]]},{name:en ? 'Upper reference' : 'Referencia superior',color:'var(--ink-3)',dashed:true,points:[[0,3e-3],[steps-1,3e-3]]}]} x={{label:en ? 'Update' : 'Actualización',domain:[0,steps-1]}} y={{label:'‖ΔW‖ / ‖W‖',domain:[lower,upper],log:true}} endDots={false} height={260}/><LineChart series={loss} x={{label:en ? 'Update' : 'Actualización',domain:[0,steps-1]}} y={{label:'MSE'}} endDots={false} height={220}/></>:<div role="status" style={{height:480}}>{en ? 'Preparing charts…' : 'Preparando las gráficas…'}</div>}
    <details><summary>{en ? 'Update ratios by step and matrix' : 'Razones de actualización por paso y matriz'}</summary><div role="region" tabIndex={0} aria-label={en ? 'Update ratios by step and matrix' : 'Razones de actualización por paso y matriz'} style={{overflowX:'auto',maxHeight:280,overflowY:'auto'}}><table style={{display:'table',overflow:'visible',margin:0}}><thead><tr><th scope="col" style={{position:'sticky',top:0,background:'var(--surface)',zIndex:1}}>{en ? 'Step' : 'Paso'}</th>{colors.map((_,i)=><th key={i} scope="col" style={{position:'sticky',top:0,background:'var(--surface)',zIndex:1}}>{en ? 'Matrix' : 'Matriz'} {i+1}</th>)}</tr></thead><tbody>{result.history.map(row=><tr key={row.step}><th scope="row">{row.step}</th>{row.ratios.map((ratio,i)=><td key={i}>{ratio===null?(en ? 'Undefined' : 'No definida'):ratio===0?'0':ratio.toExponential(3)}</td>)}</tr>)}</tbody></table></div></details>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? 'x₁,x₂ uniform on [−1,1]; y=(x₁+0.5x₂²)/2. Weights initialize uniformly on [−√(6/fan-in), √(6/fan-in)] and biases at zero. Curves omit the first non-finite step if it occurs; they do not extrapolate to Adam or other architectures.' : 'x₁,x₂ uniformes en [−1,1]; y=(x₁+0,5x₂²)/2. Los pesos se inicializan uniformes en [−√(6/fan-in), √(6/fan-in)] y los sesgos en cero. Las curvas omiten el primer paso no finito si aparece; no extrapolan a Adam ni a otras arquitecturas.'}</p>
  </Widget>;
}
