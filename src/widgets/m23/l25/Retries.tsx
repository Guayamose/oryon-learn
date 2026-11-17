import {useMemo,useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

function simulate(retry:boolean,timeout:boolean,idempotent:boolean){
  let seed=25,duplicates=0,lost=0,unconfirmed=0,totalAttempts=0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let request=0;request<1000;request++){
    let orders=0,confirmed=false;
    for(let attempt=0;attempt<(retry?3:1);attempt++){
      totalAttempts++;const r=random();
      if(r<.10)continue; // fallo antes de crear
      if(!idempotent||orders===0)orders++;
      const late=r<.25;
      if(!timeout||!late){confirmed=true;break;}
    }
    if(orders===0)lost++;
    duplicates+=Math.max(0,orders-1);
    if(!confirmed)unconfirmed++;
  }
  return {duplicates,lost,unconfirmed,totalAttempts};
}
/** Simulación reproducible; el efecto y la clave se suponen atómicos. */
export default function Retries(){
  const [retry,setRetry]=useState('si'),[timeout,setTimeout]=useState('si'),[idem,setIdem]=useState('si');
  const result=useMemo(()=>simulate(retry==='si',timeout==='si',idem==='si'),[retry,timeout,idem]);
  return <Widget layout="bottom" hint="Simulación con semilla fija; no son tasas de un proveedor real. Sin confirmación no implica que el pedido no exista." onReset={()=>{setRetry('si');setTimeout('si');setIdem('si');}}
    controls={<><Segmented label="Reintentos" value={retry} onChange={setRetry} options={[{value:'si',label:'Sí'},{value:'no',label:'No'}]}/><Segmented label="Timeout" value={timeout} onChange={setTimeout} options={[{value:'si',label:'Sí'},{value:'no',label:'No'}]}/><Segmented label="Clave idempotente" value={idem} onChange={setIdem} options={[{value:'si',label:'Sí'},{value:'no',label:'No'}]}/></>}
    readouts={<><Readout label="Duplicados" value={String(result.duplicates)}/><Readout label="Sin pedido" value={String(result.lost)}/><Readout label="Sin confirmación" value={String(result.unconfirmed)}/><Readout label="Intentos" value={String(result.totalAttempts)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>Mil solicitudes independientes; en cada intento, el modelo simulado asigna 10 % a fallo antes de crear, 15 % a creación con respuesta tardía y 75 % a creación con respuesta a tiempo. Se permiten hasta tres intentos si activas reintentos. Las políticas consumen distinto número de sorteos; sus resultados no son ensayos emparejados.</p><p>La clave solo evita duplicados si el servicio registra la clave y el efecto de forma atómica. El timeout puede ocultar un éxito; reintentar sin esa garantía puede crear otro pedido.</p></div>
  </Widget>;
}
