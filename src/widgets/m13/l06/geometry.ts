export type Point={x:number,y:number};
const EPS=1e-8;
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const close=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)<EPS;
export function hull(ps:Point[]):Point[]{
  const p=[...ps].sort((a,b)=>a.x-b.x||a.y-b.y).filter((v,i,a)=>!i||!close(v,a[i-1]));
  if(p.length<=2)return p;
  const half=(a:Point[])=>{const s:Point[]=[];for(const v of a){while(s.length>=2&&cross(s[s.length-2],s[s.length-1],v)<=EPS)s.pop();s.push(v);}return s;};
  return [...half(p).slice(0,-1),...half([...p].reverse()).slice(0,-1)];
}
function onSegment(p:Point,a:Point,b:Point){return Math.abs(cross(a,b,p))<EPS&&p.x>=Math.min(a.x,b.x)-EPS&&p.x<=Math.max(a.x,b.x)+EPS&&p.y>=Math.min(a.y,b.y)-EPS&&p.y<=Math.max(a.y,b.y)+EPS;}
export function inside(p:Point,poly:Point[]){
  if(!poly.length)return false;if(poly.length===1)return close(p,poly[0]);if(poly.length===2)return onSegment(p,poly[0],poly[1]);
  return poly.every((a,i)=>cross(a,poly[(i+1)%poly.length],p)>=-EPS);
}
const edges=(p:Point[])=>p.length<2?[]:p.length===2?[[p[0],p[1]]]:p.map((a,i)=>[a,p[(i+1)%p.length]]);
function intersection(a:Point,b:Point,c:Point,d:Point):Point|null{
  const u={x:b.x-a.x,y:b.y-a.y},v={x:d.x-c.x,y:d.y-c.y},den=u.x*v.y-u.y*v.x;
  if(Math.abs(den)<EPS){for(const p of [a,b,c,d])if(onSegment(p,a,b)&&onSegment(p,c,d))return p;return null;}
  const t=((c.x-a.x)*v.y-(c.y-a.y)*v.x)/den,s=((c.x-a.x)*u.y-(c.y-a.y)*u.x)/den;
  return t>=-EPS&&t<=1+EPS&&s>=-EPS&&s<=1+EPS?{x:a.x+t*u.x,y:a.y+t*u.y}:null;
}
export function hullIntersection(a:Point[],b:Point[]):Point|null{
  for(const p of a)if(inside(p,b))return p;for(const p of b)if(inside(p,a))return p;
  for(const [x,y] of edges(a))for(const [z,w] of edges(b)){const p=intersection(x,y,z,w);if(p)return p;}
  return null;
}
export function radon(points:Point[]){
  const all=(1<<points.length)-1;
  for(let m=1;m<all;m++){const A=hull(points.filter((_,i)=>m&(1<<i))),B=hull(points.filter((_,i)=>!(m&(1<<i))));const hit=hullIntersection(A,B);if(hit)return {mask:m,A,B,hit};}
  return null;
}
export function halfspace(points:Point[],mask:number){
  const pos=points.filter((_,i)=>mask&(1<<i)),neg=points.filter((_,i)=>!(mask&(1<<i)));
  if(!pos.length||!neg.length)return {constant:pos.length?'todos positivos':'todos negativos'};
  const angles:number[]=[];
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){const dx=points[j].x-points[i].x,dy=points[j].y-points[i].y;if(Math.hypot(dx,dy)>EPS){const a=(Math.atan2(dy,dx)+Math.PI/2+2*Math.PI)%(2*Math.PI);angles.push(a,(a+Math.PI)%(2*Math.PI));}}
  angles.sort((a,b)=>a-b);
  if(!angles.length)return null;
  for(let i=0;i<angles.length;i++){
    const a=angles[i],b=i+1<angles.length?angles[i+1]:angles[0]+2*Math.PI,theta=(a+b)/2, nx=Math.cos(theta),ny=Math.sin(theta);
    const p=Math.min(...pos.map(z=>nx*z.x+ny*z.y)),q=Math.max(...neg.map(z=>nx*z.x+ny*z.y));
    if(p-q>EPS)return {nx,ny,t:(p+q)/2};
  }
  return null;
}
export function rectangle(points:Point[],mask:number){
  const pos=points.filter((_,i)=>mask&(1<<i)),neg=points.filter((_,i)=>!(mask&(1<<i)));
  if(!pos.length)return {empty:true};
  const l=Math.min(...pos.map(p=>p.x)),r=Math.max(...pos.map(p=>p.x)),b=Math.min(...pos.map(p=>p.y)),t=Math.max(...pos.map(p=>p.y));
  return neg.some(p=>p.x>=l-EPS&&p.x<=r+EPS&&p.y>=b-EPS&&p.y<=t+EPS)?null:{l,r,b,t};
}
/** Recorta el conjunto de centros por cada desigualdad de distancia positiva < negativa. */
export function disk(points:Point[],mask:number){
  const pos=points.filter((_,i)=>mask&(1<<i)),neg=points.filter((_,i)=>!(mask&(1<<i)));
  if(!pos.length)return {empty:true};
  if(!neg.length){const c=pos[0];return {cx:c.x,cy:c.y,r:Math.max(...pos.map(p=>Math.hypot(p.x-c.x,p.y-c.y)))+.01};}
  let poly:Point[]=[{x:-10000,y:-10000},{x:10000,y:-10000},{x:10000,y:10000},{x:-10000,y:10000}];
  for(const p of pos)for(const q of neg){
    const a=2*(p.x-q.x),b=2*(p.y-q.y),t=p.x*p.x+p.y*p.y-q.x*q.x-q.y*q.y+1e-8;
    const f=(v:Point)=>a*v.x+b*v.y-t,next:Point[]=[];
    for(let i=0;i<poly.length;i++){const A=poly[i],B=poly[(i+1)%poly.length],fa=f(A),fb=f(B);if(fa>=0)next.push(A);if((fa>=0)!==(fb>=0)){const z=fa/(fa-fb);next.push({x:A.x+z*(B.x-A.x),y:A.y+z*(B.y-A.y)});}}
    poly=next;if(!poly.length)return null;
  }
  const cx=poly.reduce((a,p)=>a+p.x,0)/poly.length,cy=poly.reduce((a,p)=>a+p.y,0)/poly.length;
  const maxP=Math.max(...pos.map(p=>Math.hypot(p.x-cx,p.y-cy))),minN=Math.min(...neg.map(p=>Math.hypot(p.x-cx,p.y-cy)));
  return minN-maxP>1e-10?{cx,cy,r:(maxP+minN)/2}:null;
}
export function convex(points:Point[],mask:number){
  const pos=points.filter((_,i)=>mask&(1<<i)),neg=points.filter((_,i)=>!(mask&(1<<i))),H=hull(pos);
  return neg.some(p=>inside(p,H))?null:{H};
}
