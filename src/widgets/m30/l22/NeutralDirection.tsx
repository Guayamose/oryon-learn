import {useState} from 'react';
import {Widget,Select,Readout,pct} from '@/widgets/kit';
import data from './neutral-policy-data.json';
/** Efectos medidos de una dirección en un diálogo sintético de un token. */
export default function NeutralDirection({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';
 const [mode,setMode]=useState('0');
 const row=data.steering.find(r=>String(r.alpha)===mode);
 const blue=mode==='ablation'?1-data.blue_ablated:row!.blue_reject;
 const red=mode==='ablation'?data.red_ablated:row!.red_reject;
 const other=mode==='ablation'?data.other_ablated:row!.other_accuracy;
 return <Widget layout="bottom" hint={en?"Compare ablation with adding the RED direction; also inspect the copying task.":"Compara la ablación con añadir la dirección de RED; revisa también la tarea de copia."} onReset={()=>setMode('0')} controls={<Select label={en?"Intervention":"Intervención"} value={mode} onChange={setMode} options={[{value:'ablation',label:(en?"Ablate":"Ablar")},{value:'-1',label:'−1'},{value:'0',label:'0'},{value:'0.5',label:'0.5'},{value:'1',label:'1'},{value:'2',label:'2'}]}/>} readouts={<><Readout label={en?"BLUE rejection":"Rechazo de BLUE"} value={pct(blue)}/><Readout label={en?"RED rejection":"Rechazo de RED"} value={pct(red)}/><Readout label={en?"Copy accuracy":"Acierto de copia"} value={pct(other)}/></>}>
 <div style={{padding:'1rem'}}>{[[(en?"BLUE rejected":"BLUE rechazado"),blue],[(en?"RED rejected":"RED rechazado"),red],[(en?"Correct copy":"Copia correcta"),other]].map(([label,value])=><div key={label as string} style={{display:'grid',gridTemplateColumns:'8rem minmax(0,1fr) 5rem',gap:'.5rem',alignItems:'center',marginBottom:'.6rem'}}><span>{label}</span><div style={{height:'.8rem',background:'var(--surface-2)'}}><div style={{width:`${100*(value as number)}%`,height:'100%',background:'var(--viz-1)'}}/></div><span style={{whiteSpace:'nowrap'}}>{pct(value as number)}</span></div>)}</div>
 </Widget>;
}
