import {useState} from 'react';
import {Widget,LineChart,Segmented,Slider,Readout,num} from '@/widgets/kit';
import data from './risk.json';
type Score='msp'|'entropia'|'mi';type Temp='0.5'|'1'|'2';
const H=(p:number)=>{p=Math.min(1-1e-12,Math.max(1e-12,p));return -p*Math.log(p)-(1-p)*Math.log(1-p)};
export default function RiskCoverage({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [mode,setMode]=useState<Score>('msp'),[temp,setTemp]=useState<Temp>('1'),[threshold,setThreshold]=useState(.8),T=Number(temp);
 const scores=data.p.map((p,i)=>{const q=1/(1+Math.exp(-Math.log(p/(1-p))/T));return mode==='msp'?Math.max(q,1-q):mode==='entropia'?1-H(q)/Math.log(2):1-data.mi[i]/Math.log(2)});
 const ids=scores.map((v,i)=>i).sort((a,b)=>scores[b]-scores[a]);let cumulative=0;const points:[number,number][]=[];
 // Empates exactos se promedian sobre todas las permutaciones posibles.
 for(let start=0;start<ids.length;){let end=start+1;while(end<ids.length&&scores[ids[end]]===scores[ids[start]])end++;
  const errors=ids.slice(start,end).filter(i=>!data.correct[i]).length,group=end-start;
  for(let j=1;j<=group;j++)points.push([(start+j)/ids.length,(cumulative+j*errors/group)/(start+j)]);
  cumulative+=errors;start=end;
 }
 const aurc=points.reduce((a,p)=>a+p[1],0)/points.length,accepted=scores.map((s,i)=>({s,i})).filter(v=>v.s>=threshold),wrong=accepted.filter(v=>!data.correct[v.i]).length;
 const bins=Array.from({length:10},()=>({good:0,bad:0}));scores.forEach((s,i)=>{const b=bins[Math.min(9,Math.max(0,Math.floor(s*10)))];if(data.correct[i])b.good++;else b.bad++;});const max=Math.max(1,...bins.flatMap(b=>[b.good,b.bad]));
 return <Widget locale={locale} layout="bottom" hint={en ? "Five two-moons MLPs; precalculated scores over 280 cases. Temperature transforms the mean binary predictive distribution for MSP and entropy; MI uses original members. Tied positions are averaged." : "Cinco MLP de dos lunas; puntuaciones precalculadas sobre 280 casos. Temperatura transforma la predictiva binaria media para MSP y entropía; MI usa los miembros originales. Las posiciones en empates se promedian."} onReset={()=>{setMode('msp');setTemp('1');setThreshold(.8)}} controls={<><Segmented label={en ? "Confidence" : "Confianza"} value={mode} onChange={setMode} options={[{value:'msp',label:'MSP'},{value:'entropia',label:(en ? '1 − entropy' : '1 − entropía')},{value:'mi',label:'1 − MI'}]}/><Segmented label={en ? "Temperature" : "Temperatura"} value={temp} onChange={setTemp} options={[{value:'0.5',label:'0.5'},{value:'1',label:'1'},{value:'2',label:'2'}]}/><Slider label={en ? "Acceptance threshold" : "Umbral de aceptación"} min={0} max={1} step={.01} value={threshold} onChange={setThreshold}/></>} readouts={<><Readout label="AURC" value={num(aurc,4)}/><Readout label={en ? "Coverage" : "Cobertura"} value={num(accepted.length/ids.length,3)}/><Readout label={en ? "Accepted risk" : "Riesgo aceptado"} value={accepted.length?num(wrong/accepted.length,3):(en ? 'No cases' : 'Sin casos')}/><Readout label={en ? "Accepted correct / errors" : "Aciertos / errores aceptados"} value={`${accepted.length-wrong} / ${wrong}`}/></>}>
 <div style={{padding:'16px 20px 0'}}><strong>{en ? "Confidence: correct in blue and errors in orange" : "Confianza: aciertos azules y errores naranjas"}</strong><div role="img" aria-label={`${en ? "Histogram by tenths" : "Histograma por décimas"}: ${bins.map((b,i)=>`${i/10} ${en ? "to" : "a"} ${(i+1)/10}: ${b.good} ${en ? "correct" : "aciertos"}, ${b.bad} ${en ? "errors" : "errores"}`).join("; ")}`} style={{display:'flex',alignItems:'end',height:100,gap:4,marginTop:8}}>{bins.map((b,i)=><div key={i} style={{display:'flex',flex:'1 1 0',height:'100%',flexDirection:'column',justifyContent:'end',alignItems:'center'}}><div style={{display:'flex',alignItems:'end',gap:2,height:78,width:'100%',justifyContent:'center'}}><div style={{width:'30%',height:`${78*b.good/max}px`,background:'var(--viz-1)'}}/><div style={{width:'30%',height:`${78*b.bad/max}px`,background:'var(--viz-2)'}}/></div><span style={{fontSize:10,color:'var(--ink-2)'}}>{i/10}</span></div>)}</div></div>
 <LineChart series={[{name:(en ? 'Selective risk' : 'Riesgo selectivo'),color:'var(--viz-1)',points}]} x={{label:(en ? 'Coverage' : 'Cobertura')}} y={{label:(en ? 'Risk' : 'Riesgo')}} height={260}/></Widget>
}
