import {normal,random} from './random';
export function geneLevels(omega:number){
 const h=.1,T=200,N=Math.round(T/h),r1=random(104),r2=random(238);
 let gene=0,x=0,t=0,hybridGene=0,y=0,clipped=0;const jump:[number,number][]=[],path:[number,number][]=[[0,0]],cle:[number,number][]=[],ode:[number,number][]=[];
 for(let i=0;i<=N;i++){
  const target=i*h;
  while(t<target-1e-12){
   const birth=omega*(gene?1:.05),a0=birth+x+.08,wait=-Math.log(Math.max(r1(),1e-15))/a0;
   if(t+wait>target){t=target;break;}
   t+=wait;const u=r1()*a0;path.push([t,x/omega]);if(u<birth)x++;else if(u<birth+x)x--;else gene=1-gene;path.push([t,x/omega]);
  }
  jump.push([target,x/omega]);cle.push([target,y/omega]);
  const e=Math.exp(-target),p=Math.exp(-.16*target);
  ode.push([target,.05*(1-e)+.475*((1-e)-(p-e)/.84)]);
  if(i<N){
   if(r2()<1-Math.exp(-.08*h))hybridGene=1-hybridGene;
   const birth=omega*(hybridGene?1:.05),next=y+(birth-y)*h+Math.sqrt(Math.max(0,birth+y)*h)*normal(r2);
   if(next<0)clipped++;y=Math.max(0,next);
  }
 }
 path.push([T,x/omega]);return {jump,path,cle,ode,clipped};
}
