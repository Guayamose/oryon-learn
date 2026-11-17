type V=[number,number];
const f=(x:V,b:number):V=>[1-(b+1)*x[0]+x[0]*x[0]*x[1],b*x[0]-x[0]*x[0]*x[1]];
function step(x:V,b:number,h:number):V{
 const a=f(x,b),add=(v:V,w:V,s:number):V=>[v[0]+s*w[0],v[1]+s*w[1]],bb=f(add(x,a,h/2),b),c=f(add(x,bb,h/2),b),d=f(add(x,c,h),b);
 return [x[0]+h*(a[0]+2*bb[0]+2*c[0]+d[0])/6,x[1]+h*(a[1]+2*bb[1]+2*c[1]+d[1])/6];
}
function integrate(b:number,y:number,T:number){
 let x:V=[1,y],min=1,max=1;const n=400,h=T/n;
 for(let i=0;i<n;i++){x=step(x,b,h);min=Math.min(min,x[0]);max=Math.max(max,x[0]);}
 return {r:[x[0]-1,x[1]-y] as V,amplitude:max-min};
}
function cycle(b:number,seed:V){
 let [y,T]=seed;
 for(let i=0;i<12;i++){
  const result=integrate(b,y,T),r=result.r;
  if(Math.hypot(...r)<1e-8 && result.amplitude>.03)return {b,y,T,amplitude:result.amplitude,residual:Math.hypot(...r)};
  const h=1e-5,a=integrate(b,y+h,T).r,c=integrate(b,y,T+h).r;
  const A=(a[0]-r[0])/h,B=(c[0]-r[0])/h,C=(a[1]-r[1])/h,D=(c[1]-r[1])/h,det=A*D-B*C;
  if(Math.abs(det)<1e-10)return null;
  const dy=(D*r[0]-B*r[1])/det,dT=(A*r[1]-C*r[0])/det;
  y-=dy;T-=dT;
  if(!Number.isFinite(y+T)||T<1||T>20)return null;
 }
 return null;
}
export function cycles(){
 const initial=cycle(2.3,[2.96,6.43]);if(!initial)return [];
 const result=[initial];
 for(const direction of [-1,1]){
  let prev=initial;
  for(let k=1;k<=28;k++){
   const b=2.3+direction*k*.025;if(b<=2.025||b>3)break;
   const next=cycle(b,[prev.y,prev.T]);if(!next)break;result.push(next);prev=next;
  }
 }
 return result.sort((a,b)=>a.b-b.b);
}
