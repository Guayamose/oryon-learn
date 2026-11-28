import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Toggle, Readout } from '@/widgets/kit';
export default function PrismaFlow({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 const [recent,setRecent]=useState(false),[code,setCode]=useState(false);
 const records=Array.from({length:250},(_,i)=>({recent:i%4!==0,code:i%3!==0,retrievable:i%17!==0,eligible:i%5!==0}));
 const screened=records.filter(r=>(!recent||r.recent)&&(!code||r.code));const retrieved=screened.filter(r=>r.retrievable);const included=retrieved.filter(r=>r.eligible);
 const steps=[[tr("Identificados"),300],[tr("Duplicados retirados"),50],[tr("Cribados por título y resumen"),250],[tr("Excluidos en cribado"),250-screened.length],[tr("Buscados a texto completo"),screened.length],[tr("No recuperados"),screened.length-retrieved.length],[tr("Evaluados a texto completo"),retrieved.length],[tr("Excluidos tras evaluación"),retrieved.length-included.length],[tr("Incluidos"),included.length]] as const;
 return <Widget locale={locale} layout="bottom" hint={tr("Ejemplo sintético de 300 registros; activa criterios para rehacer las cuentas. No es una revisión real.")} onReset={()=>{setRecent(false);setCode(false);}}
 controls={<><Toggle label={tr("Solo registros recientes (simulado)")} checked={recent} onChange={setRecent}/><Toggle label={tr("Exigir código disponible (simulado)")} checked={code} onChange={setCode}/></>}
 readouts={<><Readout label={tr("Incluidos")} value={String(included.length)}/><Readout label={tr("Excluidos en cribado")} value={String(250-screened.length)}/></>}>
 <ol style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:'.6rem',paddingLeft:'1.5rem'}}>{steps.map(([label,n])=><li key={label} style={{border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'.6rem'}}>{label}<br/><strong>{n}</strong></li>)}</ol>
 <p>{""}{tr("Las cuentas conservan registros en cada transición: 300 − 50 = 250; cribados = excluidos + buscados; buscados = no recuperados + evaluados; evaluados = excluidos + incluidos. El diagrama es una versión reducida: PRISMA pide además procedencia y motivos completos.")}{""}</p>
 </Widget>;
}
