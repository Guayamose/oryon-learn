export type Op = {gpu:number; stage:number; micro:number; kind:'F'|'B'|'W'; start:number; end:number};
type Kind = Op['kind'];
export function simulate(p:number,m:number,mode:string,v=1,f=2,b=1,w=1) {
  const n=p*v, queues: {kind:Kind,micro:number}[][]=[];
  for(let s=0;s<n;s++) {
    let q:{kind:Kind,micro:number}[]=[];
    const add=(kind:Kind,micro:number)=>q.push({kind,micro});
    if(mode==='gpipe') { for(let i=0;i<m;i++) add('F',i); for(let i=0;i<m;i++){add('B',i);add('W',i);} }
    if(mode==='1f1b') {
      const warm=Math.min(n-s-1,m);
      for(let i=0;i<warm;i++) add('F',i);
      for(let i=0;i<m-warm;i++){add('F',warm+i);add('B',i);add('W',i);}
      for(let i=m-warm;i<m;i++){add('B',i);add('W',i);}
    }
    queues.push(q);
  }
  const rankQueues:{kind:Kind,stage:number,micro:number}[][]=Array.from({length:p},()=>[]);
  if(mode==='intercalada') {
    if(m%p!==0) throw new Error('Micro-lotes deben ser múltiplo de GPU');
    for(let rank=0;rank<p;rank++){
      const warm=Math.min((v-1)*p+2*(p-1-rank),v*m), fs=Array(n).fill(0),bs=Array(n).fill(0);
      for(let step=0;step<v*m+warm;step++){
        if(step<v*m){const stage=(Math.floor(step/p)%v)*p+rank;rankQueues[rank].push({kind:'F',stage,micro:fs[stage]++});}
        if(step>=warm){const stage=(v-1-(Math.floor((step-warm)/p)%v))*p+rank, micro=bs[stage]++;rankQueues[rank].push({kind:'B',stage,micro},{kind:'W',stage,micro});}
      }
    }
  }
  if(mode==='zero') {
    for(let rank=0;rank<p;rank++){
      const warm=Math.min(2*(p-1-rank),m), pending:number[]=[];
      for(let step=0;step<m+warm;step++){
        if(step<m)rankQueues[rank].push({kind:'F',stage:rank,micro:step});
        if(step>=warm){const micro=step-warm;rankQueues[rank].push({kind:'B',stage:rank,micro});pending.push(micro);if(pending.length>2*rank)rankQueues[rank].push({kind:'W',stage:rank,micro:pending.shift()!});}
      }
      pending.forEach(micro=>rankQueues[rank].push({kind:'W',stage:rank,micro}));
    }
  }
  const trace:Op[]=[], done=new Map<string,number>(), active=new Map<number,Op>();
  const key=(k:Kind,s:number,i:number)=>`${k}:${s}:${i}`;
  const finish=(k:Kind,s:number,i:number,t:number)=> (done.get(key(k,s,i)) ?? Infinity)<=t;
  let t=0;
  while(done.size<3*n*m) {
    for(const [gpu,op] of active) if(op.end===t){done.set(key(op.kind,op.stage,op.micro),t);active.delete(gpu);}
    if(done.size===3*n*m) break;
    for(let gpu=0;gpu<p;gpu++) {
      if(active.has(gpu)) continue;
      const options:{kind:Kind,stage:number,micro:number}[]=(mode==='intercalada'||mode==='zero')?rankQueues[gpu].slice(0,1):[];
      for(let s=gpu;mode!=='intercalada'&&mode!=='zero'&&s<n;s+=p) {
        if(mode==='gpipe'||mode==='1f1b') {const a=queues[s][0]; if(a) options.push({...a,stage:s});}
        else for(const kind of ['B','F','W'] as Kind[]) for(let i=0;i<m;i++) {
          if(!done.has(key(kind,s,i)) && ![...active.values()].some(x=>x.kind===kind&&x.stage===s&&x.micro===i)) options.push({kind,stage:s,micro:i});
        }
      }
      for(const {kind:k,stage:s,micro:i} of options) {
        const conventional=mode==='gpipe'||mode==='1f1b'||mode==='intercalada';
        const ready=k==='F' ? (s===0||finish('F',s-1,i,t)) : k==='B' ? finish('F',s,i,t)&&(s===n-1||finish(conventional?'W':'B',s+1,i,t)) : finish('B',s,i,t);
        if(!ready) continue;
        const op={gpu,stage:s,micro:i,kind:k,start:t,end:t+(k==='F'?f:k==='B'?b:w)};
        trace.push(op); active.set(gpu,op); if(mode==='gpipe'||mode==='1f1b') queues[s].shift(); if(mode==='intercalada'||mode==='zero')rankQueues[gpu].shift(); break;
      }
    }
    if(!active.size) throw new Error('Planificación bloqueada');
    t=Math.min(...[...active.values()].map(x=>x.end));
  }
  const busy=trace.reduce((a,x)=>a+x.end-x.start,0);
  const peaks=Array.from({length:n},(_,s)=>{
    const ev=trace.filter(x=>x.stage===s&&(x.kind==='F'||x.kind==='W')).map(x=>x.kind==='F'?[x.start,1]:[x.end,-1]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    let cur=0,peak=0; for(const [,d] of ev){cur+=d;peak=Math.max(cur,peak);}return peak;
  });
  return {trace,time:t,bubble:1-busy/(p*t),peaks};
}
