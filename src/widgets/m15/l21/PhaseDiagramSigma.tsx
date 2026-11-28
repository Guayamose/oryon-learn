import { useEffect, useMemo, useState } from 'react';
import { Legend, LineChart, Readout, Slider, Widget, num, type Series } from '@/widgets/kit';
import data from './phase-map.json';
import { correlation, orbit } from './field';
import { finiteGradient } from './finiteSignal';

/** Plano discreto de tanh, calculado por Gauss-Hermite de orden 64. */
export default function PhaseDiagramSigma({ locale = 'es' }: { locale?: 'es' | 'en' }){
  const en=locale==='en';
  const [wi,setWi]=useState(13);
  const [bi,setBi]=useState(2);
  const [ready,setReady]=useState(false);
  useEffect(()=>setReady(true),[]);
  const sw=data.sw2[wi],sb=data.sb2[bi],cell=data.rows[bi][wi];
  const predictions=useMemo(()=>{
    if(cell.q===0)return null;
    const values=orbit(cell.q,sw,sb,.5,100);
    let c=values.at(-1)!,converged=false;
    for(let i=0;i<900;i++){const next=correlation(c,cell.q,sw,sb).value;if(Math.abs(next-c)<1e-8){c=next;converged=true;break;}c=next;}
    const derivative=correlation(c,cell.q,sw,sb).derivative;
    const xi=converged&&derivative>0&&derivative<1?-1/Math.log(derivative):null;
    return {values,c,xi,converged};
  },[wi,bi]);
  const measured=useMemo(()=>finiteGradient(sw,sb,cell.q),[wi,bi]);
  const cor:Series[]=[{name:en?'Theoretical correlation':'Correlación teórica',color:'var(--viz-1)',points:(predictions?.values??[]).map((v,i)=>[i,v])}];
  const grad:Series[]=[{name:en?'Root expected squared norm':'Raíz de norma cuadrática esperada',color:'var(--viz-2)',points:Array.from({length:101},(_,i)=>[i,Math.sqrt(cell.chi**i)])},
    {name:en?'Finite network: measured gradient':'Red finita: gradiente medido',color:'var(--viz-1)',points:measured.points.map(([x,y])=>[x,y>0?y:NaN])}];
  const gradientValues=grad.flatMap(s=>s.points.map(p=>p[1])).filter(v=>v>0&&Number.isFinite(v));
  const gradientDomain:[number,number]=[Math.min(...gradientValues)/1.2,Math.max(...gradientValues)*1.2];
  const measuredInput=measured.points.at(-1)![1];
  return <Widget layout="bottom" hint={en?'Move the two variances or tap the map; compare correlation and expected gradient propagation.':'Mueve las dos varianzas o toca el mapa; compara correlación y propagación esperada del gradiente.'} onReset={()=>{setWi(13);setBi(2);}}
    controls={<><Slider label={en?'Weight variance σw²':'Varianza de pesos σw²'} min={0} max={data.sw2.length-1} step={1} value={wi} onChange={setWi} format={v=>num(data.sw2[v],2)}/><Slider label={en?'Bias variance σb²':'Varianza de sesgos σb²'} min={0} max={data.sb2.length-1} step={1} value={bi} onChange={setBi} format={v=>num(data.sb2[v],3)}/></>}
    readouts={<><Readout label="q*" value={num(cell.q,4)}/><Readout label="χ₁" value={num(cell.chi,4)} emphasis/><Readout label={en?'Scale ξc':'Escala ξc'} value={cell.q===0?(en?'Undefined: q*=0':'Indefinida: q*=0'):predictions?.xi===null?(en?'Unresolved':'No resuelta'):num(predictions?.xi??0,2)}/><Readout label={en?'Measured input norm':'Norma medida en entrada'} value={!Number.isFinite(measuredInput)?(en?'Non-finite':'No finita'):measuredInput!==0&&(measuredInput<1e-4||measuredInput>=1e5)?measuredInput.toExponential(2):num(measuredInput,6)}/></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'Discrete map calculated for tanh and independent Gaussian weights: each cell uses the variance fixed point and 64-node Gauss-Hermite quadrature. The selected cell has a border; sliders can select it too.':'Mapa discreto calculado para tanh y pesos gaussianos independientes: cada celda usa el punto fijo de varianza y cuadratura Gauss-Hermite de 64 nodos. La celda seleccionada tiene borde; los deslizadores también permiten elegirla.'}</p>
    <Legend items={[{label:en?'χ₁ < 1: locally attractive coincidence':'χ₁ < 1: coincidencia localmente atractiva',color:'var(--viz-1)',kind:'dot'},{label:en?'χ₁ ≥ 1: edge or unstable coincidence':'χ₁ ≥ 1: borde o coincidencia inestable',color:'var(--viz-2)',kind:'dot'},{label:en?'q*=0: degenerate correlation':'q*=0: correlación degenerada',color:'var(--ink-3)',kind:'dot'}]}/>
    <svg viewBox="0 0 520 220" role="img" aria-label={en?'Phase map with 26 weight variance values and 11 bias variance values':'Mapa de fases con 26 valores de varianza de pesos y 11 valores de varianza de sesgos'} style={{width:'100%',height:'auto',maxHeight:260,marginTop:8}}>
      {data.rows.flatMap((row,j)=>row.map((v,i)=><rect key={`${i}-${j}`} x={i*20} y={(10-j)*20} width="19" height="19" fill={v.status==='degenerate'?'var(--ink-3)':v.chi<1?'var(--viz-1)':'var(--viz-2)'} opacity={i===wi&&j===bi?1:.65} onClick={()=>{setWi(i);setBi(j);}}/>))}
      <rect x={wi*20+1} y={(10-bi)*20+1} width="17" height="17" fill="none" stroke="var(--ink)" strokeWidth="3"/>
    </svg>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'Horizontal axis σw²: 0.5 to 3; vertical axis σb²: 0 to 0.25. Classification is local at c=1, not a training guarantee.':'Eje horizontal σw²: 0,5 a 3; eje vertical σb²: 0 a 0,25. La clasificación es local en c=1, no una garantía de entrenamiento.'}</p>
    {ready&&predictions?<LineChart series={cor} x={{label:en?'Layer':'Capa',domain:[0,100]}} y={{label:en?'Correlation':'Correlación',domain:[0,1]}} height={220} endDots={false}/>:cell.q===0?<p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?'This normalized correlation is undefined for q*=0.':'Con q*=0 no se define esta correlación normalizada.'}</p>:<div role="status" style={{height:220}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    {ready?<LineChart series={grad} x={{label:en?'Layer':'Capa',domain:[0,100]}} y={{label:en?'Gradient scale':'Escala de gradiente',domain:gradientDomain,log:true}} height={220} endDots={false}/>:<div role="status" style={{height:220}}>{en?'Preparing chart…':'Preparando la gráfica…'}</div>}
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en?'The correlation curve starts at c=0.5 with q=q*. The theoretical gradient is √(χ₁ˡ), under the backward-independence approximation. The other curve measures the transposed Jacobian product in a 100-layer, width-64 tanh network generated with seed 21211, weights N(0,σw²/64) and bias N(0,σb²). The output vector has norm 1; the input is normalized to q*=':'La curva de correlación parte de c=0,5 con q=q*. El gradiente teórico es √(χ₁ˡ), bajo la aproximación de independencia hacia atrás. La otra curva mide el producto jacobiano transpuesto en una red tanh de 100 capas y anchura 64, generada con semilla 21211, pesos N(0,σw²/64) y bias N(0,σb²). El vector de salida tiene norma 1; la entrada se normaliza a q*='}{num(measured.q0,3)}{cell.q===0?(en?' because q*=0 supplies no initial signal':' porque q*=0 no aporta una señal inicial'):''}. {en?'Zero or non-finite norms are omitted from the logarithmic axis. ξc is calculated at the iteration attractor, not at c=1 when unstable; near the edge it may not converge in 1000 steps.':'Se omiten normas cero o no finitas del eje logarítmico. ξc se calcula en el atractor de la iteración, no en c=1 cuando es inestable; cerca del borde puede no converger en 1000 pasos.'}</p>
  </Widget>;
}
