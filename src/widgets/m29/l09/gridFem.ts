import { triangle, type Point } from './lib';
export type Boundary='dirichlet'|'neumann'|'robin';

function inside(p:Point, polygon:Point[]) {
  let hit=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>p[1]) !== (b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}
function dist2(p:Point,a:Point,b:Point){
  const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy;
  const t=den?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/den)):0;
  return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dy)**2;
}
function nearestEdge(p:Point,polygons:Point[][]){
  let best=Infinity,key='0:0';
  polygons.forEach((poly,k)=>poly.forEach((a,i)=>{const d=dist2(p,a,poly[(i+1)%poly.length]);if(d<best){best=d;key=`${k}:${i}`;}}));
  return key;
}

function segmentsMeet(a:Point,b:Point,c:Point,d:Point) {
  const cross=(p:Point,q:Point,r:Point)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const on=(p:Point,q:Point,r:Point)=>Math.abs(cross(p,q,r))<1e-10 && r[0]>=Math.min(p[0],q[0])-1e-10 && r[0]<=Math.max(p[0],q[0])+1e-10 && r[1]>=Math.min(p[1],q[1])-1e-10 && r[1]<=Math.max(p[1],q[1])+1e-10;
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
  return (x*y<0 && z*w<0)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
function simple(poly:Point[]) {
  const m=poly.length;
  if(m<3 || Math.abs(poly.reduce((s,p,i)=>s+p[0]*poly[(i+1)%m][1]-p[1]*poly[(i+1)%m][0],0))<1e-10)return false;
  for(let i=0;i<m;i++){
    if(dist2(poly[i],poly[(i+1)%m],poly[(i+1)%m])<1e-20)return false;
    for(let j=i+1;j<m;j++)if(j!==i+1 && !(i===0&&j===m-1) && segmentsMeet(poly[i],poly[(i+1)%m],poly[j],poly[(j+1)%m]))return false;
  }
  return true;
}
function crossPolygons(a:Point[],b:Point[]) {
  return a.some((p,i)=>b.some((q,j)=>segmentsMeet(p,a[(i+1)%a.length],q,b[(j+1)%b.length])));
}
export function validContours(outer:Point[],holes:Point[][]) {
  const complete=holes.filter(h=>h.length>0);
  if(!simple(outer)||complete.some(h=>!simple(h)||!inside(h[0],outer)||crossPolygons(outer,h)))return false;
  return !complete.some((a,i)=>complete.slice(i+1).some(b=>crossPolygons(a,b)||inside(a[0],b)||inside(b[0],a)));
}

/** P1 sobre el dominio escalonado de celdas cuyo centro está dentro del polígono y fuera de los huecos. */
export function gridSolve(outer:Point[], holes:Point[][], n:number, bc:Record<string,Boundary>) {
  if(!validContours(outer,holes))return null;
  const polys=[outer,...holes], insideDomain=(p:Point)=>inside(p,outer)&&!holes.some(h=>h.length>=3&&inside(p,h));
  const active=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>insideDomain([(i+.5)/n,(j+.5)/n])));
  const nodes:Point[]=[], ids=new Map<string,number>(), tris:number[][]=[];
  const node=(i:number,j:number)=>{const key=`${i},${j}`;if(!ids.has(key)){ids.set(key,nodes.length);nodes.push([i/n,j/n]);}return ids.get(key)!;};
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(active[i][j]){
    const a=node(i,j),b=node(i+1,j),c=node(i+1,j+1),d=node(i,j+1);tris.push([a,b,c],[a,c,d]);
  }
  if(!tris.length)return null;
  const rows=nodes.map(()=>new Map<number,number>()), rhs=nodes.map(()=>0), dir=new Set<number>();
  const add=(i:number,j:number,v:number)=>rows[i].set(j,(rows[i].get(j)??0)+v);
  for(const ids3 of tris){const elem=triangle(ids3.map(i=>nodes[i]))!;ids3.forEach((i,a)=>{rhs[i]+=elem.area/3;ids3.forEach((j,b)=>add(i,j,elem.K[a][b]));});}
  let anchors=0;
  const edge=(a:number,b:number)=>{
    const pa=nodes[a],pb=nodes[b],mid:Point=[(pa[0]+pb[0])/2,(pa[1]+pb[1])/2];
    const key=nearestEdge(mid,polys),kind=bc[key]??(key.startsWith('0:')?'dirichlet':'neumann');
    if(kind==='dirichlet'){dir.add(a);dir.add(b);anchors++;}
    if(kind==='robin'){
      const len=Math.hypot(pa[0]-pb[0],pa[1]-pb[1]);add(a,a,len/3);add(a,b,len/6);add(b,a,len/6);add(b,b,len/3);anchors++;
    }
  };
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(active[i][j]){
    const a=node(i,j),b=node(i+1,j),c=node(i+1,j+1),d=node(i,j+1);
    if(j===0||!active[i][j-1])edge(a,b);
    if(i===n-1||!active[i+1][j])edge(b,c);
    if(j===n-1||!active[i][j+1])edge(c,d);
    if(i===0||!active[i-1][j])edge(d,a);
  }
  if(!anchors)return {nodes,tris,values:null,residual:Infinity,message:'Sin Dirichlet ni Robin: la fuente positiva es incompatible con Neumann nulo.'};
  const free=nodes.map((_,i)=>i).filter(i=>!dir.has(i));
  const x=nodes.map(()=>0), r=rhs.map((v,i)=>dir.has(i)?0:v), z=r.map((v,i)=>dir.has(i)?0:v/(rows[i].get(i)??1)), p=z.slice();
  let rz=free.reduce((s,i)=>s+r[i]*z[i],0), norm0=Math.sqrt(free.reduce((s,i)=>s+r[i]*r[i],0));
  let residual=norm0;
  for(let iter=0;iter<1500 && residual>1e-8*Math.max(norm0,1e-12);iter++){
    const Ap=nodes.map((_,i)=>dir.has(i)?0:[...rows[i]].reduce((s,[j,v])=>s+v*p[j],0));
    const denom=free.reduce((s,i)=>s+p[i]*Ap[i],0);if(!(denom>0))break;
    const a=rz/denom;free.forEach(i=>{x[i]+=a*p[i];r[i]-=a*Ap[i];});
    residual=Math.sqrt(free.reduce((s,i)=>s+r[i]*r[i],0));
    free.forEach(i=>{z[i]=r[i]/(rows[i].get(i)??1);});
    const next=free.reduce((s,i)=>s+r[i]*z[i],0), beta=rz===0?0:next/rz;
    free.forEach(i=>{p[i]=z[i]+beta*p[i];});rz=next;
  }
  if(!Number.isFinite(residual) || residual>1e-8*Math.max(norm0,1e-12))return {nodes,tris,values:null,residual,message:'El sistema no converge: revisa componentes y condiciones de borde.'};
  return {nodes,tris,values:x,residual,message:'Solución P1 sobre la malla escalonada.'};
}
