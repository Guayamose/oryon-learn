import {rng} from '@/widgets/kit';
export type Mat=number[][];
export const transpose=(A:Mat)=>A[0].map((_,j)=>A.map(r=>r[j]));
export const mul=(A:Mat,B:Mat)=>A.map(r=>B[0].map((_,j)=>r.reduce((s,v,k)=>s+v*B[k][j],0)));
export const add=(A:Mat,B:Mat)=>A.map((r,i)=>r.map((v,j)=>v+B[i][j]));
export const eye=(n:number)=>Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
export function track1(q:number,r:number,n=100){
 const rand=rng(91),truth:number[]=[],obs:number[]=[];let x=0;
 for(let t=0;t<n;t++){x+=t<35?.12:t<65?-.17:.22;truth.push(x);obs.push(x+.65*rand.normal());}
 let m=0,P=2;const mean:number[]=[],sd:number[]=[],innov:number[]=[],nis:number[]=[];
 for(let t=0;t<n;t++){if(t)P+=q;const v=obs[t]-m,S=P+r,K=P/S;m+=K*v;P=(1-K)**2*P+K*K*r;mean.push(m);sd.push(Math.sqrt(P));innov.push(v/Math.sqrt(S));nis.push(v*v/S);}
 return {truth,obs,mean,sd,innov,nis};
}
export function innovations(q:number,n=200){
 const r=rng(53),x:number[]=[],y:number[]=[];let z=r.normal();
 for(let t=0;t<n;t++){if(t)z+=Math.sqrt(.1)*r.normal();x.push(z);y.push(z+r.normal());}
 let m=0,P=1;const v:number[]=[],nis:number[]=[];
 for(let t=0;t<n;t++){if(t)P+=q;const e=y[t]-m,S=P+1,K=P/S;v.push(e/Math.sqrt(S));nis.push(e*e/S);m+=K*e;P=(1-K)**2*P+K*K;}
 const avg=v.reduce((s,a)=>s+a,0)/n,den=v.reduce((s,a)=>s+(a-avg)**2,0);
 const acf=Array.from({length:10},(_,k)=>{const lag=k+1;return v.slice(lag).reduce((s,a,i)=>s+(a-avg)*(v[i]-avg),0)/den;});
 return {y,v,nis,acf,mean:nis.reduce((a,b)=>a+b,0)/n};
}
export function inverse2(S:Mat){const d=S[0][0]*S[1][1]-S[0][1]*S[1][0];return [[S[1][1]/d,-S[0][1]/d],[-S[1][0]/d,S[0][0]/d]];}
export function track2(occluded:boolean){
 const rand=rng(42),F=[[1,0,1,0],[0,1,0,1],[0,0,1,0],[0,0,0,1]],H=[[1,0,0,0],[0,1,0,0]],R=[[.64,0],[0,.64]],Htr=transpose(H),Ftr=transpose(F);
 const ux=1/Math.sqrt(1.16),uy=.4/Math.sqrt(1.16),G=[[.5,0],[0,.5],[1,0],[0,1]],V=[[.04*ux*ux+.003*uy*uy,(.04-.003)*ux*uy],[(.04-.003)*ux*uy,.04*uy*uy+.003*ux*ux]],Q=mul(mul(G,V),transpose(G));
 let m=[[0],[0],[1],[.4]],P=[[2,0,0,0],[0,2,0,0],[0,0,.3,0],[0,0,0,.3]];
 const out:{truth:number[],obs:number[],mean:number[],pred:number[],prior:Mat,post:Mat,missing:boolean}[]=[];
 for(let t=0;t<=60;t++){
  if(t){m=mul(F,m);P=add(mul(mul(F,P),Ftr),Q);}
  const prior=P.map(row=>[...row]),pred=m.map(v=>v[0]),truth=[t,.4*t],y=[[truth[0]+.8*rand.normal()],[truth[1]+.8*rand.normal()]],missing=occluded&&t>=20&&t<=40;
  if(!missing){const S=add(mul(mul(H,P),Htr),R),K=mul(mul(P,Htr),inverse2(S)),e=y.map((v,i)=>[v[0]-mul(H,m)[i][0]]);m=add(m,mul(K,e));const KH=mul(K,H),I=eye(4),J=I.map((row,i)=>row.map((v,j)=>v-KH[i][j]));P=add(mul(mul(J,P),transpose(J)),mul(mul(K,R),transpose(K)));}
  out.push({truth,obs:y.map(v=>v[0]),mean:m.map(v=>v[0]),pred,prior,post:P.map(row=>[...row]),missing});
 }return out;
}
export function ellipse(mx:number,my:number,P:Mat,scale=2.448):[number,number][]{const a=Math.sqrt(Math.max(P[0][0],0)),b=P[1][0]/a,c=Math.sqrt(Math.max(P[1][1]-b*b,0));return Array.from({length:101},(_,i)=>{const t=i*2*Math.PI/100;return [mx+scale*a*Math.cos(t),my+scale*(b*Math.cos(t)+c*Math.sin(t))];});}
