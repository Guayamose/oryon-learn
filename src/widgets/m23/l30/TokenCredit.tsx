import {useState} from 'react';
import {Widget, Segmented, Toggle, Readout, num} from '@/widgets/kit';

type Mode='trajectory'|'turn'|'critic';
const segments=[{name:'Sistema',role:'env',n:2,turn:0},{name:'Usuario',role:'env',n:3,turn:0},
  {name:'Agente 1',role:'agent',n:4,turn:0},{name:'Herramienta',role:'env',n:3,turn:0},
  {name:'Agente 2',role:'agent',n:5,turn:1}];
const weights:Record<Mode,number[]>={trajectory:[1,1],turn:[0.5,1],critic:[-0.2,0.7]};

/** Ponderaciones ilustrativas por turno y máscara de tokens del entorno. */
export default function TokenCredit({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [mode,setMode]=useState<Mode>('trajectory'),[mask,setMask]=useState(true);
 const supervised=segments.reduce((s,x)=>s+((x.role==='agent'||!mask)?x.n:0),0);
 return <Widget locale={locale} layout="bottom" hint={en?"Change the credit and mask. Weights and counts are an explicit example, not a measured trajectory.":"Cambia el crédito y la máscara. Los pesos y recuentos son un ejemplo explícito, no una trayectoria medida."}
  onReset={()=>{setMode('trajectory');setMask(true);}}
  controls={<><Segmented label={en?"Credit":"Crédito"} value={mode} onChange={v=>setMode(v as Mode)} options={[{value:'trajectory',label:en?'Trajectory':'Trayectoria'}, {value:'turn',label:en?'Turn':'Turno'}, {value:'critic',label:en?'Critic':'Crítico'}]}/>
   <Toggle label={en?"Exclude environment tokens":"Excluir tokens del entorno"} checked={mask} onChange={setMask}/></>}
  readouts={<Readout label={en?"Tokens with direct term":"Tokens con término directo"} value={String(supervised)}/> }>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {segments.map(x=>{const w=x.role==='agent'||!mask?weights[mode][x.turn]:0;return <div key={x.name} style={{display:'flex',justifyContent:'space-between',gap:'.8rem',padding:'.35rem',borderBottom:'1px solid var(--line)'}}>
    <span>{en?({'Sistema':'System','Usuario':'User','Agente 1':'Agent 1','Herramienta':'Tool','Agente 2':'Agent 2'} as Record<string,string>)[x.name]:x.name}: {x.n} tokens</span><span>{en?'weight':'peso'} {num(w,1)}</span></div>;})}
   <p>{en?"The observation remains in context even if its direct loss term is zero. Example weights for the two turns are":"La observación sigue en el contexto incluso si su término directo de pérdida es cero. Los pesos de ejemplo para los dos turnos son"} {weights[mode].map(v=>num(v,1)).join(en?' and ':' y ')}.</p>
  </div>
 </Widget>;
}
