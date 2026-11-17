import { useMemo, useState } from 'react';
import { Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';

type Kind='uniforme'|'absorbente'|'gaussiana';
const K=8, beta=.12, steps=20;

function transition(kind:Kind):number[][] {
  return Array.from({length:K},(_,i)=>{
    let base:number[];
    if(kind==='uniforme')base=Array(K).fill(1/K);
    else if(kind==='absorbente')base=Array.from({length:K},(_,j)=>j===7?1:0);
    else {
      const raw=Array.from({length:K},(_,j)=>Math.exp(-((i-j)**2)/(2*1.2**2)));
      const sum=raw.reduce((a,b)=>a+b,0);base=raw.map(v=>v/sum);
    }
    return base.map((p,j)=>(1-beta)*(i===j?1:0)+beta*p);
  });
}

function marginalRows(kind:Kind,initial:number){
  const Q=transition(kind);
  const rows:number[][]=[Array.from({length:K},(_,i)=>i===initial?1:0)];
  for(let t=1;t<=steps;t++)rows.push(Array.from({length:K},(_,j)=>rows[t-1].reduce((sum,p,i)=>sum+p*Q[i][j],0)));
  return rows;
}

export default function TransitionMatrixExplorer(){
  const [kind,setKind]=useState<Kind>('uniforme'),[initial,setInitial]=useState(2),[time,setTime]=useState(10);
  const rows=useMemo(()=>marginalRows(kind,initial),[kind,initial]);
  const p=rows[time],entropy=-p.reduce((sum,v)=>sum+(v>0?v*Math.log(v):0),0);
  return <Widget layout="bottom" hint="Elige corrupción, símbolo inicial y tiempo; compara la difusión de la probabilidad." onReset={()=>{setKind('uniforme');setInitial(2);setTime(10)}}
    controls={<><Segmented label="Transición" value={kind} onChange={setKind} options={[{value:'uniforme',label:'uniforme'},{value:'absorbente',label:'absorbente'},{value:'gaussiana',label:'gaussiana'}]}/>
      <Slider label="Símbolo inicial" value={initial} min={0} max={7} step={1} onChange={setInitial}/>
      <Slider label="Paso t" value={time} min={0} max={20} step={1} onChange={setTime}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Suma de probabilidades</span><br/><strong>{num(p.reduce((a,b)=>a+b,0),6)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>P(símbolo inicial)</span><br/><strong>{num(p[initial],4)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>P(símbolo 7)</span><br/><strong>{num(p[7],4)}</strong></div>
      <div><span style={{color:'var(--ink-2)'}}>Entropía, nats</span><br/><strong>{num(entropy,4)}</strong></div></>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .4rem'}}>Cada fila muestra q(xₜ | x₀); el marco indica el paso elegido. Un tono más intenso representa mayor probabilidad.</p>
    <div style={{maxWidth:360,margin:'0 auto'}}>
      <svg viewBox="0 0 360 500" role="img" aria-label="Mapa de probabilidad por paso y símbolo" style={{width:'100%',height:'auto',display:'block'}}>
        <text x="190" y="18" textAnchor="middle" fill="var(--ink-2)" fontSize="12">símbolo xₜ</text>
        {Array.from({length:K},(_,j)=><text key={`x${j}`} x={60+j*35+17.5} y="37" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{j}</text>)}
        {rows.map((row,t)=><g key={t}>
          {t%5===0&&<text x="52" y={52+t*20} textAnchor="end" fill="var(--ink-2)" fontSize="11">{t}</text>}
          {row.map((p,j)=><rect key={j} x={60+j*35} y={40+t*20} width="35" height="20" fill="var(--viz-1)" fillOpacity={r2(.08+.92*p)} stroke="var(--surface)" strokeWidth=".8"><title>{`t=${t}, símbolo ${j}: ${num(p,5)}`}</title></rect>)}
          {t===time&&<rect x="59" y={39+t*20} width="282" height="22" fill="none" stroke="var(--ink)" strokeWidth="2"/>}
        </g>)}
        <text x="13" y="250" textAnchor="middle" fill="var(--ink-2)" fontSize="12" transform="rotate(-90 13 250)">paso t</text>
      </svg>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Fila seleccionada, símbolos 0 a 7: {p.map(v=>num(v,3)).join(' · ')}.</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Se aplica la misma matriz durante 20 pasos, Q=(1−0,12)I+0,12B, con filas para el estado anterior. B es uniforme, lleva todo al estado 7 absorbente, o normaliza por filas exp(−(i−j)²/(2·1,2²)) sin envolver los extremos. En el caso absorbente el símbolo 7 representa [MASK]; en los demás es un símbolo ordinario. Los valores se obtienen multiplicando la distribución por Q en cada paso.</p>
  </Widget>;
}
