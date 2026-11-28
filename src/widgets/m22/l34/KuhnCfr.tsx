import { useState } from 'react';
import { Widget, Button, Segmented, Readout, num, useNarrow } from '@/widgets/kit';
type Mode='cfr'|'plus';
const deals=Array.from({length:3},(_,a)=>Array.from({length:3},(_,b)=>[a,b])).flat().filter(([a,b])=>a!==b);
const keys=[0,1].flatMap(p=>[0,1,2].flatMap(c=>(p===0?['','pb']:['p','b']).map(h=>`${p}${c}${h}`)));
const terminal=(a:number,b:number,h:string)=>h==='pp'?(a>b?1:-1):h==='bc'||h==='pbc'?(a>b?2:-2):h==='bf'?1:h==='pbf'?-1:null;
const moves=(h:string)=>h===''||h==='p'?['p','b']:['f','c'];
type Pair=[number,number];type Table=Record<string,Pair>;
const blank=()=>Object.fromEntries(keys.map(k=>[k,[0,0]])) as Table;
const match=(r:Pair):Pair=>{const a=Math.max(0,r[0]),b=Math.max(0,r[1]),s=a+b;return s?[a/s,b/s]:[.5,.5]};
type Solver={n:number;regrets:Table;sums:Table};
const init=():Solver=>({n:0,regrets:blank(),sums:blank()});
function iterate(old:Solver,mode:Mode,count:number):Solver{
 const state:Solver={n:old.n,regrets:structuredClone(old.regrets),sums:structuredClone(old.sums)};
 for(let z=0;z<count;z++){
  const d=blank(),sum=blank();
  function walk(cards:number[],h:string,r0:number,r1:number):number{
   const end=terminal(cards[0],cards[1],h);if(end!==null)return end;
   const p=h.length%2,key=`${p}${cards[p]}${h}`,s=match(state.regrets[key]);const v=moves(h).map((move,i)=>walk(cards,h+move,p===0?r0*s[i]:r0,p===1?r1*s[i]:r1));const q=s[0]*v[0]+s[1]*v[1];
   for(let i=0;i<2;i++){d[key][i]+=(p===0?1:-1)*(v[i]-q)*(p===0?r1:r0)/6;sum[key][i]+=s[i]*(p===0?r0:r1)/6;}
   return q;
  }
  for(const cards of deals)walk(cards,'',1,1);state.n++;
  for(const k of keys)for(let i=0;i<2;i++){state.regrets[k][i]+=d[k][i];if(mode==='plus')state.regrets[k][i]=Math.max(0,state.regrets[k][i]);state.sums[k][i]+=(mode==='plus'?state.n:1)*sum[k][i];}
 }
 return state;
}
function average(s:Solver):Table{return Object.fromEntries(keys.map(k=>{const x=s.sums[k],total=x[0]+x[1];return [k,total?[x[0]/total,x[1]/total]:[.5,.5]]})) as Table;}
function value(s:Table,override:Record<string,number>={}){
 function walk(cards:number[],h:string):number{const end=terminal(cards[0],cards[1],h);if(end!==null)return end;const p=h.length%2,key=`${p}${cards[p]}${h}`,v=moves(h).map(a=>walk(cards,h+a));return override[key]===undefined?s[key][0]*v[0]+s[key][1]*v[1]:v[override[key]];}
 return deals.reduce((sum,c)=>sum+walk(c,''),0)/6;
}
function nashconv(s:Table){const base=value(s);let total=0;for(let p=0;p<2;p++){const ks=keys.filter(k=>Number(k[0])===p);let best=-Infinity;for(let mask=0;mask<64;mask++){const over=Object.fromEntries(ks.map((k,i)=>[k,(mask>>i)&1]));const v=value(s,over);best=Math.max(best,p===0?v:-v);}total+=best-(p===0?base:-base);}return total;}
export default function KuhnCfr({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
 const [mode,setMode]=useState<Mode>('cfr'),[solver,setSolver]=useState<Solver>(init),[card,setCard]=useState('0');const avg=average(solver),key=`0${card}`,current=match(solver.regrets[key]),narrow=useNarrow();
 return <Widget hint={en ? "Run exact CFR iterations; the best response respects private information." : "Ejecuta iteraciones exactas de CFR; la respuesta óptima respeta la información privada."} onReset={()=>{setSolver(init());setMode('cfr');setCard('0')}} controls={<><Segmented label={en ? "Algorithm" : "Algoritmo"} value={mode} onChange={v=>{setMode(v);setSolver(init())}} options={[{value:'cfr',label:'CFR'},{value:'plus',label:'CFR+'}]} /><Segmented label={en ? "Initial card" : "Carta inicial"} value={card} onChange={setCard} options={[{value:'0',label:'J'},{value:'1',label:'Q'},{value:'2',label:'K'}]} /><Button onClick={()=>setSolver(s=>iterate(s,mode,100))}>{en ? "Add 100 iterations" : "Añadir 100 iteraciones"}</Button></>}
 readouts={<><Readout label={en ? "Iterations" : "Iteraciones"} value={String(solver.n)} /><Readout label={en ? "NashConv of average" : "NashConv de la media"} value={num(nashconv(avg),4)} /><Readout label={en ? "Average strategy value" : "Valor de la media"} value={num(value(avg),4)} /><Readout label={en ? "Current bet" : "Apuesta actual"} value={`${num(100*current[1],1)} %`} /><Readout label={en ? "Average bet" : "Apuesta media"} value={`${num(100*avg[key][1],1)} %`} /><Readout label={en ? "Pass / bet regrets" : "Regrets pasar / apostar"} value={solver.regrets[key].map(v=>num(v,3)).join(' / ')} /></>}>
 {narrow?<div style={{padding:'1rem',fontSize:'var(--text-sm)',lineHeight:1.7,color:'var(--ink)'}}><strong>{en ? 'P0 with ' : 'J0 con '}{['J','Q','K'][Number(card)]}</strong><div>{en ? "├─ Check → P1 checks: showdown" : "├─ Pasar → J1 pasa: mostrar"}</div><div>{en ? "│　└─ P1 bets → P0 folds or calls" : "│　└─ J1 apuesta → J0 se retira o iguala"}</div><div>{en ? "└─ Bet → P1 folds or calls" : "└─ Apostar → J1 se retira o iguala"}</div></div>:<svg viewBox="0 0 620 270" role="img" aria-label={en ? "Kuhn betting tree and information sets" : "Árbol de apuestas de Kuhn y conjuntos de información"} style={{width:'100%',height:'auto'}}>
  <g stroke="var(--line)" strokeWidth="2"><line x1="90" y1="130" x2="265" y2="60" /><line x1="90" y1="130" x2="265" y2="200" /><line x1="265" y1="60" x2="480" y2="30" /><line x1="265" y1="60" x2="480" y2="95" /><line x1="265" y1="200" x2="480" y2="165" /><line x1="265" y1="200" x2="480" y2="230" /></g>
  <g fill="var(--viz-1)"><circle cx="90" cy="130" r="9"/><circle cx="265" cy="60" r="9"/><circle cx="265" cy="200" r="9"/></g>
  <g fill="var(--ink)" fontSize="15"><text x="18" y="118">{en ? 'P0: ' : 'J0: '}{['J','Q','K'][Number(card)]}</text><text x="118" y="80">{en ? "pass" : "pasar"}</text><text x="118" y="190">{en ? "bet" : "apostar"}</text><text x="221" y="42">{en ? "P1: hidden card" : "J1: carta oculta"}</text><text x="221" y="250">{en ? "P1: hidden card" : "J1: carta oculta"}</text><text x="350" y="35">{en ? "pass → showdown" : "pasar → mostrar"}</text><text x="350" y="90">{en ? "bet → P0 decides" : "apostar → J0 decide"}</text><text x="350" y="165">{en ? "fold → P0 wins" : "retirarse → J0 gana"}</text><text x="350" y="225">{en ? "call → showdown" : "igualar → mostrar"}</text></g>
 </svg>}
 <p style={{padding:'0 .7rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "Each P1 node groups the two possible opponent cards. After checking and facing a bet, P0 can fold or call." : "Cada nodo de J1 agrupa las dos cartas rivales posibles. Tras pasar y recibir apuesta, J0 puede retirarse o igualar."}</p>
 <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "NashConv sums both possible gains; half that value is another exploitability convention. The average need not decrease every iteration." : "NashConv suma las dos ganancias posibles; la mitad es otra convención de explotabilidad. El promedio no tiene por qué disminuir en cada iteración."}</p>
 </Widget>;
}
