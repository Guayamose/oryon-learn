import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';
export default function PrismaFlow() {
 const [recent,setRecent]=useState(false),[code,setCode]=useState(false);
 const records=Array.from({length:250},(_,i)=>({recent:i%4!==0,code:i%3!==0,retrievable:i%17!==0,eligible:i%5!==0}));
 const screened=records.filter(r=>(!recent||r.recent)&&(!code||r.code));const retrieved=screened.filter(r=>r.retrievable);const included=retrieved.filter(r=>r.eligible);
 const steps=[['Identificados',300],['Duplicados retirados',50],['Cribados por título y resumen',250],['Excluidos en cribado',250-screened.length],['Buscados a texto completo',screened.length],['No recuperados',screened.length-retrieved.length],['Evaluados a texto completo',retrieved.length],['Excluidos tras evaluación',retrieved.length-included.length],['Incluidos',included.length]] as const;
 return <Widget layout="bottom" hint="Ejemplo sintético de 300 registros; activa criterios para rehacer las cuentas. No es una revisión real." onReset={()=>{setRecent(false);setCode(false);}}
 controls={<><Toggle label="Solo registros recientes (simulado)" checked={recent} onChange={setRecent}/><Toggle label="Exigir código disponible (simulado)" checked={code} onChange={setCode}/></>}
 readouts={<><Readout label="Incluidos" value={String(included.length)}/><Readout label="Excluidos en cribado" value={String(250-screened.length)}/></>}>
 <ol style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:'.6rem',paddingLeft:'1.5rem'}}>{steps.map(([label,n])=><li key={label} style={{border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'.6rem'}}>{label}<br/><strong>{n}</strong></li>)}</ol>
 <p>Las cuentas conservan registros en cada transición: 300 − 50 = 250; cribados = excluidos + buscados; buscados = no recuperados + evaluados; evaluados = excluidos + incluidos. El diagrama es una versión reducida: PRISMA pide además procedencia y motivos completos.</p>
 </Widget>;
}
