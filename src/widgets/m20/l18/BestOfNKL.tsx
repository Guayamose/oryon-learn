import {useEffect,useMemo,useState} from 'react';
import {LineChart,Select,Slider,Widget,num,rng} from '@/widgets/kit';
import type {Series} from '@/widgets/kit';

const ns=[1,2,4,8,16,32,64,128];
const trials=4096,seed=18018,penalty=.8;
export const klBound=(n:number)=>Math.log(n)-(n-1)/n;
export function discreteKL(n:number){
 // Ocho respuestas equiprobables con recompensas estrictamente ordenadas.
 // Si hay copias empatadas son la misma respuesta, así que el resultado no depende del desempate.
 let result=0;
 for(let k=1;k<=8;k++){
  const p=(k/8)**n-((k-1)/8)**n;
  if(p>0)result+=p*Math.log(8*p);
 }
 return result;
}
type Row={n:number;proxy:number;reference:number;proxySE:number;referenceSE:number};
export function simulate(sigma:number):Row[]{
 const random=rng(seed),sum=ns.map(()=>[0,0,0,0]);
 for(let t=0;t<trials;t++){
  let best=-Infinity,q=0,e=0,j=0;
  for(let k=1;k<=ns[ns.length-1];k++){
   const u=random.uniform(),v=random.uniform(),score=u+sigma*v;
   if(score>best){best=score;q=u;e=v;}
   if(k===ns[j]){const truth=q-penalty*e*e;sum[j][0]+=best;sum[j][1]+=truth;sum[j][2]+=best*best;sum[j][3]+=truth*truth;j++;}
  }
 }
 return ns.map((n,i)=>{
  const [s,t,s2,t2]=sum[i],proxy=s/trials,reference=t/trials;
  const se=(second:number,mean:number)=>Math.sqrt(Math.max(0,(second-trials*mean*mean)/(trials-1))/trials);
  return {n,proxy,reference,proxySE:se(s2,proxy),referenceSE:se(t2,reference)};
 });
}
function Ready(){
 const [sigma,setSigma]=useState(.25),[index,setIndex]=useState(3),[axis,setAxis]=useState<'n'|'kl'>('n');
 const values=useMemo(()=>simulate(sigma),[sigma]),selected=values[index];
 const x=(n:number)=>axis==='n'?n:klBound(n);
 const series:Series[]=[
  {name:'Proxy S',color:'var(--viz-1)',points:values.map(v=>[x(v.n),v.proxy]),band:values.map(v=>[x(v.n),v.proxy-1.96*v.proxySE,v.proxy+1.96*v.proxySE])},
  {name:'Referencia T',color:'var(--viz-2)',points:values.map(v=>[x(v.n),v.reference]),band:values.map(v=>[x(v.n),v.reference-1.96*v.referenceSE,v.reference+1.96*v.referenceSE])}
 ];
 const boundSeries:Series[]=[{name:'Continua: igualdad',color:'var(--viz-1)',points:ns.map(n=>[n,klBound(n)])},
  {name:'8 respuestas discretas: KL exacta',color:'var(--viz-3)',points:ns.map(n=>[n,discreteKL(n)])}];
 return <Widget layout="bottom" onReset={()=>{setSigma(.25);setIndex(3);setAxis('n')}} hint="Cambia el peso del artefacto, N y el eje; compara la referencia con el proxy." controls={<>
  <Slider label="Peso del artefacto σ" value={sigma} min={0} max={1} step={.05} onChange={setSigma} format={x=>num(x,2)}/>
  <Slider label="Número de candidatos N" value={index} min={0} max={ns.length-1} step={1} onChange={setIndex} format={x=>String(ns[x])}/>
  <Select label="Eje horizontal" value={axis} onChange={x=>setAxis(x as 'n'|'kl')} options={[{value:'n',label:'Número de candidatos N'},{value:'kl',label:'KL continua en nats'}]}/>
 </>} readouts={<><div><span>Proxy medio</span><br/><strong>{num(selected.proxy,3)}</strong></div><div><span>Referencia media</span><br/><strong>{num(selected.reference,3)}</strong></div><div><span>KL continua / discreta</span><br/><strong>{num(klBound(selected.n),3)} / {num(discreteKL(selected.n),3)} nats</strong></div></>}>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Modelo comprobable: cada candidato tiene Q y E independientes uniformes en [0,1]. El selector maximiza S = Q + σE, mientras la referencia es T = Q − 0,8E². E es una característica que el proxy premia y la referencia penaliza; σ controla su influencia. No es una recompensa humana ni una ley de todos los modelos.</p>
  <LineChart series={series} x={axis==='n'?{label:'N · escala logarítmica',domain:[1,128],log:true}:{label:'KL continua · nats',domain:[0,klBound(128)]}} y={{label:'recompensa media'}} marker={x(selected.n)} height={270} hover/>
  <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>Promedios de {trials} ensayos independientes por N, calculados en el navegador con semilla {seed}. Cada ensayo comparte sus candidatos entre los distintos N; las bandas son ±1,96 errores estándar de Monte Carlo, no incertidumbre sobre personas ni sobre un modelo real. El proxy no puede disminuir para una lista fija al añadir candidatos; la referencia sí puede hacerlo en este modelo.</p>
  <LineChart series={boundSeries} x={{label:'N · escala logarítmica',domain:[1,128],log:true}} y={{label:'KL · nats'}} marker={selected.n} height={230} hover/>
  <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>Con candidatos IID y distribución continua de S, KL = log N − (N−1)/N. La segunda curva usa ocho respuestas discretas equiprobables con recompensas ordenadas: para la respuesta k, pₙ(k)=(k/8)ᴺ−((k−1)/8)ᴺ, y su KL se suma exactamente. Los empates por respuestas repetidas hacen que la expresión continua sea una cota superior, no necesariamente la KL real. Véase <a href="https://arxiv.org/abs/2401.01879">Beirami y colaboradores</a>.</p>
 </Widget>;
}
export default function BestOfNKL(){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready/>:<Widget><p>Preparando la simulación reproducible.</p></Widget>}
