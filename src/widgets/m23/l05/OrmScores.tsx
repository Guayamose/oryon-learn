import {useMemo,useState} from 'react';
import {Widget,Slider,Segmented,LineChart,Readout,num,r2} from '@/widgets/kit';
import {ormScores,ormSummary} from './ormData';

// Las etiquetas -1 no son conocidas por el extractor y se excluyen de ROC.
function statistics(){
  const known=ormScores.filter(r=>r[1]>=0), pos=known.filter(r=>r[1]===1), neg=known.filter(r=>r[1]===0);
  const bins=Array.from({length:20},()=>({p:0,n:0}));
  for(const [score,label] of known){const b=bins[Math.min(19,Math.floor(score*20))]; if(label===1)b.p++;else b.n++;}
  const roc:[number,number][]=[[0,0]];
  for(let i=100;i>=0;i--){const t=i/100;roc.push([neg.filter(r=>r[0]>=t).length/neg.length,pos.filter(r=>r[0]>=t).length/pos.length]);}
  const auc=roc.slice(1).reduce((sum,p,i)=>sum+(p[0]-roc[i][0])*(p[1]+roc[i][1])/2,0);
  return {known,pos,neg,bins,roc,auc};
}
export default function OrmScores({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [threshold,setThreshold]=useState(.82),[mode,setMode]=useState('hist');
  const {known,pos,neg,bins,roc,auc}=useMemo(statistics,[]);
  const tpr=pos.filter(r=>r[0]>=threshold).length/pos.length;
  const fpr=neg.filter(r=>r[0]>=threshold).length/neg.length;
  const ymax=Math.max(1,...bins.flatMap(b=>[b.p,b.n]));
  const x=(v:number)=>r2(45+v*275), y=(v:number)=>r2(210-v/ymax*175);
  const curves=ormSummary.map(s=>({name:en ? ({ Voto: "Vote", "Mejor ORM": "Best ORM", "Voto ponderado ORM": "ORM-weighted vote" } as Record<string,string>)[s.name] : s.name,points:s.points.map(p=>[p[0],p[1]] as [number,number]),color:s.color}));
  return <Widget locale={locale} layout="bottom" hint={en ? "Labels come from automatic extraction; unextracted answers are excluded from ROC. The threshold changes the readout only, not the previously measured selection curves." : "Las etiquetas se obtienen por extracción automática; se excluyen de ROC las respuestas sin extracción. El umbral solo modifica la lectura, no las curvas de selección ya medidas."} onReset={()=>{setThreshold(.82);setMode('hist');}}
    controls={<><Slider label={en ? "Threshold" : "Umbral"} min={0} max={1} step={.01} value={threshold} onChange={setThreshold}/><Segmented label={en ? "View" : "Vista"} value={mode} onChange={setMode} options={[{value:'hist',label:(en ? 'Scores' : 'Puntuaciones')},{value:'roc',label:'ROC'},{value:'selection',label:(en ? 'Selection' : 'Selección')}]}/></>}
    readouts={<><Readout label={en ? "Extracted" : "Con extracción"} value={`${known.length}/${ormScores.length}`}/><Readout label="TPR" value={num(tpr,3)}/><Readout label="FPR" value={num(fpr,3)}/><Readout label={en ? "Approximate AUC" : "AUC aproximada"} value={num(auc,3)}/></>}>
    {mode==='hist'?<svg viewBox="0 0 360 255" role="img" aria-label={en ? "ORM score histogram by label" : "Histograma de puntuaciones del ORM por etiqueta"} style={{display:'block',width:'100%',maxWidth:600,height:'auto',margin:'auto'}}>
      {[0,.5,1].map(f=><g key={f}><line x1="45" x2="320" y1={y(ymax*f)} y2={y(ymax*f)} stroke="var(--viz-grid)"/><text x="39" y={y(ymax*f)+4} textAnchor="end" fill="var(--ink-2)" fontSize="11">{Math.round(ymax*f)}</text></g>)}
      <line x1="45" x2="320" y1="210" y2="210" stroke="var(--ink-3)"/>
      {bins.map((b,i)=><g key={i}><rect x={x(i/20)} y={y(b.n)} width="6" height={210-y(b.n)} fill="var(--viz-2)"/><rect x={x(i/20)+6} y={y(b.p)} width="6" height={210-y(b.p)} fill="var(--viz-1)"/></g>)}
      <line x1={x(threshold)} x2={x(threshold)} y1="25" y2="210" stroke="var(--ink)" strokeDasharray="4 3"/>
      <text x="45" y="236" fill="var(--ink-2)" fontSize="12">0</text><text x="310" y="236" fill="var(--ink-2)" fontSize="12">1</text>
      <text x="180" y="252" textAnchor="middle" fill="var(--ink-2)" fontSize="12">{en ? "ORM score" : "Puntuación del ORM"}</text>
      <rect x="45" y="8" width="8" height="8" fill="var(--viz-1)"/><text x="57" y="17" fill="var(--ink-2)" fontSize="12">{en ? "Correct" : "Correctas"}</text><rect x="145" y="8" width="8" height="8" fill="var(--viz-2)"/><text x="157" y="17" fill="var(--ink-2)" fontSize="12">{en ? "Incorrect" : "Incorrectas"}</text>
    </svg>:mode==='roc'?<LineChart series={[{name:(en ? 'ROC with known extraction' : 'ROC en extracción conocida'),points:roc,color:'var(--viz-1)'}]} x={{label:'FPR',domain:[0,1]}} y={{label:'TPR',domain:[0,1]}} marker={fpr}/>:
      <LineChart series={curves} x={{label:(en ? 'Candidates k (logarithmic)' : 'Candidatas k (logarítmico)'),domain:[1,64],log:true}} y={{label:(en ? 'Mean accuracy' : 'Acierto medio'),domain:[0,1]}}/>}
  </Widget>;
}
