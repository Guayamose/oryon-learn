import { rng } from '@/widgets/kit';
import mnist from '../l19/mnist-empirical-ode.json';

export const DIM=784, CENTERS=mnist.centers, SOURCE=mnist.source_images;
type Random=ReturnType<typeof rng>;
export function alpha(t:number){return Math.exp(-.5*(.1*t+2.45*t*t))}
export function componentVariance(t:number){const a=alpha(t);return a*a*.35*.35+1-a*a}

/** Selecciona el componente posterior y muestrea p(x_s | x_t) de la mezcla exacta. */
export function reverse(x:number[],t:number,s:number,random:Random){
 const at=alpha(t),as=alpha(s),vt=componentVariance(t),vs=componentVariance(s),r=at/as;
 const logw=CENTERS.map(center=>{let sum=0;for(let i=0;i<DIM;i++){const d=x[i]-at*center[i];sum+=d*d}return -sum/(2*vt)});
 const top=Math.max(...logw),weights=logw.map(q=>Math.exp(q-top)),total=weights.reduce((a,b)=>a+b,0);let threshold=random.uniform()*total,k=weights.length-1;
 for(let j=0;j<weights.length;j++){threshold-=weights[j];if(threshold<=0){k=j;break}}
 const gain=r*vs/vt,sd=Math.sqrt(Math.max(0,vs*(1-r*r)/vt)),center=CENTERS[k];
 return x.map((v,i)=>as*center[i]+gain*(v-at*center[i])+sd*random.normal());
}
export function noisyKnown(source:number[],t:number,random:Random){const a=alpha(t),sd=Math.sqrt(Math.max(0,1-a*a));return source.map(x=>a*x+sd*random.normal())}
export function forward(x:number[],s:number,t:number,random:Random){const r=alpha(t)/alpha(s),sd=Math.sqrt(Math.max(0,1-r*r));return x.map(v=>r*v+sd*random.normal())}
export function sampleTerminal(random:Random){const k=Math.floor(random.uniform()*CENTERS.length),a=alpha(1),sd=Math.sqrt(componentVariance(1));return CENTERS[k].map(v=>a*v+sd*random.normal())}
export function reverseTrajectory(guide:number[],t0:number,seed:number){
 if(t0===0)return {frames:[guide.slice()],times:[0]};
 const random=rng(seed),steps=Math.ceil(20*t0),times=Array.from({length:steps+1},(_,i)=>t0*(1-i/steps));let x=noisyKnown(guide,t0,random),frames=[x];
 for(let i=0;i<steps;i++){x=reverse(x,times[i],times[i+1],random);frames.push(x)}
 return {frames,times};
}
export function inpaint(source:number[],mask:number[],repaint:boolean,seed:number){
 const random=rng(seed),steps=20,times=Array.from({length:steps+1},(_,i)=>1-i/steps);let x=sampleTerminal(random),observed=noisyKnown(source,1,random);
 x=x.map((v,i)=>mask[i]?v:observed[i]);const frames=[x];let evaluations=0;
 for(let j=0;j<steps;j++){const t=times[j],s=times[j+1],repetitions=repaint&&s>0?3:1;
  for(let r=0;r<repetitions;r++){const generated=reverse(x,t,s,random),known=noisyKnown(source,s,random);evaluations++;x=generated.map((v,i)=>mask[i]?v:known[i]);if(r+1<repetitions)x=forward(x,s,t,random)}
  frames.push(x);
 }
 return {frames,times,evaluations};
}
