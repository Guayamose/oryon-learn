import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import timing from './timing-recorded.json';
import profiles from './profiles-recorded.json';

export default function KernelTimeline(){
 const [model,setModel]=useState('LSTM'),[T,setT]=useState('128'),[B,setB]=useState('8');
 const row=timing.timings.find(x=>x.model===model&&x.T===Number(T)&&x.B===Number(B))!;
 const trace=profiles.find(x=>x.model===model&&x.T===Number(T)&&x.B===Number(B))!;
 const covered=trace.segments.reduce((s,[a,b])=>s+b-a,0),fraction=covered/trace.span_us;
 return <Widget layout="bottom" hint="Cronometraje sincronizado y trazas CUDA reales de esta ejecución en RTX 3060; la QRNN usa un bucle Python sin kernel fusionado." onReset={()=>{setModel('LSTM');setT('128');setB('8')}}
  controls={<><Segmented label="Modelo" value={model} onChange={setModel} options={['LSTM','QRNN','TCN'].map(v=>({value:v,label:v}))}/><Segmented label="Longitud T" value={T} onChange={setT} options={['32','128','512'].map(v=>({value:v,label:v}))}/><Segmented label="Lote B" value={B} onChange={setB} options={['8','32'].map(v=>({value:v,label:v}))}/></>}
  readouts={<><Readout label="Inferencia mediana" value={`${num(row.inference_ms,2)} ms`}/><Readout label="Forward + backward" value={`${num(row.train_ms,2)} ms`}/><Readout label="Parámetros" value={String(row.parameters)}/><Readout label="Pico asignado PyTorch" value={`${num((row.peak_bytes??0)/1048576,1)} MiB`}/></>}>
  <div style={{padding:'1rem'}}><p>Una captura del perfilador registra <strong>{trace.kernels}</strong> kernels del proceso entre el primero y el último ({num(trace.span_us/1000,2)} ms). La barra muestra sus intervalos reales unidos; cada modelo usa su propia escala horizontal.</p><svg viewBox="0 0 600 25" preserveAspectRatio="none" role="img" aria-label={`Intervalos de kernels para ${model}`} style={{width:'100%',height:25}}><rect x="0" y="0" width="600" height="25" fill="var(--surface-3)"/>{trace.segments.map(([a,b],i)=><rect key={i} x={600*a/trace.span_us} y="0" width={600*(b-a)/trace.span_us} height="25" fill="var(--viz-1)"/>)}</svg><div style={{display:'flex',justifyContent:'space-between',gap:'1rem'}}><span>primer kernel</span><span>último kernel</span></div><p>La unión ocupa {num(100*fraction,1)} % de ese intervalo en esta traza. Los huecos solo indican que este perfil no registró kernels del modelo; pueden existir transferencias, trabajo de CPU u otros procesos de GPU. El perfil añade sobrecarga y no es la misma repetición que la mediana cronometrada.</p><p>Modelo comparado en copia retrasada: acierto {num(100*(timing.quality.find(x=>x.model===model)?.accuracy??0),1)} % tras 500 pasos. Es una tarea sintética y una semilla; no mide calidad de lenguaje.</p></div>
 </Widget>;
}
