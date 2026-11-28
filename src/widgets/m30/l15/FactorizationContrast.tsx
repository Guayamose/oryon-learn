import { useState } from 'react';
import { Widget, Segmented, Readout, num, pct, r2 } from '@/widgets/kit';
import data from './circuit-data.json';

// Conteos reproducidos por la celda «Contar contextos» con el corpus y hash declarados.
const COUNTS = {o: {space:15301, e:318, total:52548}, h: {space:4, e:35308, total:44601}};
type Dest = keyof typeof COUNTS;

/** Compara preferencias empíricas con el orden fijo de un camino OV por origen. */
export default function FactorizationContrast({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [dest,setDest] = useState<Dest>('o');
  const [head,setHead] = useState('1');
  const c=COUNTS[dest], ov=data.heads[Number(head)].ov;
  const coefficients=[ov[0][0], ov[101-32][0]];
  const counts=[c.space,c.e];
  return <Widget layout="bottom" hint={en ? "Change the destination: frequencies change, but OV coefficients for the same source do not. Change the head too." : "Cambia el destino: las frecuencias cambian, pero los coeficientes OV del mismo origen no. Cambia también la cabeza."} onReset={()=>{setDest('o');setHead('1');}}
    controls={<><Segmented label={en ? "Destination, two positions after the space" : "Destino, dos posiciones después del espacio"} value={dest} onChange={setDest} options={[{value:'o',label:'o'},{value:'h',label:'h'}]}/><Segmented label={en ? "Head" : "Cabeza"} value={head} onChange={setHead} options={data.heads.map((_,i)=>({value:String(i),label:String(i+1)}))}/></>}
    readouts={<><Readout label={en ? "Printable windows with this context" : "Ventanas imprimibles con este contexto"} value={String(c.total)}/><Readout label={en ? "OV(e) − OV(space) per unit of attention" : "OV(e) − OV(espacio) por unidad de atención"} value={num(coefficients[1]-coefficients[0],3)}/></>}>
    <div style={{padding:'1rem',display:'grid',gap:'0.7rem'}}>
      <div style={{color:'var(--ink-2)'}}>{en ? 'Observed training distribution: two possible outputs' : 'Distribución observada en entrenamiento: dos de las posibles salidas'}</div>
      {(en ? ['space','e'] : ['espacio','e']).map((label,i)=><div key={label} style={{display:'grid',gridTemplateColumns:'5rem minmax(0,1fr) 8rem',alignItems:'center',gap:'0.5rem'}}><span>{label}</span><div style={{height:'0.8rem',background:'var(--surface-2)'}}><div style={{height:'100%',width:`${r2(100*counts[i]/c.total)}%`,background:'var(--viz-1)'}}/></div><span>{counts[i]} · {pct(counts[i]/c.total)}</span></div>)}
      <div style={{color:'var(--ink-2)'}}>{en ? 'OV coefficients from space: space' : 'Coeficientes OV desde el espacio: espacio'} {num(coefficients[0],3)}; e {num(coefficients[1],3)}. {en ? 'Positive attention multiplies both by the same factor.' : 'La atención positiva multiplica ambos por el mismo factor.'}</div>
    </div>
  </Widget>;
}
