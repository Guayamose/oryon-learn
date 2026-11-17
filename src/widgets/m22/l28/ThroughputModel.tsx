import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';
export default function ThroughputModel(){const [actors,setActors]=useState(8),[games,setGames]=useState(2),[batch,setBatch]=useState(32),[sims,setSims]=useState(400);
 const b=Math.min(batch,actors*games),gpuMs=2+.04*b,cpuCapacity=8*1000/.25,gpuCapacity=1000*b/gpuMs,closed=actors*games*1000/(.25+gpuMs);
 const rate=Math.min(cpuCapacity,gpuCapacity,closed),bottleneck=rate===gpuCapacity?'GPU':rate===cpuCapacity?'CPU':'concurrencia';const hour=rate*3600/(36*sims);
 return <Widget hint="Modelo hipotético: 36 jugadas por partida, 8 núcleos, 0,25 ms de CPU por hoja y lote GPU de 2 + 0,04B ms."
 onReset={()=>{setActors(8);setGames(2);setBatch(32);setSims(400)}} controls={<><Slider label="Procesos actores" value={actors} min={1} max={32} step={1} onChange={setActors}/><Slider label="Partidas simultáneas por actor" value={games} min={1} max={8} step={1} onChange={setGames}/><Slider label="Lote máximo" value={batch} min={1} max={128} step={1} onChange={setBatch}/><Slider label="Simulaciones por jugada" value={sims} min={50} max={800} step={50} onChange={setSims}/></>}
 readouts={<><Readout label="Lote efectivo" value={String(b)}/><Readout label="Cuello en el modelo" value={bottleneck}/><Readout label="Partidas por hora estimadas" value={num(hour,1)}/></>}>
 <div style={{padding:24,lineHeight:1.7,color:'var(--ink)'}}><p><strong>Actores:</strong> {actors} × {games} partidas abiertas</p><p><strong>Hojas por segundo:</strong> {num(rate,1)}</p><p><strong>Capacidades:</strong> GPU {num(gpuCapacity,1)}; CPU {num(cpuCapacity,1)}; concurrencia {num(closed,1)}</p><p>El mínimo limita el flujo. No incluye tiempos de comunicación, entrenamiento ni arranque y no es una medición de hardware.</p></div></Widget>;
}
