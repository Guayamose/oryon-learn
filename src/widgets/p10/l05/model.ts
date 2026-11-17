export type Policy='fcfs'|'shortest'|'priority';export type Eviction='none'|'swap'|'recompute';
type Job={id:number;arrival:number;prompt:number;output:number;priority:number;pages:number;prefill:number;generated:number;events:number[];first:number|null;end:number|null;admitted:number|null};
export function simulate(rate:number,blocks:number,budget:number,chunk:number,policy:Policy,eviction:Eviction,mode:'static'|'continuous'){
 let seed=194;const rand=()=>{seed=(1664525*seed+1013904223)>>>0;return (seed+.5)/4294967296;};let arrival=0;
 const jobs:Job[]=Array.from({length:36},(_,id)=>{arrival+=-Math.log(rand())/rate;const prompt=[32,64,128,256][Math.floor(rand()*4)],output=8+Math.floor(rand()*13),priority=Math.floor(rand()*3);return {id,arrival,prompt,output,priority,pages:Math.ceil((prompt+output)/16),prefill:0,generated:0,events:[],first:null,end:null,admitted:null};});
 const byPolicy=(a:Job,b:Job)=>policy==='shortest'?(a.prompt+a.output)-(b.prompt+b.output)||a.id-b.id:policy==='priority'?a.priority-b.priority||a.id-b.id:a.id-b.id;
 let active:Job[]=[],waiting:Job[]=[],cursor=0,time=0,used=0,preemptions=0,iterations=0,busy=0;
 while((cursor<jobs.length||waiting.length||active.length)&&iterations++<100000){
  while(cursor<jobs.length&&jobs[cursor].arrival<=time)waiting.push(jobs[cursor++]);waiting.sort(byPolicy);
  if(mode==='continuous'&&eviction!=='none'&&waiting.length&&active.length&&used+waiting[0].pages>blocks){
   const candidate=waiting[0],victim=[...active].sort(byPolicy).at(-1)!;
   if(byPolicy(candidate,victim)<0){active=active.filter(x=>x!==victim);used-=victim.pages;preemptions++;if(eviction==='recompute')victim.prefill=-Math.max(0,victim.generated-1);else time+=.03;waiting.push(victim);waiting.sort(byPolicy);}
  }
  if(mode==='continuous'||active.length===0){while(active.length<4&&waiting.length&&used+waiting[0].pages<=blocks){const job=waiting.shift()!;if(job.admitted===null)job.admitted=time;active.push(job);used+=job.pages;}}
  if(!active.length){if(cursor<jobs.length){time=Math.max(time,jobs[cursor].arrival);continue;}throw Error('Bloques insuficientes para una petición');}
  let remaining=budget,prefillTokens=0,decodes:Job[]=[],completed:Job[]=[];
  for(const job of active)if(job.prefill===job.prompt&&job.generated<job.output&&remaining>0){decodes.push(job);remaining--;}
  for(const job of active)if(job.prefill<job.prompt&&remaining>0){const n=Math.min(chunk,remaining,job.prompt-job.prefill);job.prefill+=n;prefillTokens+=n;remaining-=n;if(job.prefill===job.prompt&&job.generated===0)completed.push(job);}
  // Aproximación secuencial: cotas de prefill y decode de la lección 18 más sobrecarga fija.
  const weights=3e9,bw=230e9,flops=30e12,n=1.5e9,kv=28000;
  const prefillTime=prefillTokens?Math.max(weights/bw,2*n*prefillTokens/flops):0;
  const decodeTime=decodes.length?Math.max((weights+decodes.reduce((s,j)=>s+(j.prompt+j.generated)*kv,0))/bw,2*n*decodes.length/flops):0;
  const duration=.002+prefillTime+decodeTime;time+=duration;busy+=duration;
  for(const job of [...decodes,...completed]){job.generated++;job.events.push(time);if(job.first===null)job.first=time;}
  const finished=active.filter(job=>job.generated===job.output);for(const job of finished){job.end=time;used-=job.pages;}active=active.filter(job=>job.generated<job.output);
 }
 if(iterations>=100000)throw Error('Simulación no terminó');
 const quantile=(x:number[],q:number)=>{const s=[...x].sort((a,b)=>a-b);return s[Math.floor((s.length-1)*q)];};
 const ttft=jobs.map(j=>j.first!-j.arrival),tpot=jobs.map(j=>(j.events.at(-1)!-j.events[0])/(j.events.length-1));
 const queue=jobs.map(j=>j.admitted!-j.arrival);
 const good=jobs.filter((j,i)=>ttft[i]<=1&&tpot[i]<=.08).length;
 return {jobs,ttft,tpot,p50:quantile(ttft,.5),p99:quantile(ttft,.99),tpot50:quantile(tpot,.5),tpot99:quantile(tpot,.99),good,goodput:good/time,time,preemptions,iterations,queue50:quantile(queue,.5),queue99:quantile(queue,.99),utilization:busy/time};
}
