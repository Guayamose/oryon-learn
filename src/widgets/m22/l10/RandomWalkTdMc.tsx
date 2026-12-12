import {useEffect,useMemo,useState} from 'react';
import {Segmented,Slider,Widget,num,rng,useNarrow} from '@/widgets/kit';

type Walk={states:number[];reward:number};
function episodes(seed:number,n:number):Walk[]{
 const random=rng(seed),all:Walk[]=[];
 for(let e=0;e<n;e++){let s=3;const states:number[]=[];while(s>0&&s<6){states.push(s);s+=random.uniform()<.5?-1:1;}all.push({states,reward:s===6?1:0});}return all;
}
function randomWalk(tdAlpha:number,mcAlpha:number,n:number):number[][]{
 const td=Array(n+1).fill(0),mc=Array(n+1).fill(0),runs=40;
 const rms=(v:number[])=>Math.sqrt(v.reduce((sum,x,i)=>sum+(x-(i+1)/6)**2,0)/5);
 for(let rep=0;rep<runs;rep++){
  const vt=Array(5).fill(.5),vm=Array(5).fill(.5);td[0]+=rms(vt);mc[0]+=rms(vm);
  episodes(23000+rep*1013,n).forEach((episode,e)=>{
   for(let i=0;i<episode.states.length;i++){
    const s=episode.states[i]-1,next=episode.states[i+1];
    const target=next===undefined?episode.reward:vt[next-1];vt[s]+=tdAlpha*(target-vt[s]);
   }
   for(const state of episode.states){const s=state-1;vm[s]+=mcAlpha*(episode.reward-vm[s]);}
   td[e+1]+=rms(vt);mc[e+1]+=rms(vm);
  });
 }
 return [td.map(x=>x/runs),mc.map(x=>x/runs)];
}
function batch(steps:number):number[][]{
 let at=0,bt=0,am=0,bm=0;const history=[[at,bt,am,bm]];
 for(let i=0;i<steps;i++){
  const nt=at+.05*(bt-at),nb=bt+.05*(6-8*bt),na=am+.05*(0-am),nm=bm+.05*(6-8*bm);
  at=nt;bt=nb;am=na;bm=nm;history.push([at,bt,am,bm]);
 }
 return history;
}
function Ready({locale}:{locale:'es'|'en'}){
 const en=locale==='en';
 const narrow=useNarrow();
 const [mode,setMode]=useState<'walk'|'batch'>('walk'),[tdAlpha,setTd]=useState(.1),[mcAlpha,setMc]=useState(.03),[n,setN]=useState(50),[step,setStep]=useState(30);
 const walk=useMemo(()=>randomWalk(tdAlpha,mcAlpha,n),[tdAlpha,mcAlpha,n]),hist=useMemo(()=>batch(100),[]),b=hist[step];
 const max=Math.max(.1,...walk.flat())*1.1,x=(i:number)=>58+465*i/n,y=(v:number)=>220-170*v/max;
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare averages over random walks, then switch to the fixed A-B batch to see the model implicit in TD." : "Compara promedios sobre paseos y cambia al lote fijo A-B para ver el modelo implícito de TD."} onReset={()=>{setMode('walk');setTd(.1);setMc(.03);setN(50);setStep(30);}}
  controls={<><Segmented label={en ? "View" : "Vista"} value={mode} onChange={v=>setMode(v as 'walk'|'batch')} options={[{value:'walk',label:en?'Random walk':'Paseo'},{value:'batch',label:en?'A-B batch':'Lote A-B'}]}/>{mode==='walk'?<><Slider label={en ? "TD step size α" : "Paso α de TD"} value={tdAlpha} min={0} max={.3} step={.01} onChange={setTd} format={v=>num(v,2)}/><Slider label={en ? "MC step size α" : "Paso α de MC"} value={mcAlpha} min={0} max={.3} step={.01} onChange={setMc} format={v=>num(v,2)}/><Slider label={en ? "Episodes" : "Episodios"} value={n} min={5} max={100} step={5} onChange={setN}/></>:<Slider label={en ? "Batch sweeps" : "Barridos sobre el lote"} value={step} min={0} max={100} step={1} onChange={setStep}/>}</>}
  readouts={mode==='walk'?<><div>RMS TD<br/><strong>{num(walk[0][n],4)}</strong></div><div>RMS MC<br/><strong>{num(walk[1][n],4)}</strong></div></>:<><div>TD: V(A), V(B)<br/><strong>{num(b[0],3)}; {num(b[1],3)}</strong></div><div>MC: V(A), V(B)<br/><strong>{num(b[2],3)}; {num(b[3],3)}</strong></div></>}>
  {mode==='walk'?<><div style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en?'Mean RMS error versus episodes':'Error RMS medio frente al número de episodios'}</div><svg viewBox="0 0 555 265" role="img" aria-label={en ? "Mean RMS error of TD and Monte Carlo on the random walk" : "Error RMS medio de TD y Monte Carlo en el paseo aleatorio"} style={{width:'100%',height:'auto'}}>
   {[0,.5,1].map(v=><g key={v}><line x1="58" x2="523" y1={y(v*max)} y2={y(v*max)} stroke="var(--viz-grid)"/><text x="50" y={y(v*max)+4} textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:14}>{num(v*max,2)}</text></g>)}
   {walk.map((row,i)=><polyline key={i} points={row.map((v,j)=>`${x(j)},${y(v)}`).join(' ')} fill="none" stroke={`var(--viz-${i+1})`} strokeWidth="3" strokeDasharray={i?'8 4':undefined}/>)}<text x="58" y="248" fill="var(--ink-2)" fontSize={narrow?20:14}>0</text><text x="523" y="248" textAnchor="end" fill="var(--ink-2)" fontSize={narrow?20:14}>{n} {en?'episodes':'episodios'}</text></svg><p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "Solid: TD(0); dashed: every-visit MC. Symmetric walk over 1,…,5, starting at 3; endpoints 0 and 6 terminate with rewards 0 and 1. Exact values are i/6, γ=1, initial values 0.5. Mean over 40 seeded replicates sharing episodes between methods; results depend on α and the budget." : "Continuo: TD(0); discontinuo: MC de toda visita. Caminata simétrica sobre 1,…,5, partida en 3; los extremos 0 y 6 terminan, con recompensa 0 y 1. Valores exactos i/6, γ=1 e inicialización 0,5. Promedio de 40 réplicas sembradas que comparten episodios entre métodos; el resultado depende de α y del presupuesto."}</p></>:<><div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:12}}>{[{name:en?'Batch TD':'TD por lotes',a:b[0],b:b[1],color:'var(--viz-1)'},{name:en?'Batch MC':'MC por lotes',a:b[2],b:b[3],color:'var(--viz-2)'}].map(row=><div key={row.name} style={{border:'1px solid var(--line)',borderTop:`3px solid ${row.color}`,padding:12,borderRadius:8}}><strong>{row.name}</strong>{[['A',row.a],['B',row.b]].map(([label,v])=><div key={String(label)} style={{marginTop:10}}>{label}: {num(Number(v),3)}<div style={{height:8,background:'var(--viz-grid)',borderRadius:4}}><div style={{width:`${100*Number(v)}%`,height:8,background:row.color}}/></div></div>)}</div>)}</div><p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)'}}>{en ? "The batch contains A→B→terminal with rewards 0,0; six B→terminal episodes with reward 1 and one with reward 0. Each sweep sums increments at frozen values with step 0.05. Limits: TD (A,B)=(0.75,0.75), the empirical A→B model value with mean reward 6/8 at B; MC (0,0.75), the mean returns. Finite-sweep values differ from these limits." : "El lote contiene A→B→terminal con recompensas 0,0; seis episodios B→terminal con recompensa 1 y uno con recompensa 0. En cada barrido se suman los incrementos con valores congelados y paso 0,05. Límites: TD (A,B)=(0,75;0,75), igual al valor del modelo empírico A→B, recompensa media de B 6/8; MC (0;0,75), medias de retornos. Estos límites son distintos de los valores en cada barrido finito."}</p></>}
 </Widget>;
}
export default function RandomWalkTdMc({locale='es'}:{locale?:'es'|'en'}){const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);return mounted?<Ready locale={locale}/>:<p>{locale==='en'?'Preparing reproducible random walks.':'Preparando los paseos reproducibles.'}</p>}
