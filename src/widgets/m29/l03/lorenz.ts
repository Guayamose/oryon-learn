export type V3=[number,number,number];
export const lorenz=(p:V3):V3=>[10*(p[1]-p[0]),p[0]*(28-p[2])-p[1],p[0]*p[1]-8*p[2]/3];
const plus=(a:V3,b:V3,s:number):V3=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
export function rk4(x:V3,h:number):V3{
 const a=lorenz(x),b=lorenz(plus(x,a,h/2)),c=lorenz(plus(x,b,h/2)),d=lorenz(plus(x,c,h));
 return [0,1,2].map(i=>x[i]+h*(a[i]+2*b[i]+2*c[i]+d[i])/6) as V3;
}
export function trajectory(initial:V3,steps:number,h=.01):V3[]{
 const out:V3[]=[initial];let x=initial;
 for(let i=0;i<steps;i++){x=rk4(x,h);out.push(x);}return out;
}
export const project=(p:V3):V3=>[p[0]/12,p[1]/12,(p[2]-25)/12];
export const separation=(a:V3,b:V3)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const jacAction=(p:V3,v:V3):V3=>[-10*v[0]+10*v[1],(28-p[2])*v[0]-v[1]-p[0]*v[2],p[1]*v[0]+p[0]*v[1]-8*v[2]/3];
const addCols=(a:V3[],b:V3[],s:number)=>a.map((v,i)=>plus(v,b[i],s));
export function tangentStep(x:V3,Q:V3[],h:number):[V3,V3[]]{
 const a=lorenz(x),A=Q.map(v=>jacAction(x,v));
 const xb=plus(x,a,h/2),qb=addCols(Q,A,h/2),b=lorenz(xb),B=qb.map(v=>jacAction(xb,v));
 const xc=plus(x,b,h/2),qc=addCols(Q,B,h/2),c=lorenz(xc),C=qc.map(v=>jacAction(xc,v));
 const xd=plus(x,c,h),qd=addCols(Q,C,h),d=lorenz(xd),D=qd.map(v=>jacAction(xd,v));
 const next=[0,1,2].map(i=>x[i]+h*(a[i]+2*b[i]+2*c[i]+d[i])/6) as V3;
 return [next,Q.map((v,j)=>[0,1,2].map(i=>v[i]+h*(A[j][i]+2*B[j][i]+2*C[j][i]+D[j][i])/6) as V3)];
}
export function qrRecords(){
 let x:V3=[1,1,1];for(let i=0;i<1000;i++)x=rk4(x,.01);
 let q:V3[]=[[1,0,0],[0,1,0],[0,0,1]],s=[0,0,0];
 const out:{x:V3,before:V3[],after:V3[],rates:V3,time:number}[]=[];
 for(let k=1;k<=300;k++){
  for(let j=0;j<10;j++)[x,q]=tangentStep(x,q,.01);
  const before=q.map(v=>[...v] as V3), next:V3[]=[];
  for(let j=0;j<3;j++){
   let v=q[j];for(const u of next){const dot=v.reduce((z,x,i)=>z+x*u[i],0);v=plus(v,u,-dot);}
   const len=Math.hypot(...v);s[j]+=Math.log(len);next.push(v.map(t=>t/len) as V3);
  }
  q=next;out.push({x,before,after:next,rates:s.map(z=>z/(k*.1)) as V3,time:k*.1});
 }
 return out;
}
