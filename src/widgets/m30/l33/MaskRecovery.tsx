import MaskRecoveryEnglish from './MaskRecovery.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout} from '@/widgets/kit';
const q=101,u=[3,8,15,20],m=[[0,23,45,67],[0,0,11,31],[0,0,0,41],[0,0,0,0]],slopes=[7,13,19];
const mod=(x:number)=>((x%q)+q)%q;
const messages=u.map((value,i)=>mod(value+m[i].slice(i+1).reduce((a,b)=>a+b,0)-m.slice(0,i).reduce((a,row)=>a+row[i],0)));
function MaskRecoverySpanish(){
 const [drop,setDrop]=useState('none'),lost=drop==='0',active=lost?[1,2,3]:[0,1,2,3];
 const masks=slopes.map((a,j)=>{const s=m[0][j+1],share1=mod(s+a),share2=mod(s+2*a);return mod(2*share1-share2)});
 const masked=mod(active.reduce((sum,i)=>sum+messages[i],0)),correction=lost?mod(masks.reduce((a,b)=>a+b,0)):0;
 const total=mod(masked+correction),original=mod(active.reduce((sum,i)=>sum+u[i],0));
 return <Widget layout="bottom" hint="Ejemplo algebraico con máscaras y comparticiones fijas, no protocolo criptográfico seguro." onReset={()=>setDrop('none')}
  controls={<Select label="Abandono antes del envío" value={drop} onChange={setDrop} options={[{value:'none',label:'Ninguno'},{value:'0',label:'Cliente 0'}]}/>}
  readouts={<><Readout label="Suma recibida" value={String(masked)}/><Readout label="Corrección" value={String(correction)}/><Readout label="Suma recuperada" value={String(total)}/><Readout label="Suma de supervivientes" value={String(original)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'.5rem'}}><div>Actualizaciones y máscaras de juguete en Z₁₀₁. Cada pareja usa una máscara con signos opuestos. Mensajes enmascarados por cliente: {messages.join(', ')}; {lost?'el cliente 0 no envía':'todos envían'}.</div>
   <div>{lost?`Las máscaras de las parejas de 0 se recuperan como ${masks.join(', ')} a partir de dos valores de un polinomio lineal por máscara. La corrección elimina las máscaras que quedaron sin contraparte.`:'Con todos presentes, las máscaras se cancelan sin reconstrucción.'}</div>
   <div>Las comparticiones y máscaras aquí son deterministas y públicas para poder comprobar la aritmética. Un sistema real necesita establecimiento de secretos, umbrales y autenticación; esta figura no proporciona esas propiedades.</div></div>
 </Widget>;
}


export default function MaskRecovery({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <MaskRecoveryEnglish /> : <MaskRecoverySpanish />;
}
