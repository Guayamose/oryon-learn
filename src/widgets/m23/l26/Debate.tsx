import {useMemo,useState} from 'react';
import {Widget,Select,Readout,num} from '@/widgets/kit';
function run(n:number,p:number,rho:number,c:number,rounds:number){
 let seed=2601,debate=0,vote=0,unanimous=0,first:number[]=[];
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let t=0;t<1000;t++){
  const shock=rand()<rho,initial=Array.from({length:n},()=>!shock&&rand()<p), answers=initial.slice(), history=[answers.filter(Boolean).length];
  for(let r=0;r<rounds;r++){const majority=answers.filter(Boolean).length>n/2;for(let j=0;j<n;j++)if(rand()<c)answers[j]=majority;history.push(answers.filter(Boolean).length);}
  if(answers.filter(Boolean).length>n/2)debate++;if(answers.every(x=>x===answers[0]))unanimous++;
  const m=n*(rounds+1);let correct=0;for(let j=0;j<m;j++)if(!shock&&rand()<p)correct++;
  if(correct>m/2||(correct===m/2&&rand()<.5))vote++;
  if(t===0)first=history;
 }
 return {debate,vote,unanimous,first};
}
export default function Debate({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [n,setN]=useState('3'),[p,setP]=useState('0.7'),[rho,setRho]=useState('0.1'),[c,setC]=useState('0.7'),[rounds,setRounds]=useState('2');
 const r=useMemo(()=>run(Number(n),Number(p),Number(rho),Number(c),Number(rounds)),[n,p,rho,c,rounds]);
 const opts=(xs:string[])=>xs.map(v=>({value:v,label:v}));
 return <Widget locale={locale} layout="bottom" hint={en ? "1,000 simulated trials with a fixed seed; each response consumes one assumed unit." : "1.000 ensayos simulados con semilla fija; cada respuesta consume una unidad supuesta."} onReset={()=>{setN('3');setP('0.7');setRho('0.1');setC('0.7');setRounds('2');}}
  controls={<><Select label={en ? "Agents" : "Agentes"} value={n} onChange={setN} options={opts(['3','5','7'])}/><Select label={en ? "Individual success" : "Acierto individual"} value={p} onChange={setP} options={opts(['0.55','0.6','0.7','0.8'])}/><Select label={en ? "Common failure" : "Fallo común"} value={rho} onChange={setRho} options={opts(['0','0.1','0.2','0.3'])}/><Select label={en ? "Conformity" : "Conformidad"} value={c} onChange={setC} options={opts(['0','0.3','0.7','1'])}/><Select label={en ? "Rounds" : "Rondas"} value={rounds} onChange={setRounds} options={opts(['1','2','3'])}/></>}
  readouts={<><Readout label={en ? "Correct debate" : "Debate correcto"} value={`${num(r.debate/10,1)} %`}/><Readout label={en ? "Correct vote" : "Voto correcto"} value={`${num(r.vote/10,1)} %`}/><Readout label={en ? "Unanimous debate" : "Debate unánime"} value={`${num(r.unanimous/10,1)} %`}/><Readout label={en ? "Units per method" : "Unidades por método"} value={String(Number(n)*(Number(rounds)+1))}/></>}>
  <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "In the first trial, correct responses per round:" : "En el primer ensayo, respuestas correctas por ronda:"} {r.first.join(" → ")} {en ? "of" : "de"} {n}. {en ? "With probability ρ a common failure makes all samples incorrect; otherwise each initial response is independent and correct with probability p. Each round, each agent copies the previous majority with probability c, without new evidence." : "Con probabilidad ρ hay un fallo común que vuelve incorrectas todas las muestras; en caso contrario cada respuesta inicial es independiente y acierta con probabilidad p. En cada ronda cada agente copia la mayoría anterior con probabilidad c, sin evidencia nueva."}</p><p>{en ? "Voting uses n·(rounds + 1) samples under the same shock and assumed cost; ties are random. Copying the majority cannot reverse it in this model: unanimity can increase without improving accuracy. One unit per answer is a simplification, not equality of real tokens; model measurement counts input and output." : "El voto usa n·(rondas + 1) muestras bajo el mismo shock y coste supuesto; un empate se decide al azar. Copiar la mayoría no puede revertirla en este modelo: la unanimidad puede aumentar sin mejorar la exactitud. Una unidad por respuesta es una simplificación, no una igualdad de tokens reales; para medir modelos se cuentan entrada y salida."}</p></div>
 </Widget>;
}
