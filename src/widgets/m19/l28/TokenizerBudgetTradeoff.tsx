import { useEffect, useState } from 'react';
import { Curve, Legend, Plot, PointMark, Segmented, Segment, Slider, Widget, num, type Vec2 } from '@/widgets/kit';

type Size='S'|'B'|'L';
const TOKENS=[16,32,64,96,128,192,256];
const R:Record<Size,number[]>={S:[25.3,16.2,9.6,6.9,5.6,4.3,3.7],B:[16.8,9.7,5.9,4.7,3.8,3.2,2.9],L:[13,6.6,4,3.4,3,2.6,2.5]};
const G:Record<Size,number[]>={S:[16.1,8.7,4.4,3.6,3.5,3,3.2],B:[10.9,7.5,4.1,3.4,3.2,3.1,3.5],L:[9,6.3,4.3,3.9,3.7,3.7,3.7]};
const COLORS:Record<Size,string>={S:'var(--viz-1)',B:'var(--viz-2)',L:'var(--viz-3)'};
function graph(rows:Record<Size,number[]>,selected:Size,index:number,label:string,max:number){return <Plot x={[0,270]} y={[0,max]} height={250} equal={false} margin={{left:46,right:14,top:12,bottom:28}} xStep={64} xLabel="tokens" yLabel={label} ariaLabel={`${label} frente a tokens por imagen`}>
 {(['S','B','L'] as Size[]).map(size=><Curve key={size} points={TOKENS.map((x,i)=>[x,rows[size][i]] as Vec2)} color={COLORS[size]} width={size===selected?2.6:1.4} opacity={size===selected?1:.45}/>)}
 <Segment from={[TOKENS[index],0]} to={[TOKENS[index],max]} color="var(--ink-2)" width={1} dashed/><PointMark at={[TOKENS[index],rows[selected][index]]} color={COLORS[selected]} r={4}/>
 </Plot>;}
export default function TokenizerBudgetTradeoff(){
 const [size,setSize]=useState<Size>('B'),[index,setIndex]=useState(2),[mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 return <Widget layout="bottom" hint="Fija el número de tokens y la escala del tokenizador; compara reconstrucción y generación dentro del mismo estudio." onReset={()=>{setSize('B');setIndex(2);}} controls={<>
  <Segmented label="Tamaño de TiTok" value={size} onChange={setSize} options={[{value:'S',label:'S'},{value:'B',label:'B'},{value:'L',label:'L'}]}/>
  <Slider label="Presupuesto de tokens" value={index} min={0} max={6} step={1} onChange={setIndex} format={v=>`${TOKENS[v]}`}/>
 </>} readouts={<><div><span style={{color:'var(--ink-2)'}}>Tokens por imagen</span><br/><strong>{TOKENS[index]}</strong></div><div><span style={{color:'var(--ink-2)'}}>rFID de reconstrucción</span><br/><strong>{num(R[size][index],1)}</strong></div><div><span style={{color:'var(--ink-2)'}}>gFID de generación</span><br/><strong>{num(G[size][index],1)}</strong></div></>}>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .6rem'}}>Datos publicados, no interpolaciones: cada punto representa una configuración entrenada. Menos FID es mejor en cada panel, pero rFID y gFID evalúan conjuntos distintos.</p>
  {mounted?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,290px),1fr))',gap:'.7rem'}}>{graph(R,size,index,'rFID',28)}{graph(G,size,index,'gFID',18)}</div>:<div style={{height:250}}/>}
  <div style={{marginTop:'.7rem'}}><Legend items={[{label:'TiTok-S',color:COLORS.S,kind:'line'},{label:'TiTok-B',color:COLORS.B,kind:'line'},{label:'TiTok-L',color:COLORS.L,kind:'line'},{label:'Presupuesto elegido',color:'var(--ink-2)',kind:'line'}]}/></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.6rem 0 0'}}>Fuente: <a href="https://arxiv.org/html/2406.07550#A2.T4">TiTok, tabla 4 del apéndice B</a>, experimento preliminar ImageNet-1K 256 × 256. Los tokenizadores 1D usan libro de 1024 códigos y solo la primera etapa de entrenamiento; el generador MaskGIT usa ocho pasos. Son 50 000 muestras para gFID. Los tamaños S/B/L corresponden a arquitecturas diferentes; un mayor número de tokens no garantiza menor gFID.</p>
  <div style={{border:'1px solid var(--line)',borderRadius:'.5rem',padding:'.7rem',marginTop:'.7rem'}}><strong>Otra ablación del mismo artículo: 64 tokens</strong><p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.4rem 0 0'}}>TiTok-B 2D: rFID 15,58 · TiTok-B 1D: rFID 5,15. Es la <a href="https://arxiv.org/html/2406.07550#S4.T3">tabla 3(c)</a>, con entrenamiento tipo Taming-VQGAN y sin la receta de códigos proxy. No proporciona una curva 2D ni gFID para esos dos casos; no se mezclan esos puntos con las curvas de la tabla 4.</p></div>
  <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>El número de tokens no incluye por sí solo el coste del encoder y decoder, ni iguala parámetros, entrenamiento o latencia. FID de reconstrucción y de generación tampoco mide directamente la misma distribución; no ordenes resultados de otros artículos sin alinear protocolos.</p>
 </Widget>;
}
