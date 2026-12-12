import { useMemo, useState } from 'react';
import { Widget, Slider, LineChart, Readout, num, rng } from '@/widgets/kit';
import { campaign } from './campaignData';

function prepare() {
  const random=rng(271828), ks=[1,2,4,8,16,32,64], trials=20;
  return ks.map(k=>{
    let cover=0,vote=0,weighted=0;
    const countsCorrect=Array(k+1).fill(0) as number[];
    for(const paths of campaign) for(let t=0;t<trials;t++){
      const order=paths.map((_,i)=>i);
      for(let i=0;i<k;i++){const j=random.int(i,order.length-1);[order[i],order[j]]=[order[j],order[i]];}
      const chosen=order.slice(0,k).map(i=>paths[i]);
      const correct=chosen.filter(p=>p[0]===0).length;
      countsCorrect[correct]++;
      if(correct) cover++;
      const counts=new Map<number,number>(), weights=new Map<number,number>();
      for(const [answer,logp] of chosen){counts.set(answer,(counts.get(answer)??0)+1);weights.set(answer,(weights.get(answer)??0)+Math.exp(logp));}
      const pick=(map:Map<number,number>)=>{const max=Math.max(...map.values());const options=Array.from(map).filter(([,v])=>Math.abs(v-max)<1e-12).map(([a])=>a);return options[random.int(0,options.length-1)];};
      if(pick(counts)===0) vote++;
      if(pick(weights)===0) weighted++;
    }
    const total=campaign.length*trials;
    return {k,cover:cover/total,vote:vote/total,weighted:weighted/total,countsCorrect,total};
  });
}

function binomial(n:number,p:number){
  const mass=Array(n+1).fill(0) as number[];mass[0]=1;
  for(let i=1;i<=n;i++){for(let j=i;j>=1;j--)mass[j]=mass[j]*(1-p)+mass[j-1]*p;mass[0]*=1-p;}
  return mass;
}
function verifier(k:number,c:number,sensitivity:number,specificity:number){
  const good=binomial(c,sensitivity),bad=binomial(k-c,1-specificity);
  let result=good[0]*bad[0]*c/k;
  for(let a=0;a<=c;a++)for(let b=0;b<=k-c;b++)if(a+b>0)result+=good[a]*bad[b]*a/(a+b);
  return result;
}

export default function Selection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [sensitivity,setSensitivity]=useState(0.8),[specificity,setSpecificity]=useState(0.8);
  const base=useMemo(prepare,[]);
  const curves=useMemo(()=>[
    {name:(en ? 'Coverage' : 'Cobertura'),points:base.map(r=>[r.k,r.cover] as [number,number]),color:'var(--viz-1)'},
    {name:(en ? 'Vote' : 'Voto'),points:base.map(r=>[r.k,r.vote] as [number,number]),color:'var(--viz-2)'},
    {name:(en ? 'Weighted vote' : 'Voto ponderado'),points:base.map(r=>[r.k,r.weighted] as [number,number]),color:'var(--viz-3)'},
    {name:(en ? 'Simulated verifier' : 'Verificador simulado'),points:base.map(r=>[r.k,r.countsCorrect.reduce((sum,count,c)=>sum+(count?count*verifier(r.k,c,sensitivity,specificity):0),0)/r.total] as [number,number]),color:'var(--viz-4)'}
  ],[base,sensitivity,specificity,en]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Twenty subsets per problem; the verifier curve exactly averages its simulated independent decisions with access to the label. It does not predict real verifier performance." : "Veinte subconjuntos por problema; la curva del verificador promedia exactamente sus decisiones independientes simuladas con acceso a la etiqueta. No predice el rendimiento de un verificador real."} onReset={()=>{setSensitivity(0.8);setSpecificity(0.8);}}
    controls={<><Slider label={en ? "Simulated sensitivity" : "Sensibilidad simulada"} value={sensitivity} min={0} max={1} step={0.05} onChange={setSensitivity} /><Slider label={en ? "Simulated specificity" : "Especificidad simulada"} value={specificity} min={0} max={1} step={0.05} onChange={setSpecificity} /></>}
    readouts={<><Readout label={en ? "Coverage, k=64" : "Cobertura, k=64"} value={num(curves[0].points[6][1],2)} /><Readout label={en ? "Simulated selection, k=64" : "Selección simulada, k=64"} value={num(curves[3].points[6][1],2)} /></>}>
    <LineChart series={curves} x={{label:(en ? 'k (logarithmic scale)' : 'k (escala logarítmica)'),domain:[1,64],log:true}} y={{label:(en ? 'Mean over problems' : 'Media sobre problemas'),domain:[0,1]}} />
    <div style={{ overflowX: 'auto', marginTop: '0.75rem' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 'var(--text-sm)' }}>
        <caption>{en ? 'Values for each curve' : 'Valores de cada curva'}</caption>
        <thead><tr><th scope="col">k</th>{curves.map(curve => <th scope="col" key={curve.name}>{curve.name}</th>)}</tr></thead>
        <tbody>{base.map((row, i) => <tr key={row.k}><th scope="row">{row.k}</th>{curves.map(curve => <td key={curve.name} style={{ textAlign: 'center' }}>{num(curve.points[i][1], 3)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </Widget>;
}
