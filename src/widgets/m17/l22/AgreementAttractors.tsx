import {useState} from 'react';
import {Widget,Segmented,Readout,num} from '@/widgets/kit';
import recorded from './agreement-recorded.json';

export default function AgreementAttractors(){
 const [subject,setSubject]=useState('las llaves'),[attractor,setAttractor]=useState('del armario');
 const row=recorded.probes.find(p=>p.subject===subject&&p.attractor===attractor)!,sum=row.es+row.son;
 return <Widget layout="bottom" hint="Probabilidades reales de un modelo español entrenado 1 000 pasos sobre Tatoeba; no es una batería sintáctica representativa." onReset={()=>{setSubject('las llaves');setAttractor('del armario')}}
  controls={<><Segmented label="Sujeto" value={subject} onChange={setSubject} options={['la llave','las llaves','el gato','los gatos'].map(v=>({value:v,label:v}))}/><Segmented label="Intercalación" value={attractor} onChange={setAttractor} options={[{value:'',label:'Ninguna'},{value:'del armario',label:'del armario'},{value:'de los armarios',label:'de los armarios'},{value:'del vecino de los perros',label:'dos grupos'}]}/></>}
  readouts={<><Readout label="P(es) absoluta" value={num(row.es,4)}/><Readout label="P(son) absoluta" value={num(row.son,4)}/><Readout label="P(es | es o son)" value={num(sum?row.es/sum:0,3)}/></>}>
  <div style={{padding:'1rem'}}><p><strong>{row.prefix} ...</strong></p>{(['es','son'] as const).map(v=><div key={v} style={{display:'grid',gridTemplateColumns:'3rem 1fr 4rem',gap:'.5rem',alignItems:'center',marginBottom:'.6rem'}}><span>{v}</span><div style={{height:14,background:'var(--surface-3)'}}><div style={{height:'100%',width:`${sum?100*row[v]/sum:0}%`,background:v==='es'?'var(--viz-1)':'var(--viz-2)'}}/></div><span>{num(sum?row[v]/sum:0,3)}</span></div>)}<p>Las barras renormalizan solo entre esos dos candidatos; las probabilidades absolutas aparecen debajo. {row.oov.length?`Fuera del vocabulario: ${row.oov.join(', ')}. El modelo recibe <unk>.`:'Todos los tokens del prefijo están en el vocabulario.'}</p><p>En estos 16 prefijos el modelo prefiere «es» en todos, incluidos sujetos plurales. Los controles muestran un fallo de esta ejecución, no una estimación general de competencia sintáctica.</p></div>
 </Widget>;
}
