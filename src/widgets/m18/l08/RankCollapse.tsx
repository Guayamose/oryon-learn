import type { Locale } from '@/lib/i18n';
import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, LineChart, rng, num } from '@/widgets/kit';

/** Atención sintética: error Frobenius relativo de la mejor aproximación de rango uno. */
export default function RankCollapse({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [depth,setDepth]=useState(12);const [scale,setScale]=useState(0.7);const [residual,setResidual]=useState(false);const [mlp,setMlp]=useState(false);
  const points=useMemo(()=>{
    const random=rng(43);const n=6,d=4;
    let x=Array.from({length:n},()=>Array.from({length:d},()=>random.normal()));
    const ratio=(a:number[][])=>{
      const gram=Array.from({length:d},(_,i)=>Array.from({length:d},(_,j)=>a.reduce((s,row)=>s+row[i]*row[j],0)));
      let v=[1,0.7,0.4,0.2];for(let k=0;k<30;k++){const z=gram.map(row=>row.reduce((s,q,j)=>s+q*v[j],0));const norm=Math.hypot(...z)||1;v=z.map(q=>q/norm);}
      const largest=v.reduce((s,q,i)=>s+q*gram[i].reduce((a,b,j)=>a+b*v[j],0),0);
      const total=gram.reduce((s,row,i)=>s+row[i],0);return total<1e-20?0:Math.sqrt(Math.max(0,1-largest/total));
    };
    const result:[[number,number]]=[[0,ratio(x)]];
    for(let layer=1;layer<=depth;layer++){
      const wq=Array.from({length:d},()=>Array.from({length:d},()=>random.normal(0,scale/Math.sqrt(d))));
      const wk=Array.from({length:d},()=>Array.from({length:d},()=>random.normal(0,scale/Math.sqrt(d))));
      const project=(row:number[],w:number[][])=>row.map((_,j)=>row.reduce((s,v,k)=>s+v*w[k][j],0));
      const q=x.map(row=>project(row,wq)),k=x.map(row=>project(row,wk));
      const next=q.map((row,i)=>{const s=k.map(kk=>row.reduce((sum,v,j)=>sum+v*kk[j],0)/Math.sqrt(d));const mx=Math.max(...s),p=s.map(v=>Math.exp(v-mx));const sum=p.reduce((a,b)=>a+b,0);return Array.from({length:d},(_,j)=>p.reduce((a,v,r)=>a+v*x[r][j],0)/sum+(residual?x[i][j]:0));});
      x=next.map(row=>mlp?row.map(v=>v+0.2*Math.tanh(v)):row);
      result.push([layer,ratio(x)]);
    }
    return result;
  },[depth,scale,residual,mlp]);
  return <Widget locale={locale} layout="bottom" hint={tr("Sin residual ni MLP, las filas se mezclan. El error mide distancia a rango uno, no una garantía para todas las arquitecturas.", "Without residuals or an MLP, rows mix. Error measures distance to rank one and is not a guarantee for every architecture.")} onReset={()=>{setDepth(12);setScale(0.7);setResidual(false);setMlp(false);}}
    controls={<><Slider label={tr("Profundidad", "Depth")} min={1} max={24} step={1} value={depth} onChange={setDepth}/><Slider label={tr("Escala de Q y K", "Q and K scale")} min={0.2} max={1.4} step={0.1} value={scale} onChange={setScale}/><Toggle label={tr("Con residual", "With residual")} checked={residual} onChange={setResidual}/><Toggle label={tr("Con MLP de juguete", "With toy MLP")} checked={mlp} onChange={setMlp}/></>}
    readouts={<Readout label={tr("Error relativo de rango uno", "Relative rank-one error")} value={num(points[points.length-1][1],5)}/> }>
    <LineChart series={[{name:tr("Error relativo", "Relative error"),points,color:'var(--viz-1)'}]} x={{label:tr("Capa", "Layer")}} y={{label:tr("Error relativo", "Relative error"),domain:[0,1]}} height={260}/>
  </Widget>;
}
