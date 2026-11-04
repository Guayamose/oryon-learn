import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { honestSimulation } from './HonestModel';

type Method='honesto'|'reutilizado';
const REPS=240,SEED=2727;

export default function HonestTree() {
  const [size,setSize]=useState('100'),[noise,setNoise]=useState('1'),[method,setMethod]=useState<Method>('honesto');
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const result=useMemo(()=>honestSimulation(SEED,Number(size),Number(noise),REPS),[size,noise]);
  const example=result.example,selected=example?.selected??0,intervals=example?(method==='honesto'?example.test:example.train):null;
  const low=intervals?Math.min(0,...intervals.map(v=>Math.min(v.low,v.truth)))-.15:0;
  const high=intervals?Math.max(1,...intervals.map(v=>Math.max(v.high,v.truth)))+.15:1;
  const x=(v:number)=>130+(v-low)/(high-low)*(width-145);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',lineHeight:1.5,margin:'.6rem 0'};
  const coverage=method==='honesto'?result.honestCoverage:result.reuseCoverage;
  const bias=method==='honesto'?result.honestBias:result.reuseBias;
  const error=method==='honesto'?result.honestMCSE:result.reuseMCSE;
  return <Widget layout="bottom" hint="Cambia el tamaño y el ruido; compara estimaciones de la hoja elegida." onReset={()=>{setSize('100');setNoise('1');setMethod('honesto');}}
    controls={<><Segmented label="Observaciones por mitad" value={size} onChange={setSize} options={['100','200'].map(value=>({value,label:value}))}/><Segmented label="Desviación típica del ruido" value={noise} onChange={setNoise} options={['0.5','1','2'].map(value=>({value,label:value}))}/><Segmented label="Intervalos del ejemplo" value={method} onChange={setMethod} options={[{value:'honesto' as const,label:'Honesto'},{value:'reutilizado' as const,label:'Reutilizado'}]}/></>}
    readouts={<><Readout label="Cobertura de la hoja elegida" value={result.valid?pct(coverage,1):'Sin réplicas válidas'} emphasis/><Readout label="Error Monte Carlo" value={result.valid?pct(error,1):'No disponible'}/><Readout label="Sesgo medio" value={result.valid?num(bias,3):'No disponible'}/><Readout label="Réplicas válidas / intentos" value={`${result.valid} / ${REPS}`}/></>}>
    <p style={paragraph}>Primero se elige el corte que separa más los efectos estimados de dos hojas. Después se compara estimar con observaciones independientes frente a reutilizar las que eligieron el corte.</p>
    {example&&intervals?<>
      <p style={paragraph}><strong>Primera réplica válida:</strong> corte X={num(example.cut,2)}; la hoja con mayor efecto estimado al dividir es {selected===0?'la izquierda':'la derecha'}. Las barras son intervalos normales aproximados al 95 %; los puntos muestran la verdad de cada hoja bajo el modelo.</p>
      <div ref={ref} style={{width:'100%',minWidth:0}}><svg width="100%" height="155" viewBox={`0 0 ${width} 155`} role="img" aria-label={`Intervalos ${method==='honesto'?'con muestra independiente':'con muestra reutilizada'} para las dos hojas del árbol`}>
        <line x1="130" x2={r2(width-15)} y1="118" y2="118" stroke="var(--ink-2)"/>
        {intervals.map((v,i)=>{const y=35+56*i;return <g key={i}>
          <text x="8" y={y+4} fill="var(--ink)" fontSize="11" fontWeight={i===selected?700:400}>{i===0?'Izquierda':'Derecha'}{i===selected?' *':''}</text>
          <line x1={r2(x(v.low))} x2={r2(x(v.high))} y1={y} y2={y} stroke="var(--viz-1)" strokeWidth="4"/>
          <line x1={r2(x(v.estimate))} x2={r2(x(v.estimate))} y1={y-8} y2={y+8} stroke="var(--viz-1)" strokeWidth="2"/>
          <circle cx={r2(x(v.truth))} cy={y} r="5" fill="var(--viz-2)" stroke="var(--surface)" strokeWidth="1"/>
        </g>;})}
        <text x="130" y="138" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(low,1)}</text><text x={r2(width-15)} y="138" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(high,1)}</text>
      </svg></div>
      <Legend items={[{label:'Estimación e intervalo aproximado',color:'var(--viz-1)'},{label:'Efecto verdadero de la hoja',color:'var(--viz-2)',kind:'dot'}]}/>
    </>:<p style={paragraph}>Ninguna réplica cumplió el mínimo de observaciones por brazo y hoja.</p>}
    <p style={paragraph}><strong>Cobertura sobre {result.valid} réplicas válidas:</strong> honesto {result.valid?pct(result.honestCoverage,1):'no disponible'} y reutilizado {result.valid?pct(result.reuseCoverage,1):'no disponible'}. El error Monte Carlo de la lectura elegida mide solo la variación por usar un número finito de réplicas; no garantiza cobertura nominal. Se excluyen {result.skipped} intentos por falta de observaciones en alguna hoja o brazo.</p>
    <div style={{display:'grid',gridTemplateColumns:'8rem 1fr 3.5rem',gap:'.45rem',alignItems:'center',fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>
      {([['Honesto',result.honestCoverage,'var(--viz-1)'],['Reutilizado',result.reuseCoverage,'var(--viz-2)']] as const).map(([label,value,color])=><div key={label} style={{display:'contents'}}><span>{label}</span><span style={{background:'var(--surface-2)',height:10,borderRadius:6}}><span style={{display:'block',width:`${r2(100*value)}%`,height:10,borderRadius:6,background:color}}/></span><span>{result.valid?pct(value,1):'n/d'}</span></div>)}
    </div>
    <p style={paragraph}>Modelo: X uniforme en [0,1], tratamiento aleatorio con probabilidad ½ e Y=0,5X+T·1(X≥0,5)+ε, con ε normal independiente y desviación ajustable. El efecto medio verdadero de cada hoja se calcula integrando ese escalón en su intervalo. Cada réplica genera dos mitades independientes de igual tamaño; ambas estrategias usan la primera para elegir entre cinco cortes fijos. La reutilizada estima sobre esa misma mitad y la honesta sobre la segunda. Se exige al menos cinco tratados y cinco controles en cada hoja de ambas mitades.</p>
    <p style={paragraph}>El criterio elige la mayor diferencia absoluta entre estimaciones, y la cobertura se mide en la hoja que parecía mejor en la primera mitad. Este árbol de profundidad uno ilustra selección y honestidad; no implementa el criterio completo de un causal forest. Los intervalos usan varianzas muestrales de ambos brazos y cuantiles normales, por lo que ni la honestidad ni el 95 % son una garantía exacta en muestras finitas. La semilla es {SEED}. Véanse <a href="https://arxiv.org/abs/1510.04342" target="_blank" rel="noreferrer">Wager y Athey</a>.</p>
  </Widget>;
}
