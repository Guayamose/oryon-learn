import type { Vec2 } from '@/widgets/kit';

export const lengths = [1.1,0.95,0.75];
export function arm(q:number[]): Vec2[] {
  let x=0,y=0,a=0;
  const points:Vec2[]=[[0,0]];
  q.forEach((angle,i)=>{a+=angle;x+=lengths[i]*Math.cos(a);y+=lengths[i]*Math.sin(a);points.push([x,y]);});
  return points;
}
export function jac(q:number[]): number[][] {
  const p=arm(q), tip=p[3];
  return [p.slice(0,3).map(v=>-(tip[1]-v[1])),p.slice(0,3).map(v=>tip[0]-v[0])];
}
export function gram(J:number[][]):[number,number,number] {
  return [J[0].reduce((s,v)=>s+v*v,0),J[0].reduce((s,v,i)=>s+v*J[1][i],0),J[1].reduce((s,v)=>s+v*v,0)];
}
export function eig(J:number[][]) {
  const [a,b,c]=gram(J), disc=Math.hypot(a-c,2*b), l1=(a+c+disc)/2, l2=Math.max(0,(a+c-disc)/2);
  return {l1,l2,angle:0.5*Math.atan2(2*b,a-c)};
}
/** Acción de la pseudoinversa o la inversa amortiguada de una matriz simétrica 2x2. */
export function solve2(a:number,b:number,c:number,e:Vec2,lambda:number):Vec2 {
  const phi=0.5*Math.atan2(2*b,a-c), cs=Math.cos(phi),sn=Math.sin(phi),disc=Math.hypot(a-c,2*b);
  const l1=(a+c+disc)/2,l2=Math.max(0,(a+c-disc)/2);
  const f=(l:number)=>lambda>0?1/(l+lambda*lambda):l>1e-8?1/l:0;
  const u=(cs*e[0]+sn*e[1])*f(l1),v=(-sn*e[0]+cs*e[1])*f(l2);
  return [cs*u-sn*v,sn*u+cs*v];
}
