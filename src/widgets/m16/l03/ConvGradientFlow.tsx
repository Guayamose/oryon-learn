import { useEffect, useState } from 'react';
import { Button, Readout, Segmented, Select, Widget } from '@/widgets/kit';
import { gradientModel } from './models';
import { ValueGrid } from './ValueGrid';

type Mode='output'|'input'|'weight';
export default function ConvGradientFlow(){
 const [stride,setStride]=useState('1'),[padding,setPadding]=useState('0'),[dilation,setDilation]=useState('1'),[mode,setMode]=useState<Mode>('output');
 const [op,setOp]=useState(0),[ip,setIp]=useState(0),[wp,setWp]=useState(0),[playing,setPlaying]=useState(false);
 const m=gradientModel(Number(stride),Number(padding),Number(dilation)),oi=Math.min(op,m.y.length-1);
 useEffect(()=>{if(!playing)return;const id=setInterval(()=>{setMode('output');setOp(old=>(old+1)%m.y.length);},1000);return()=>clearInterval(id);},[playing,m.y.length]);
 const relevant=m.edges.filter(e=>mode==='output'?e.out===oi:mode==='input'?e.input===ip:e.weight===wp);
 const ins=[...new Set(relevant.map(e=>e.input))],outs=[...new Set(relevant.map(e=>e.out))],weights=[...new Set(relevant.map(e=>e.weight))];
 const focus=mode==='output'?`δ[${Math.floor(oi/m.size)},${oi%m.size}] = ${m.delta[oi]}`:mode==='input'?`∂L/∂x[${Math.floor(ip/4)},${ip%4}] = ${m.dx[ip]}`:`∂L/∂w[${Math.floor(wp/2)},${wp%2}] = ${m.dw[wp]}`;
 return <Widget layout="bottom" hint="Pulsa una salida, entrada o peso y sigue sus conexiones." onReset={()=>{setStride('1');setPadding('0');setDilation('1');setMode('output');setOp(0);setIp(0);setWp(0);setPlaying(false);}}
 controls={<><Select label="Stride" value={stride} onChange={setStride} options={['1','2'].map(v=>({value:v,label:v}))}/><Select label="Padding" value={padding} onChange={setPadding} options={['0','1'].map(v=>({value:v,label:v}))}/><Select label="Dilatación" value={dilation} onChange={setDilation} options={['1','2'].map(v=>({value:v,label:v}))}/><Segmented<Mode> label="Seleccionar" value={mode} onChange={v=>{setMode(v);setPlaying(false);}} options={[{value:'output',label:'Salida'},{value:'input',label:'Entrada'},{value:'weight',label:'Peso'}]}/><Button onClick={()=>setPlaying(v=>!v)}>{playing?'Pausar':'Recorrer salidas'}</Button></>}
 readouts={<><Readout label="Selección" value={focus} emphasis/>{mode==='output'&&<Readout label="Salida forward elegida" value={String(m.y[oi])}/>}<Readout label="Conexiones reales" value={String(relevant.length)}/><Readout label="Gradiente del sesgo" value={String(m.db)}/></>}>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Entrada 4×4 con x=1,…,16, correlación con w=[[1,2],[3,4]], sesgo cero y δ[i]=1+(i mod 3) en orden por filas. Las celdas naranjas participan en las conexiones de la selección; el padding aporta cero y no es una entrada entrenable.</p>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:16,margin:'1rem 0'}}><ValueGrid title="Entrada x" size={4} values={m.x} highlight={ins} selected={mode==='input'?ip:-1} onSelect={i=>{setMode('input');setIp(i);setPlaying(false);}}/><ValueGrid title="Pesos w" size={2} values={m.w} highlight={weights} selected={mode==='weight'?wp:-1} onSelect={i=>{setMode('weight');setWp(i);setPlaying(false);}}/><ValueGrid title="Gradiente de salida δ" size={m.size} values={m.delta} highlight={outs} selected={mode==='output'?oi:-1} onSelect={i=>{setMode('output');setOp(i);setPlaying(false);}}/><ValueGrid title="Gradiente de entrada" size={4} values={m.dx} highlight={ins}/><ValueGrid title="Gradiente de pesos" size={2} values={m.dw} highlight={weights}/></div>
 <details style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}><summary>Ver los {relevant.length} aportes de la selección</summary><ul>{relevant.map((e,i)=><li key={i}>δ[{Math.floor(e.out/m.size)},{e.out%m.size}]={m.delta[e.out]}: a dx[{Math.floor(e.input/4)},{e.input%4}] añade {m.delta[e.out]}×{m.w[e.weight]}={m.delta[e.out]*m.w[e.weight]}; a dw[{Math.floor(e.weight/2)},{e.weight%2}] añade {m.delta[e.out]}×{m.x[e.input]}={m.delta[e.out]*m.x[e.input]}.</li>)}</ul></details>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>Para stride 1, padding 0 y dilatación 1, dx también se obtiene correlacionando δ con el núcleo invertido en ambos ejes y usando padding completo. El núcleo original se muestra arriba; su inversión es:</p><ValueGrid title="Núcleo invertido" size={2} values={[4,3,2,1]}/>
 <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>Cada conexión dispersa δ·w hacia la entrada y acumula δ·x en el peso. Los gradientes mostrados son sumas de todas las salidas, no solo de las celdas resaltadas; cambiar stride o dilatación cambia las conexiones y su cobertura.</p>
 </Widget>;
}
