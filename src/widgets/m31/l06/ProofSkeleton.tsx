import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Readout } from '@/widgets/kit';
const pieces=['Diagonalizar A simétrica positiva','Expandir la condición inicial en autovectores','Obtener recurrencia cᵢ(t+1) = (1−ηλᵢ)cᵢ(t)','Exigir |1−ηλᵢ| < 1 en todas las componentes','Comprobar igualdad y valores fuera del intervalo'];
export default function ProofSkeleton({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;
const [used,setUsed]=useState<number[]>([]),[message,setMessage]=useState('');function choose(i:number){if(i===used.length){setUsed([...used,i]);setMessage(tr("Paso añadido."))}else setMessage(tr("Falta establecer una dependencia anterior."))}return <Widget locale={locale} layout="bottom" hint={tr("Ordena el argumento para convergencia desde cualquier inicialización de una cuadrática definida positiva.")} onReset={()=>{setUsed([]);setMessage('')}} controls={<Readout label={tr("Pasos en orden")} value={`${used.length} / 5`}/>}><div style={{display:'grid',gap:'.5rem'}}>{[2,4,0,3,1].map(i=><button type="button" key={i} disabled={used.includes(i)} onClick={()=>choose(i)}>{tr(pieces[i])}</button>)}</div><p aria-live="polite">{message}</p><ol>{used.map(i=><li key={i}>{tr(pieces[i])}</li>)}</ol><p>{""}{tr("En η = 2/λmax la componente máxima cambia de signo sin desaparecer; fuera del intervalo puede crecer. La afirmación exige convergencia desde cualquier punto inicial.")}{""}</p></Widget>}
