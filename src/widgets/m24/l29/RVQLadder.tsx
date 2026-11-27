import {useState} from 'react';
import {Widget,Select,Readout,Plot,Curve,PointMark,num,type Vec2} from '@/widgets/kit';
import result from './assets/codec-results.json';

const stages=['1','2','4','8'] as const;
const original='/data/m24/l29/audio/codec-original.wav';
const clips={1:'/data/m24/l29/audio/codec-1.wav',2:'/data/m24/l29/audio/codec-2.wav',4:'/data/m24/l29/audio/codec-4.wav',8:'/data/m24/l29/audio/codec-8.wav'};

/** La curva, el residuo y el audio proceden de la misma ejecución EnCodec. */
export default function RVQLadder(){
 const [n,setN]=useState<(typeof stages)[number]>('2');
 const entry=result.results[n], values:Vec2[]=stages.map(s=>[Number(s),result.results[s].snr_db]);
 const residual:Vec2[]=Object.entries(result.all_residual).map(([i,v])=>[Number(i),v]);
 return <Widget layout="bottom" hint="Escucha el mismo fragmento reservado de LJSpeech con los niveles elegidos. El SNR mide error de onda alineada, no naturalidad ni inteligibilidad. Un nivel es un truncamiento manual fuera de los modos oficiales." onReset={()=>setN('2')}
  controls={<Select label="Diccionarios" value={n} onChange={setN} options={stages.map(s=>({value:s,label:`${s} ${s==='1'?'nivel':'niveles'}`}))}/>}
  readouts={<><Readout label="Tasa nominal" value={`${num(entry.nominal_bps/1000,2)} kb/s`}/><Readout label="SNR de onda" value={`${num(entry.snr_db,2)} dB`}/><Readout label="RMS residuo latente" value={num(entry.latent_residual_rms,3)}/></>}>
  <p>Audio original y reconstrucción: {num(result.duration,2)} s, mono a 24 kHz.</p>
  <div><strong>Referencia original</strong><audio aria-label="Referencia original de EnCodec" controls preload="metadata" src={original} style={{display:'block',width:'100%',maxWidth:480}}/></div>
  <div style={{marginTop:12}}><strong>Reconstrucción con {n} {n==='1'?'nivel':'niveles'}</strong><audio aria-label={`Reconstrucción con ${n} ${n==='1'?'nivel':'niveles'}`} key={n} controls preload="metadata" src={clips[n]} style={{display:'block',width:'100%',maxWidth:480}}/></div>
  <div style={{marginTop:16}}><strong>Relación señal/ruido por nivel</strong></div>
  <Plot x={[0,9]} y={[0,6]} equal={false} height={220} margin={{left:44,bottom:30}} xLabel="niveles" yLabel="dB" ariaLabel="SNR de la reconstrucción frente al número de niveles"><Curve points={values}/>{values.map(([x,y])=><PointMark key={x} at={[x,y]} r={Number(n)===x?5:3}/>)}</Plot>
  <div style={{marginTop:16}}><strong>Residuo latente RMS tras cada etapa</strong></div>
  <Plot x={[0,9]} y={[0,1.1]} equal={false} height={200} margin={{left:44,bottom:30}} xLabel="niveles" yLabel="RMS" ariaLabel="Residuo latente por etapa"><Curve points={residual}/>{residual.map(([x,y])=><PointMark key={x} at={[x,y]} r={Number(n)===x?5:3}/>)}</Plot>
 </Widget>;
}
