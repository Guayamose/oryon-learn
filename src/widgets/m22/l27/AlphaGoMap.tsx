import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';

type Era='2016'|'zero';
const info={
 '2016':{
  supervised:{name:'Política supervisada',data:'Posiciones y jugadas humanas',loss:'Log-verosimilitud de la jugada',role:'Prior de cada rama de la búsqueda.'},
  reinforcement:{name:'Política por autojuego',data:'Partidas propias, iniciada desde la red supervisada',loss:'Gradiente de política con el resultado',role:'Genera partidas para entrenar la red de valor.'},
  value:{name:'Red de valor',data:'Una posición por partida de autojuego',loss:'Error cuadrático frente al resultado',role:'Evalúa hojas de la búsqueda.'},
  rollout:{name:'Política rápida',data:'Jugadas humanas y características de patrones',loss:'Predicción de jugada',role:'Completa rollouts para evaluar hojas.'},
  search:{name:'MCTS',data:'Prior supervisado, valor y rollouts',loss:'No es una red separada',role:'Mezcla valor y resultado de rollouts.'},
 },
 zero:{
  network:{name:'Red residual conjunta',data:'Posiciones del autojuego',loss:'Entropía cruzada de visitas y error de valor',role:'Produce prior y valor en una sola evaluación.'},
  search:{name:'MCTS',data:'Prior y valor de la misma red',loss:'No usa rollouts',role:'Devuelve una distribución de visitas.'},
  selfplay:{name:'Autojuego',data:'Partidas guiadas por la búsqueda',loss:'No es una red separada',role:'Aporta visitas y resultado final a la siguiente red.'},
 }
} as const;
const infoEn: Record<Era, Record<string,{name:string;data:string;loss:string;role:string}>> = {
 '2016': { supervised:{name:'Supervised policy',data:'Human positions and moves',loss:'Move log-likelihood',role:'Prior for each search branch.'}, reinforcement:{name:'Self-play policy',data:'Self-play games initialized from supervised network',loss:'Policy gradient with outcome',role:'Generates games to train the value network.'}, value:{name:'Value network',data:'One position per self-play game',loss:'Squared error against outcome',role:'Evaluates search leaves.'}, rollout:{name:'Fast policy',data:'Human moves and pattern features',loss:'Move prediction',role:'Completes rollouts to evaluate leaves.'}, search:{name:'MCTS',data:'Supervised prior, value and rollouts',loss:'Not a separate network',role:'Combines value and rollout outcome.'} },
 zero:{network:{name:'Joint residual network',data:'Self-play positions',loss:'Visit cross-entropy and value error',role:'Produces prior and value in one evaluation.'},search:{name:'MCTS',data:'Prior and value from the same network',loss:'No rollouts',role:'Returns a visit distribution.'},selfplay:{name:'Self-play',data:'Search-guided games',loss:'Not a separate network',role:'Supplies visits and final outcome to the next network.'}}
};
export default function AlphaGoMap({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [era,setEra]=useState<Era>('2016');const [block,setBlock]=useState('supervised');
 const items=(en?infoEn:info)[era] as Record<string,{name:string;data:string;loss:string;role:string}>;const selected=items[block]??Object.values(items)[0];
 return <Widget locale={locale} hint={en ? "Select a block to follow data, objective and search role." : "Selecciona un bloque para seguir datos, objetivo y función en la búsqueda."} onReset={()=>{setEra('2016');setBlock('supervised')}}
 controls={<Select label={en ? "Version" : "Versión"} value={era} onChange={(x:Era)=>{setEra(x);setBlock(x==='2016'?'supervised':'network')}} options={[{value:'2016',label:'AlphaGo 2016'},{value:'zero',label:'AlphaGo Zero 2017'}]} />}
 readouts={<Readout label={en ? "Block" : "Bloque"} value={selected.name} />}>
 <div style={{padding:20,display:'grid',gap:14}}>
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{Object.entries(items).map(([key,x])=><button key={key} type="button" aria-pressed={block===key} onClick={()=>setBlock(key)} style={{padding:'8px 12px',border:'1px solid var(--viz-grid)',borderRadius:6,background:block===key?'var(--viz-1)':'var(--surface)',color:block===key?'var(--ink-inverse)':'var(--ink)',cursor:'pointer'}}>{x.name}</button>)}</div>
  <div style={{borderLeft:'4px solid var(--viz-1)',paddingLeft:14,color:'var(--ink)',lineHeight:1.6}}><strong>{selected.name}</strong><p><b>{en?"Data":"Datos"}:</b> {selected.data}</p><p><b>{en?"Objective":"Objetivo"}:</b> {selected.loss}</p><p><b>{en?"In the system":"En el sistema"}:</b> {selected.role}</p></div>
 </div></Widget>;
}
