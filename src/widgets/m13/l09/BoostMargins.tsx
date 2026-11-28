import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import {useMemo,useState} from 'react';
import {Widget, Player, useStepper, Segmented, Readout, LineChart, num} from '@/widgets/kit';
import data from './breast-cancer.json';
import moons from './moons.json';
type Stump={feature:number,threshold:number,polarity:number};
const pred=(r:number[],s:Stump)=>s.polarity*(r[s.feature]>=s.threshold?1:-1);
function run(tr:number[][],te:number[][]){
 const n=tr.length,stumps:Stump[]=[];
 for(let f=0;f<2;f++){const vals=[...new Set(tr.map(r=>r[f]))].sort((a,b)=>a-b),cuts=[vals[0]-1,...vals.slice(1).map((v,i)=>(v+vals[i])/2),vals.at(-1)!+1];for(const threshold of cuts)for(const polarity of [-1,1])stumps.push({feature:f,threshold,polarity});}
 const matrix=stumps.map(s=>tr.map(r=>pred(r,s)));let weights=tr.map(()=>1/n),scores=tr.map(()=>0),tests=te.map(()=>0),total=0;
 const snapshots:{margins:number[],train:number,test:number}[]=[];
 for(let t=0;t<50;t++){
   let best=-1,error=Infinity;for(let j=0;j<stumps.length;j++){let e=0;for(let i=0;i<n;i++)if(matrix[j][i]!==tr[i][2])e+=weights[i];if(e<error){best=j;error=e;}}
   if(error>=.5-1e-14)break;
   const e=Math.max(1e-12,Math.min(1-1e-12,error)),alpha=.5*Math.log((1-e)/e);total+=alpha;
   scores=scores.map((v,i)=>v+alpha*matrix[best][i]);tests=tests.map((v,i)=>v+alpha*pred(te[i],stumps[best]));
   weights=weights.map((w,i)=>w*Math.exp(-alpha*tr[i][2]*matrix[best][i]));const z=weights.reduce((a,v)=>a+v,0);weights=weights.map(v=>v/z);
   const margins=scores.map((v,i)=>tr[i][2]*v/total);
   snapshots.push({margins,train:margins.filter(v=>v<=0).length/n,test:tests.filter((v,i)=>v*te[i][2]<=0).length/te.length});
   if(error<=1e-12)break;
 }
 return snapshots;
}
export default function BoostMargins({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [dataset,setDataset]=useState<'wisconsin'|'moons'>('wisconsin'),selected=dataset==='wisconsin'?data:moons,rounds=useMemo(()=>run(selected.train,selected.test),[dataset]),stepper=useStepper(rounds.length,{interval:700}),[rho,setRho]=useState('0.5'),s=rounds[stepper.step],r=Number(rho),j=r===.5?1:r===.25?2:3,delta=.05*6/(Math.PI**2*j*j),n=selected.train.length;
 const sorted=[...s.margins].sort((a,b)=>a-b), q=.1*(n-1),lower=Math.floor(q),quantile=sorted[lower]+(q-lower)*(sorted[Math.ceil(q)]-sorted[lower]);
 const ramp=s.margins.reduce((sum,m)=>sum+Math.min(1,Math.max(0,1-m/r)),0)/n,complexity=2*Math.sqrt(2*Math.log(4*(n+1))/n)/r,bound=ramp+complexity+3*Math.sqrt(Math.log(2/delta)/(2*n));
 const ecdf=Array.from({length:101},(_,i)=>{const x=-1+2*i/100;return [x,s.margins.filter(m=>m<=x).length/n] as [number,number];});
 return <Widget locale={locale} onReset={()=>{setDataset('wisconsin');stepper.reset();setRho('0.5');}} hint={tr("Las rondas se calculan en el navegador. La cota usa todos los umbrales y una unión sobre ρ = 2⁻ʲ. La semilla sintética se eligió tras observar la trayectoria de test.", "Rounds are computed in the browser. The bound uses all thresholds and a union over ρ = 2⁻ʲ. The synthetic seed was chosen after observing the test trajectory.")}
 controls={<><Segmented label={tr("Datos", "Data")} value={dataset} onChange={v=>{setDataset(v);stepper.reset();}} options={[{value:'wisconsin',label:tr("Wisconsin real", "Real Wisconsin")},{value:'moons',label:tr("Lunas sintéticas", "Synthetic moons")}]}/><Player locale={locale} stepper={stepper} label={i=>`${tr("Ronda", "Round")} ${i+1}`}/><Segmented label={tr("Margen ρ", "Margin ρ")} value={rho} onChange={setRho} options={['0.5','0.25','0.125'].map(value=>({value,label:value}))}/></>}
 readouts={<><Readout label={tr("Error train", "Training error")} value={num(s.train,3)}/><Readout label={tr("Error test", "Test error")} value={num(s.test,3)}/><Readout label={tr("Percentil 10 de margen", "10th percentile of margin")} value={num(quantile,3)}/><Readout label={tr("Cota de margen", "Margin bound")} value={num(bound,3)} emphasis/></>}>
 <LineChart height={250} series={[{name:tr("fracción con margen ≤ x", "fraction with margin ≤ x"),color:'var(--viz-1)',points:ecdf},{name:tr("ρ elegido", "chosen ρ"),color:'var(--viz-2)',dashed:true,points:[[r,0],[r,1]]}]} x={{label:tr("margen normalizado", "normalized margin"),domain:[-1,1]}} y={{label:tr("fracción acumulada", "cumulative fraction"),domain:[0,1]}}/><p style={{color:'var(--ink-2)',fontSize:13}}>{dataset==='wisconsin'?tr("Wisconsin: 284 ejemplos de entrenamiento y 285 de test, dos atributos; separación estratificada con semilla 1309.", "Wisconsin: 284 training and 285 test examples, two features; stratified split with seed 1309."):tr("Lunas sintéticas: 40 ejemplos de entrenamiento y 1000 de test, semilla 1 elegida después de examinar test.", "Synthetic moons: 40 training and 1000 test examples, seed 1 chosen after examining test.")} {tr(" Una trayectoria no garantiza que el test mejore tras llegar a cero.", " One trajectory does not guarantee that test performance improves after reaching zero.")}</p>
 </Widget>;
}
