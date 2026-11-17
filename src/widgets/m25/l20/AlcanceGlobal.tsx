import { useState } from 'react';
import { Widget, Segmented, Readout } from '@/widgets/kit';

type Dist = '2' | '4' | '6'; type Layers = '1' | '2' | '3';
// Resultados de reach_experiment.py: 32 permutaciones sintéticas de test, dos capas.
const measured:Record<Dist,[number,number,number]>={'2':[32,32,32],'4':[16,32,32],'6':[16,32,32]};
export default function AlcanceGlobal() {
 const [d,setD]=useState<Dist>('4'); const [k,setK]=useState<Layers>('2');
 const reachable=Number(d)<=Number(k), n=Number(d)+1;
 return <Widget hint="Aumenta la distancia y las capas. La prueba entrenada mantiene dos capas; el selector cambia solo el alcance teórico." onReset={()=>{setD('4');setK('2');}}
 controls={<><Segmented label="Distancia" value={d} onChange={setD} options={(['2','4','6'] as Dist[]).map(value=>({value,label:value}))}/><Segmented label="Capas locales" value={k} onChange={setK} options={(['1','2','3'] as Layers[]).map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label="MPNN local" value={reachable?'Alcanza':'No alcanza'}/><Readout label="Atención completa" value="Alcanza en una capa"/><Readout label="Matriz, 8 cabezas fp16" value={`${(16*n*n).toLocaleString('es-ES')} bytes`}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><svg viewBox="0 0 420 100" role="img" aria-label="Cadena de nodos entre consulta y fuente" style={{width:'100%',height:'auto'}}><line x1="30" y1="50" x2="390" y2="50" stroke="var(--ink-2)" strokeWidth="3"/>{Array.from({length:n},(_,j)=><g key={j}><circle cx={30+360*j/(n-1)} cy="50" r="13" fill={j===0?'var(--viz-1)':j===n-1?'var(--viz-2)':'var(--viz-surface)'} stroke="var(--ink)"/><text x={30+360*j/(n-1)} y="80" textAnchor="middle" fill="var(--ink)" fontSize="16">{j}</text></g>)}</svg><p style={{color:'var(--ink-2)'}}>Una capa local usa aristas de la cadena; una capa global conecta todos los pares. GraphGPS combina ambas rutas, pero tener una ruta no garantiza aprender la señal. La cifra cuenta solo logits o pesos de atención, no activaciones, gradientes ni parámetros.</p><p><strong>Ensayo entrenado, dos capas fijas</strong>: aciertos de 32 cadenas de test con nodos permutados.</p><table style={{width:'100%',textAlign:'center'}}><thead><tr><th>Local</th><th>Global</th><th>GPS</th></tr></thead><tbody><tr>{measured[d].map((value,i)=><td key={i}>{value}/32</td>)}</tr></tbody></table><p style={{color:'var(--ink-2)'}}>El ensayo usa 64 ejemplos sintéticos, 30 épocas y una semilla. Train y test contienen las mismas dos estructuras salvo permutaciones; no mide generalización a grafos distintos. El selector de capas afecta al alcance teórico, no a estos modelos ya entrenados.</p></div>
 </Widget>;
}
