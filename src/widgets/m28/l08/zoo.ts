import { rng } from '@/widgets/kit';

// Beta incompleta regularizada por fracción continua; p bilateral de Student con 119 grados de libertad.
function logGamma(z:number):number {
  const p=[.9999999999998099,676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.50734327868691,-.13857109526572012,9.984369578019572e-6,1.5056327351493116e-7];
  if(z<.5)return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);
  z-=1; let x=p[0]; for(let i=1;i<p.length;i++)x+=p[i]/(z+i);
  const t=z+7.5; return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);
}
function fraction(a:number,b:number,x:number):number {
  const tiny=1e-30; let c=1,d=1-(a+b)*x/(a+1); if(Math.abs(d)<tiny)d=tiny; d=1/d; let h=d;
  for(let m=1;m<=200;m++){
    let aa=m*(b-m)*x/((a+2*m-1)*(a+2*m)); d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;h*=d*c;
    aa=-(a+m)*(a+b+m)*x/((a+2*m)*(a+2*m+1));d=1+aa*d;if(Math.abs(d)<tiny)d=tiny;c=1+aa/c;if(Math.abs(c)<tiny)c=tiny;d=1/d;const delta=d*c;h*=delta;if(Math.abs(delta-1)<1e-12)break;
  } return h;
}
function ibeta(x:number,a:number,b:number):number {
  if(x<=0)return 0;if(x>=1)return 1;
  const factor=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log1p(-x));
  return x<(a+1)/(a+b+2)?factor*fraction(a,b,x)/a:1-factor*fraction(b,a,1-x)/b;
}
export const studentP=(t:number,df:number)=>ibeta(df/(df+t*t),df/2,.5);
export function sampleZoo(seed:number) {
  const g=rng(seed), T=120;
  return Array.from({length:300},(_,i)=>{
    const x=Array.from({length:T},()=>g.normal()+(i<20?.25:0));
    const mean=x.reduce((a,b)=>a+b,0)/T, sd=Math.sqrt(x.reduce((s,v)=>s+(v-mean)**2,0)/(T-1));
    const t=mean/(sd/Math.sqrt(T)); return {t,p:studentP(t,T-1),truth:i<20};
  });
}
