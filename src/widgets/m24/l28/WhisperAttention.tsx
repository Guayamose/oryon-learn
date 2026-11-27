import {useState} from 'react';
import {Widget,Slider,Readout,LineChart,fmt,pct} from '@/widgets/kit';
import audioUrl from './assets/sapi-example.wav?url';
import data from './assets/attention-data.json';

type TokenRow = {token:string;weights:number[];mass_in_clip:number};
export type AttentionData = {duration:number;generated:string;rows:TokenRow[];mel:number[][];silence:string;prompted_silence:string};

/** Atención cruzada real, promedio de cabezas de la última capa, y log-mel de la entrada. */
export default function WhisperAttention(){
 const [index,setIndex]=useState(1);const row=data.rows[index];
 const n=row.weights.length;const flat=data.mel.flat();const lo=Math.min(...flat),hi=Math.max(...flat);
 const time=(i:number)=>i*.02;
 const points=row.weights.map((v,i)=>[time(i),v] as [number,number]);
 const peak=row.weights.reduce((best,v,i)=>v>row.weights[best]?i:best,0);
 const bins=20; const matrix=Array.from({length:bins},(_,b)=>Array.from({length:n},(_,t)=>{
  const start=Math.floor(b*data.mel.length/bins),end=Math.floor((b+1)*data.mel.length/bins);
  let sum=0;for(let j=start;j<end;j++)sum+=data.mel[j][t];return (sum/(end-start)-lo)/Math.max(hi-lo,1e-9);
 }));
 return <Widget layout="bottom" hint="Reproduce la frase y cambia el token. El mapa muestra solo el audio real; la atención restante puede caer en el relleno."
   onReset={()=>setIndex(1)}
   controls={<Slider label="Token generado" value={index} min={0} max={data.rows.length-1} step={1} onChange={setIndex}/>} 
   readouts={<><Readout label="Token" value={row.token.replace(/ /g,'␠')||'∅'} emphasis/><Readout label="Máximo en el audio" value={`${fmt(time(peak),2)} s`}/><Readout label="Masa sobre el audio" value={pct(row.mass_in_clip,1)}/></>}>
   <div style={{padding:'0.75rem',maxWidth:720,margin:'0 auto'}}>
    <p>Voz sintética: «Please place the blue block on the table.»</p>
    <audio controls preload="none" src={audioUrl} style={{width:'100%'}}>Tu navegador no puede reproducir este audio.</audio>
    <p style={{fontSize:'.85rem',color:'var(--ink-2)'}}>Salida de Whisper con marcas de tiempo: {data.generated}</p>
    <p style={{fontSize:'.85rem',marginBottom:'.25rem'}}>Log-mel de entrada, 20 bandas agrupadas (frecuencia baja abajo)</p>
    <svg role="img" aria-label="Espectrograma mel de la frase" viewBox={`0 0 ${n} ${bins}`} preserveAspectRatio="none" style={{width:'100%',height:140,display:'block',background:'var(--viz-surface)'}}>
     {matrix.flatMap((r,b)=>r.map((v,t)=><rect key={`${b}-${t}`} x={t} y={bins-1-b} width={1.02} height={1.02} fill="var(--viz-1)" opacity={Math.max(.05,Math.min(1,v))}/>))}
    </svg>
    <div style={{display:'flex',justifyContent:'space-between',fontSize:'.75rem',color:'var(--ink-2)'}}><span>0 s</span><span>{fmt(data.duration,2)} s</span></div>
    <p style={{fontSize:'.85rem',marginBottom:0}}>Atención cruzada del token, media de cabezas de la última capa</p>
    <LineChart series={[{name:'peso',points,color:'var(--viz-5)'}]} x={{label:'tiempo (s)'}} y={{label:'peso'}} height={200}/>
    <p style={{fontSize:'.8rem',color:'var(--ink-2)'}}>La posición de un pico no demuestra por sí sola alineación ni causalidad. Los pesos se calcularon sobre 30 segundos rellenados; aquí se muestra la parte del audio original, sin volver a normalizarla.</p>
    <p style={{fontSize:'.85rem'}}>Control con ocho segundos de silencio digital: <code>{data.silence || 'sin texto'}</code>. Con el contexto «Thank you for watching.»: <code>{data.prompted_silence || 'sin texto'}</code>. El contexto es un texto previo, no voz presente en el audio.</p>
    <p style={{fontSize:'.8rem',color:'var(--ink-2)'}}>En un estudio independiente, Whisper produjo «thank you» ante audio sin habla; los autores también detectaron alucinaciones al añadir silencios a voz. Son resultados publicados bajo otro protocolo, no una salida atribuida a este control. <a href="https://arxiv.org/html/2501.11378">Consulta el estudio y sus tablas III y V</a>.</p>
   </div>
 </Widget>;
}
