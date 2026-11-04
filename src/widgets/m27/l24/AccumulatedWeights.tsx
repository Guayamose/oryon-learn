import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2, useWidth } from '@/widgets/kit';
import { metrics, paths } from './longitudinal-model';

type Kind='unweighted'|'stabilized';
const caps:(number|null)[]=[4,10,30,100,null];
export default function AccumulatedWeights(){
  const [periods,setPeriods]=useState(4),[kind,setKind]=useState<Kind>('stabilized'),[capIndex,setCapIndex]=useState(2);
  const [ref,width]=useWidth<HTMLDivElement>(640,260),states=useMemo(()=>paths(periods),[periods]),cap=caps[capIndex];
  const result=metrics(states,kind,cap,periods),raw=states.map(s=>s[kind]),logs=raw.map(Math.log10),low=Math.min(...logs),high=Math.max(...logs),count=18;
  const rawBins=Array(count).fill(0),capBins=Array(count).fill(0);
  const bin=(v:number)=>Math.min(count-1,Math.max(0,Math.floor((Math.log10(v)-low)/(high-low)*count)));
  states.forEach((s,i)=>{rawBins[bin(raw[i])]+=s.prob;capBins[bin(cap===null?raw[i]:Math.min(raw[i],cap))]+=s.prob;});
  const max=Math.max(...rawBins,...capBins)*1.1,left=48,right=width-14,top=18,bottom=205,bw=(right-left)/count,y=(v:number)=>bottom-v/max*(bottom-top);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Cambia los períodos, el tipo de peso y el tope; compara concentración y sesgo." onReset={()=>{setPeriods(4);setKind('stabilized');setCapIndex(2);}}
    controls={<><Slider label="Número de períodos" min={1} max={6} step={1} value={periods} onChange={setPeriods}/><Segmented label="Peso mostrado" value={kind} onChange={setKind} options={[{value:'unweighted' as const,label:'No estabilizado'},{value:'stabilized' as const,label:'Estabilizado'}]}/><Slider label="Índice del tope final" min={0} max={4} step={1} value={capIndex} onChange={setCapIndex}/></>}
    readouts={<><Readout label="Tope c" value={cap===null?'Sin tope':String(cap)}/><Readout label="Media sin tope" value={num(result.rawMean,3)}/><Readout label="ESS/N con tope" value={num(result.ess,4)}/><Readout label="Sesgo del HT" value={num(result.bias,4)} emphasis/><Readout label="DE del HT, N=400" value={num(result.sd,4)}/></>}>
    <p style={paragraph}>Cada barra suma la probabilidad de las trayectorias cuyo peso cae en ese intervalo. Azul: sin truncar; naranja: con el tope elegido. La escala horizontal es log₁₀(peso), para ver también las colas.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="244" viewBox={'0 0 '+width+' 244'} role="img" aria-label="Distribución exacta de los pesos originales y truncados">
      <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="var(--line)"/>
      {rawBins.map((v,i)=><g key={i}><rect x={r2(left+i*bw)} y={r2(y(v))} width={r2(Math.max(1,bw*.45))} height={r2(bottom-y(v))} fill="var(--viz-1)" fillOpacity=".8"/><rect x={r2(left+(i+.5)*bw)} y={r2(y(capBins[i]))} width={r2(Math.max(1,bw*.45))} height={r2(bottom-y(capBins[i]))} fill="var(--viz-2)" fillOpacity=".8"/></g>)}
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{pct(max,0)}</text><text x={left-6} y={bottom+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0 %</text>
      <text x={left} y="221" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(low,1)}</text><text x={right} y="221" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{num(high,1)}</text><text x={(left+right)/2} y="241" textAnchor="middle" fill="var(--ink)" fontSize="12">log₁₀(peso)</text>
    </svg></div>
    <Legend items={[{label:'Peso original',color:'var(--viz-1)',kind:'area'},{label:'Peso con tope',color:'var(--viz-2)',kind:'area'}]}/>
    <p style={paragraph}>Modelo exacto: L₀∼Bernoulli(0,4), P(Aₜ=1|Lₜ=0)=0,15, P(Aₜ=1|Lₜ=1)=0,85 y P(Lₜ₊₁=1|Lₜ,Aₜ)=0,12+0,65Lₜ−0,10Aₜ. Se enumeran todas las trayectorias y sus probabilidades; no hay datos reales ni censura.</p>
    <p style={paragraph}>El peso no estabilizado multiplica 1/P(Aₜ|Lₜ); el estabilizado multiplica P(Aₜ|A₀,…,Aₜ₋₁)/P(Aₜ|Lₜ), con el numerador obtenido filtrando la historia. Sus medias poblacionales sin tope son 2ᵀ y 1, respectivamente. ESS/N=(EW)²/E[W²] es una medida poblacional de concentración, límite del ESS relativo con muchas trayectorias; estabilizar no tiene por qué aumentarla.</p>
    <p style={paragraph}>Para medir el sesgo de truncar usamos aparte el estimador Horvitz-Thompson del régimen «tratar siempre», con Y=Lₜ al final y N=400. Su verdad es {num(result.truth,4)} y su esperanza con tope es {num(result.ht,4)}. En ese cálculo se limita el peso <strong>no estabilizado</strong> final a c, incluso cuando el histograma muestra estabilizados. La desviación típica es exacta bajo este modelo; un estimador finito puede salir de [0,1]. El truncamiento cambia el sesgo y no garantiza mejorar el error cuadrático.</p>
    <p style={paragraph}>La validez causal de IPW en una aplicación exige consistencia, ignorabilidad y positividad secuenciales, además de modelos de probabilidades adecuados. Véanse <a href="https://pubmed.ncbi.nlm.nih.gov/10955408/" target="_blank" rel="noreferrer">Robins, Hernán y Brumback (2000)</a>.</p>
  </Widget>;
}
