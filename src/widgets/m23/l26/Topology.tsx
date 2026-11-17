import {useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';

export default function Topology(){
 const [top,setTop]=useState('estrella'),[n,setN]=useState('3'),[p,setP]=useState('0.8'),[shock,setShock]=useState('0.1'),[detect,setDetect]=useState('0.7');
 const [roles,setRoles]=useState(['trabajador','trabajador','revisor','trabajador','revisor']);
 const active=roles.slice(0,Number(n)),workers=active.filter(x=>x==='trabajador').length,reviews=active.length-workers;
 const base=workers?Math.pow(Number(p),workers):0,repair=(1-Math.pow(1-Number(detect),reviews))*.8;
 const success=workers?(1-Number(shock))*(base+(1-base)*repair):0,calls=1+active.length;
 const critical=workers?(top==='estrella'?2+reviews:1+workers+reviews):1+reviews;
 const reset=()=>{setTop('estrella');setN('3');setP('0.8');setShock('0.1');setDetect('0.7');setRoles(['trabajador','trabajador','revisor','trabajador','revisor']);};
 return <Widget layout="bottom" hint="Modelo de juguete: costes iguales por llamada; no son mediciones de modelos." onReset={reset}
 controls={<><Select label="Canales" value={top} onChange={setTop} options={[{value:'estrella',label:'Ramas paralelas'},{value:'cadena',label:'Cadena'}]}/><Select label="Agentes" value={n} onChange={setN} options={['2','3','4','5'].map(v=>({value:v,label:v}))}/><Select label="Acierto de cada trabajador" value={p} onChange={setP} options={['0.6','0.7','0.8','0.9'].map(v=>({value:v,label:v}))}/><Select label="Fallo común" value={shock} onChange={setShock} options={['0','0.1','0.2','0.3'].map(v=>({value:v,label:v}))}/><Select label="Detección por revisor" value={detect} onChange={setDetect} options={['0','0.3','0.7','1'].map(v=>({value:v,label:v}))}/>{active.map((role,i)=><Select key={i} label={'Rol del agente '+(i+1)} value={role} onChange={v=>setRoles(prev=>prev.map((x,j)=>j===i?v:x))} options={[{value:'trabajador',label:'Trabajador'},{value:'revisor',label:'Revisor'}]}/>)}</>}
 readouts={<><Readout label="Éxito supuesto" value={`${num(100*success,1)} %`}/><Readout label="Tokens relativos" value={String(calls)}/><Readout label="Pasos críticos" value={String(critical)}/></>}>
 <div style={{padding:'1rem',color:'var(--ink)'}}><p><strong>Canales:</strong> coordinador → {workers?`${workers} trabajador${workers===1?'':'es'} ${top==='estrella'?'en paralelo':'en cadena'}`:'ningún trabajador'}{reviews?` → ${reviews} revisor${reviews===1?'':'es'} en secuencia`:''} → resultado.</p>
 <div tabIndex={0} aria-label="Grafo de agentes y canales; desplaza horizontalmente" style={{display:'flex',alignItems:'center',gap:8,overflowX:'auto',padding:'0.5rem 0'}}><span>Coordinador</span><span aria-hidden="true">→</span><div style={{display:top==='estrella'?'grid':'flex',gap:6}}>{active.map((role,i)=>role==='trabajador'&&<span key={i} style={{whiteSpace:'nowrap',padding:'0.4rem',border:'1px solid var(--border)',borderRadius:6}}>{i+1}: trabajador</span>)}</div>{active.map((role,i)=>role==='revisor'&&<span key={i} style={{whiteSpace:'nowrap',padding:'0.4rem',border:'1px solid var(--border)',borderRadius:6}}>→ {i+1}: revisor</span>)}<span aria-hidden="true">→</span><span>Resultado</span></div>
 <p>Sin fallo común, todos los trabajadores deben acertar: la probabilidad base es p elevada al número de trabajadores. Si hay error, cada revisor tiene probabilidad d independiente de detectarlo y la corrección tiene éxito con probabilidad 0,8. Un shock común invalida el resultado con probabilidad ρ. Sin trabajadores no hay solución inicial. Las llamadas cuentan una unidad de tokens cada una; las ramas solo se solapan en la topología paralela. Los valores ilustran supuestos, no una estimación empírica ni una correlación de Pearson.</p></div>
 </Widget>;
}
