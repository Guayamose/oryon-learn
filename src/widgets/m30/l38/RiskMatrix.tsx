import RiskMatrixEnglish from './RiskMatrix.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num} from '@/widgets/kit';

type Risk={id:number,scenario:string,owner:string,mitigation:string,likelihood:number,impact:number,remaining:number};
const initial=():Risk[]=>[
  {id:1,scenario:'Documento no confiable altera una respuesta',owner:'Equipo de producto',mitigation:'Separar datos y autoridad; registrar decisiones',likelihood:3,impact:4,remaining:.5},
  {id:2,scenario:'Fallo no detectado en una actualización',owner:'Equipo de evaluación',mitigation:'Pruebas de regresión y revisión de cambios',likelihood:2,impact:3,remaining:.7},
];
const inputStyle={width:'100%',boxSizing:'border-box' as const,marginTop:4,padding:8,border:'1px solid var(--axis)',borderRadius:6,background:'var(--surface-2)',color:'var(--ink)'};
function RiskMatrixSpanish(){
  const [risks,setRisks]=useState<Risk[]>(initial),[selected,setSelected]=useState(1),[nextId,setNextId]=useState(3);
  const r=risks.find(x=>x.id===selected)??risks[0];
  const edit=(patch:Partial<Risk>)=>setRisks(xs=>xs.map(x=>x.id===r.id?{...x,...patch}:x));
  const reset=()=>{setRisks(initial());setSelected(1);setNextId(3);};
  const add=()=>{const id=nextId;setRisks(xs=>[...xs,{id,scenario:'Nuevo riesgo',owner:'',mitigation:'',likelihood:3,impact:3,remaining:1}]);setSelected(id);setNextId(id+1);};
  const remove=()=>{if(risks.length===1)return;const remaining=risks.filter(x=>x.id!==r.id);setRisks(remaining);setSelected(remaining[0].id);};
  return <Widget layout="bottom" hint="Registro local de ejemplos editables; no se guarda al salir. Las escalas 1–5 y el factor son juicios ordinales supuestos, no probabilidades calibradas ni pérdidas esperadas." onReset={reset}
    controls={<><label>Riesgo seleccionado<select style={inputStyle} value={r.id} onChange={e=>setSelected(Number(e.target.value))}>{risks.map(x=><option key={x.id} value={x.id}>{x.scenario||`Riesgo ${x.id}`}</option>)}</select></label>
      <label>Escenario<input style={inputStyle} value={r.scenario} onChange={e=>edit({scenario:e.target.value})}/></label>
      <label>Responsable<input style={inputStyle} value={r.owner} onChange={e=>edit({owner:e.target.value})}/></label>
      <label>Mitigación<textarea style={inputStyle} value={r.mitigation} onChange={e=>edit({mitigation:e.target.value})}/></label>
      <Slider label="Probabilidad ordinal" min={1} max={5} step={1} value={r.likelihood} onChange={v=>edit({likelihood:v})}/><Slider label="Impacto ordinal" min={1} max={5} step={1} value={r.impact} onChange={v=>edit({impact:v})}/><Slider label="Factor residual supuesto" min={0} max={1} step={.05} value={r.remaining} onChange={v=>edit({remaining:v})}/>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button type="button" onClick={add}>Añadir riesgo</button><button type="button" onClick={remove} disabled={risks.length===1}>Eliminar seleccionado</button></div></>}
    readouts={<><Readout label="Puntuación inicial" value={String(r.likelihood*r.impact)}/><Readout label="Puntuación residual ilustrativa" value={num(r.likelihood*r.impact*r.remaining,1)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Mapa de puntuaciones residuales supuestas</p>{risks.map(x=><div key={x.id} style={{margin:'1rem 0'}}><div style={{display:'flex',justifyContent:'space-between',gap:8}}><span style={{overflowWrap:'anywhere'}}>{x.scenario||`Riesgo ${x.id}`}</span><strong style={{whiteSpace:'nowrap'}}>{num(x.likelihood*x.impact*x.remaining,1)} / 25</strong></div><div style={{height:10,background:'var(--surface-2)',borderRadius:6,marginTop:5}}><div style={{height:'100%',width:`${4*x.likelihood*x.impact*x.remaining}%`,background:'var(--viz-1)',borderRadius:6}}/></div><small style={{overflowWrap:'anywhere'}}>{x.owner||'Sin responsable'} · {x.mitigation||'Sin mitigación registrada'}</small></div>)}</div>
  </Widget>;
}


export default function RiskMatrix({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <RiskMatrixEnglish /> : <RiskMatrixSpanish />;
}
