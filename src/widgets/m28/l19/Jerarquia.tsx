import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num, useWidth, r2 } from '@/widgets/kit';
import { covariance, hrp } from './lib';

/** Orden de bloques y bisección HRP para una correlación con dos grupos conocidos. */
export default function Jerarquia({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [paso,setPaso]=useState(0),[rho,setRho]=useState(.7),[grupo,setGrupo]=useState<'ab'|'ac'>('ab');
  const [ref,width]=useWidth<HTMLDivElement>();
  const vols=[.08,.12,.16,.2,.3], grouped=grupo==='ab'?[0,1,2,3,4]:[0,2,1,3,4];
  const local=covariance(grouped.map(i=>vols[i]),rho),inverse=vols.map((_,i)=>grouped.indexOf(i));
  const m=vols.map((_,i)=>vols.map((_,j)=>local[inverse[i]][inverse[j]]));
  const w=Array<number>(5).fill(0);hrp(local).forEach((v,i)=>w[grouped[i]]=v);
  const order=paso===0?(grupo==='ab'?[0,2,1,3,4]:[0,1,2,3,4]):grouped, names=['A','B','C','D','E'];
  const nombres=grouped.map(i=>names[i]);
  const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)'];
  return <Widget locale={locale} layout="bottom" hint={en ? "Step through the sequence and change the groups and their intensity. At zero intensity, ties admit multiple trees." : "Avanza los pasos y cambia los grupos y su intensidad. Con intensidad cero, todos los empates admiten varios árboles."} onReset={()=>{setPaso(0);setRho(.7);setGrupo('ab')}}
    controls={<><Slider label={en ? "Step" : "Paso"} value={paso} min={0} max={3} step={1} onChange={setPaso} /><Segmented label={en ? "First group" : "Primer grupo"} value={grupo} onChange={setGrupo} options={[{value:'ab',label:(en ? "A and B" : "A y B")},{value:'ac',label:(en ? "A and C" : "A y C")}]} /><Slider label={en ? "Block intensity" : "Intensidad de bloques"} value={rho} min={0} max={1} step={.05} onChange={setRho} format={v=>num(v,2)} /></>}
    readouts={paso>=3?<Readout label={en ? "HRP weights A through E (%)" : "Pesos HRP A a E (%)"} value={w.map(v=>num(100*v,1)).join(' / ')} />:undefined}>
    <p>{paso===0?(en ? "Matrix in shuffled order." : "Matriz en orden mezclado."):paso===1?(en ? `Groups ${nombres.slice(0,2).join('-')} and ${nombres.slice(2).join('-')} in order, using single linkage with one way to break ties.` : `Orden por grupos ${nombres.slice(0,2).join('-')} y ${nombres.slice(2).join('-')}: enlace simple con un desempate posible.`):paso===2?(en ? "Bisect the two groups and assign each an inverse-variance share." : "Bisección de los dos grupos; cada uno recibe una fracción inversa a su varianza."):(en ? "Repeat bisection within each group until you reach individual assets." : "Se repite la bisección en cada grupo hasta llegar a los activos.")}</p>
    {paso>=1&&<div ref={ref}><svg width={width} height={158} role="img" aria-label={en ? `Tree diagram. ${nombres.slice(0,2).join(' and ')} form one group. ${nombres.slice(2).join(', ')} form the other.` : `Árbol esquemático: ${nombres.slice(0,2).join(' y ')} forman un grupo; ${nombres.slice(2).join(', ')} forman otro.`}>
      {(()=>{const x=nombres.map((_,i)=>width*(.1+.2*i)),ab=(x[0]+x[1])/2,de=(x[3]+x[4])/2,cde=(x[2]+de)/2;
        const lines:[[number,number],[number,number]][]=[[[x[0],125],[x[0],90]],[[x[1],125],[x[1],90]],[[x[0],90],[x[1],90]],[[x[2],125],[x[2],90]],[[x[3],125],[x[3],90]],[[x[4],125],[x[4],90]],[[x[2],90],[x[4],90]],[[ab,90],[ab,40]],[[cde,90],[cde,40]],[[ab,40],[cde,40]]];
        return <>{lines.map(([a,b],i)=><line key={i} x1={r2(a[0])} y1={a[1]} x2={r2(b[0])} y2={b[1]} stroke="var(--ink-2)" strokeWidth={2} />)}{x.map((v,i)=><text key={i} x={r2(v)} y={146} textAnchor="middle" fill="var(--ink)" fontSize="12">{nombres[i]}</text>)}</>})()}
    </svg></div>}
    <div role="img" aria-label={`${en ? 'Correlation matrix ordered' : 'Matriz de correlaciones en orden'} ${order.map(i=>names[i]).join(', ')}`} style={{display:'grid',gridTemplateColumns:'repeat(6, minmax(0, 1fr))',gap:3,maxWidth:420,margin:'1rem auto',textAlign:'center',fontSize:'var(--text-xs)'}}>
      <span />{order.map(i=><strong key={`h${i}`}>{names[i]}</strong>)}
      {order.flatMap(i=>[<strong key={`r${i}`}>{names[i]}</strong>,...order.map(j=>{const c=m[i][j]/(vols[i]*vols[j]);return <span key={`${i}-${j}`} style={{background:`color-mix(in srgb, var(--viz-1) ${Math.round(c*55)}%, var(--viz-surface))`,padding:'0.5rem 0',color:'var(--ink)'}}>{num(c,2)}</span>})])}
    </div>
    {paso>=3&&<div style={{display:'flex',height:20,borderRadius:4,overflow:'hidden'}}>{w.map((v,i)=><div key={i} title={`${names[i]}: ${num(v*100,1)} %`} style={{width:`${100*v}%`,background:colors[i]}} />)}</div>}
  </Widget>;
}
