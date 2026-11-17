import {rng} from '@/widgets/kit';
import {nile} from './nile-assets';
export function local(y:(number|null)[],q:number,r:number,m0=0,P0=1){
 let m=m0,P=P0,ll=0;const fm:number[]=[],fp:number[]=[],pm:number[]=[],pp:number[]=[];
 y.forEach((v,t)=>{if(t)P+=q;pm.push(m);pp.push(P);if(v!==null){const e=v-m,S=P+r,K=P/S;ll-=.5*(Math.log(2*Math.PI*S)+e*e/S);m+=K*e;P=(1-K)**2*P+K*K*r;}fm.push(m);fp.push(P);});
 const sm=[...fm],sp=[...fp];for(let t=y.length-2;t>=0;t--){const J=fp[t]/pp[t+1];sm[t]=fm[t]+J*(sm[t+1]-pm[t+1]);sp[t]=fp[t]+J*J*(sp[t+1]-pp[t+1]);}
 return {fm,fp,sm,sp,ll};
}
export function gapData(){const r=rng(19),truth:number[]=[],obs:(number|null)[]=[];let x=r.normal();for(let t=0;t<80;t++){if(t)x+=Math.sqrt(.1)*r.normal();truth.push(x);const y=x+Math.sqrt(.5)*r.normal();obs.push(t>=25&&t<45?null:y);}return {truth,obs};}
export const gridN=25,xMin=-5,xMax=1,yMin=-2,yMax=2;
export const grid=Array.from({length:gridN*gridN},(_,k)=>{const i=k%gridN,j=Math.floor(k/gridN),lq=xMin+(xMax-xMin)*i/(gridN-1),lr=yMin+(yMax-yMin)*j/(gridN-1);return {i,j,lq,lr,ll:local(nile,Math.exp(lq),Math.exp(lr),10,100).ll};});
export const gridMax=Math.max(...grid.map(v=>v.ll)),gridMin=Math.min(...grid.map(v=>v.ll));
export const coords=(lq:number,lr:number):[number,number]=>[40+(lq-xMin)/(xMax-xMin)*300,210-(lr-yMin)/(yMax-yMin)*180];
