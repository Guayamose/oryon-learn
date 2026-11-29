import ReconstructionEnglish from './Reconstruction.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Select,Readout,pct} from '@/widgets/kit';
import data from './reconstruction-data.json';
/** Una matriz, una base y un vector de ruido artificiales con semilla fija. */
function ReconstructionSpanish(){
 const [m,setM]=useState('128'),[s,setS]=useState('2');const row=data.rows.find(x=>x.queries===Number(m)&&x.sigma===Number(s))??data.rows[0];
 return <Widget layout="bottom" hint="Una sola base y una sola realización de ruido; no establece un umbral universal de protección." onReset={()=>{setM('128');setS('2');}}
  controls={<><Select label="Consultas" value={m} onChange={setM} options={['32','64','128','256'].map(value=>({value,label:value}))}/><Select label="Desviación del ruido" value={s} onChange={setS} options={['0','0.5','2','4','8'].map(value=>({value,label:value}))}/></>}
  readouts={<Readout label="Bits reconstruidos correctamente" value={pct(row.accuracy)}/>}>
  <div style={{padding:'1rem',display:'grid',gap:'.6rem'}}><div>32 bits sintéticos y sumas de subconjuntos; mínimos cuadrados sin restricciones, seguidos de un corte en 0,5. Cada celda muestra el bit verdadero arriba y la reconstrucción abajo.</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:'.3rem'}}>{data.bits.map((bit,i)=><div key={i} style={{border:'1px solid var(--line)',borderRadius:3,padding:'.3rem',textAlign:'center',background:bit===row.reconstructed[i]?'var(--surface-2)':'var(--viz-4)',color:bit===row.reconstructed[i]?'var(--ink)':'#111'}}>{bit}<br/>{row.reconstructed[i]}</div>)}</div>
   <div>Las casillas ámbar son errores. Al aumentar el ruido o el número de consultas, los resultados pueden variar de forma no monótona en una realización concreta.</div></div>
 </Widget>;
}


export default function Reconstruction({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <ReconstructionEnglish /> : <ReconstructionSpanish />;
}
