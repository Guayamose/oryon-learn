import {useState} from 'react';
import {Widget, Select, Readout, r2} from '@/widgets/kit';

const systems=[
  {name:'Directo',accuracy:.22,lo:.165,hi:.275,tokens:243.2,seconds:2.2338},
  {name:'Cero ejemplos',accuracy:.225,lo:.17,hi:.28,tokens:334.325,seconds:2.5195},
  {name:'Ocho ejemplos',accuracy:.555,lo:.485,hi:.625,tokens:1418.81,seconds:2.8548},
  {name:'Voto de 8',accuracy:.175,lo:.14,hi:.213,tokens:2619.024,seconds:6.0700},
  {name:'Mejor logprob de 8',accuracy:.226,lo:.192,hi:.262,tokens:2619.024,seconds:6.0700},
];
export default function Pareto(){
  const [metric,setMetric]=useState('tokens'),[active,setActive]=useState([true,true,true,true,true]);
  const cost=(s:typeof systems[number])=>metric==='tokens'?s.tokens:s.seconds;
  const shown=systems.filter((_,i)=>active[i]);
  const frontier=shown.filter(a=>!shown.some(b=>b!==a&&cost(b)<=cost(a)&&b.accuracy>=a.accuracy&&(cost(b)<cost(a)||b.accuracy>a.accuracy)));
  const xmax=metric==='tokens'?3000:7, x=(v:number)=>r2(48+v/xmax*280), y=(v:number)=>r2(245-v*210);
  return <Widget layout="bottom" hint="Los puntos azules forman la frontera puntual; las barras remuestrean los 200 problemas completos. Los segundos son tiempo de lote amortizado, no latencia individual; las ejecuciones tuvieron carga y tamaño de lote distintos." onReset={()=>{setMetric('tokens');setActive([true,true,true,true,true]);}}
    controls={<><Select label="Coste" value={metric} onChange={setMetric} options={[{value:'tokens',label:'Tokens de entrada y salida'},{value:'seconds',label:'Segundos amortizados'}]}/><fieldset style={{border:0,padding:0,margin:0}}><legend>Sistemas incluidos</legend>{systems.map((s,i)=><label key={s.name} style={{display:'block',marginTop:6}}><input type="checkbox" checked={active[i]} onChange={()=>setActive(active.map((v,j)=>j===i?!v:v))}/> {s.name}</label>)}</fieldset></>}
    readouts={<Readout label="En la frontera" value={`${frontier.length} sistemas`}/>}>
    <svg viewBox="0 0 360 300" role="img" aria-label="Coste frente a precisión con intervalos bootstrap por problema" style={{display:'block',width:'100%',maxWidth:600,height:'auto',margin:'auto'}}>
      {[0,.2,.4,.6,.8,1].map(v=><g key={v}><line x1="48" x2="328" y1={y(v)} y2={y(v)} stroke="var(--axis)" opacity="0.25"/><text x="40" y={y(v)+4} textAnchor="end" fill="var(--ink-2)" fontSize="12">{v}</text></g>)}
      <line x1="48" x2="328" y1="245" y2="245" stroke="var(--ink-3)"/>
      {[0,.5,1].map(v=><text key={v} x={x(v*xmax)} y="264" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{(v*xmax).toFixed(metric==='tokens'?0:1)}</text>)}
      <text x="188" y="288" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{metric==='tokens'?'Tokens medios':'Segundos amortizados'}</text>
      <text x="14" y="140" textAnchor="middle" fill="var(--ink-2)" fontSize="12" transform="rotate(-90 14 140)">Acierto automático</text>
      {shown.map(s=><g key={s.name}><line x1={x(cost(s))} x2={x(cost(s))} y1={y(s.lo)} y2={y(s.hi)} stroke="var(--ink)" strokeWidth="2"/><circle cx={x(cost(s))} cy={y(s.accuracy)} r="5" fill={frontier.includes(s)?'var(--viz-1)':'var(--viz-2)'}/><text x={x(cost(s))+(x(cost(s))>240?-8:8)} y={y(s.accuracy)+(s.name==='Directo'||s.name==='Voto de 8'?18:-9)} textAnchor={x(cost(s))>240?'end':'start'} fill="var(--ink)" fontSize="11">{s.name}</text></g>)}
    </svg>
  </Widget>;
}
