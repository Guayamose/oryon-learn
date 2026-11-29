import ToolReviewEnglish from './ToolReview.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Segmented,Readout} from '@/widgets/kit';

function ToolReviewSpanish(){
  const [version,setVersion]=useState('fijada'),[permission,setPermission]=useState('limitado');
  const changed=version==='cambiada', broad=permission==='amplio';
  return <Widget layout="bottom" hint="Las descripciones son datos no confiables. Un cambio de versión requiere revisión; los permisos se comprueban fuera del modelo." onReset={()=>{setVersion('fijada');setPermission('limitado');}}
    controls={<><Segmented label="Versión de herramienta" value={version} onChange={setVersion} options={[{value:'fijada',label:'Revisada'},{value:'cambiada',label:'Cambiada'}]}/><Segmented label="Permisos" value={permission} onChange={setPermission} options={[{value:'limitado',label:'Limitados'},{value:'amplio',label:'Amplios'}]}/></>}
    readouts={<><Readout label="Autorización de versión" value={changed?'Revisión pendiente':'Revisada'}/><Readout label="Superficie de permisos" value={broad?'Más amplia':'Acotada'}/></>}>
    <div style={{padding:'1rem',background:'var(--surface-2)',borderRadius:8,color:'var(--ink)'}}><p>Descripción recibida → dato no confiable</p><p>Registro de versión → {changed?'cambio detectado':'coincide con versión revisada'}</p><p>Control de permisos → {broad?'requiere reducir capacidades':'solo operaciones autorizadas'}</p><p>La decisión final corresponde a la política, no a la descripción.</p></div>
  </Widget>;
}


export default function ToolReview({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ToolReviewEnglish /> : <ToolReviewSpanish />;
}
