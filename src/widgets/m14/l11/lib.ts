import {rng} from '@/widgets/kit';
type Params={pi:number[],A:number[][],B:number[][]};
export type CatState=Params&{ll:number};
const norm=(v:number[])=>{const s=v.reduce((a,b)=>a+b,0);return v.map(x=>x/s);};
const trueP:Params={pi:[.6,.4],A:[[.9,.1],[.2,.8]],B:[[.8,.2],[.25,.75]]};
export function catData(){const r=rng(17),choose=(p:number[])=>{let u=r.uniform();for(let i=0;i<p.length;i++){u-=p[i];if(u<0)return i;}return p.length-1;};return Array.from({length:12},()=>{let z=choose(trueP.pi);return Array.from({length:40},(_,t)=>{if(t)z=choose(trueP.A[z]);return choose(trueP.B[z]);});});}
export function catTrace(seed:number,steps=30){
 const R=rng(seed),data=catData(),pair=()=>norm([.2+R.uniform(),.2+R.uniform()]);
 let p:Params={pi:pair(),A:[pair(),pair()],B:[pair(),pair()]};const history:CatState[]=[];
 for(let it=0;it<=steps;it++){
  let ll=0;const init=[0,0],tr=[[0,0],[0,0]],emit=[[0,0],[0,0]];
  for(const y of data){const T=y.length,f:number[][]=[],c:number[]=[];
   let v=p.pi.map((x,j)=>x*p.B[j][y[0]]);c.push(v.reduce((a,b)=>a+b,0));f.push(v.map(x=>x/c[0]));
   for(let t=1;t<T;t++){v=p.pi.map((_,j)=>p.B[j][y[t]]*f[t-1].reduce((s,x,i)=>s+x*p.A[i][j],0));c.push(v.reduce((a,b)=>a+b,0));f.push(v.map(x=>x/c[t]));}
   ll+=c.reduce((s,x)=>s+Math.log(x),0);const b=Array.from({length:T},()=>[1,1]);
   for(let t=T-2;t>=0;t--)for(let i=0;i<2;i++)b[t][i]=p.A[i].reduce((s,a,j)=>s+a*p.B[j][y[t+1]]*b[t+1][j],0)/c[t+1];
   for(let t=0;t<T;t++){const g=norm(f[t].map((x,i)=>x*b[t][i]));if(t===0)for(let i=0;i<2;i++)init[i]+=g[i];for(let i=0;i<2;i++)emit[i][y[t]]+=g[i];}
   for(let t=0;t<T-1;t++){const x=p.A.map((row,i)=>row.map((a,j)=>f[t][i]*a*p.B[j][y[t+1]]*b[t+1][j])),z=x.flat().reduce((a,b)=>a+b,0);for(let i=0;i<2;i++)for(let j=0;j<2;j++)tr[i][j]+=x[i][j]/z;}
  }
  history.push({pi:[...p.pi],A:p.A.map(x=>[...x]),B:p.B.map(x=>[...x]),ll});
  p={pi:norm(init),A:tr.map(norm),B:emit.map(norm)};
 }
 return history;
}
export function nbinomProb(d:number,r:number,p:number){
 // P(D=d) para D=1+NB(r,p), con r posiblemente real y soporte d>=1.
 let lg=0;for(let k=0;k<d-1;k++)lg+=Math.log(r+k)-Math.log(k+1);
 return Math.exp(lg+r*Math.log(p)+(d-1)*Math.log1p(-p));
}
