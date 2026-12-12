import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, r2, num } from '@/widgets/kit';

type P = [number,number,number];
const side=6, dt=0.01, radius=0.58;
const edges:number[][]=[];
for(let i=0;i<side;i++) for(let j=0;j<side;j++) {
  const k=i*side+j;
  if(i+1<side) edges.push([k,k+side]);
  if(j+1<side) edges.push([k,k+1]);
}
const norm=(p:P)=>Math.hypot(...p);

/** Simulación explícita de una tela de resortes y contacto de penalización con una esfera. */
function simulate(mesh:boolean,world:boolean) {
  const x:P[]=Array.from({length:side*side},(_,k)=>[(k%side-2.5)*0.25,(Math.floor(k/side)-2.5)*0.25,1.3]);
  const v:P[]=x.map(()=>[0,0,0]);
  const pinned=new Set([0,side-1]);
  const snapshots:P[][]=[x.map(p=>[...p] as P)];
  for(let step=0;step<240;step++) {
    const force:P[]=x.map((_,i)=>[0,0,-1]);
    if(mesh) for(const [a,b] of edges) {
      const r=x[b].map((val,k)=>val-x[a][k]) as P;
      const length=Math.max(norm(r),1e-9);
      const speed=r.reduce((sum,val,k)=>sum+val*(v[b][k]-v[a][k]),0)/length;
      const strength=65*(length-0.25)+1.2*speed;
      for(let k=0;k<3;k++){const f=strength*r[k]/length;force[a][k]+=f;force[b][k]-=f;}
    }
    if(world) x.forEach((p,i)=>{
      const d=norm(p);
      if(d<radius && d>1e-9) for(let k=0;k<3;k++) force[i][k]+=160*(radius-d)*p[k]/d;
    });
    x.forEach((p,i)=>{if(!pinned.has(i)) for(let k=0;k<3;k++){v[i][k]=(v[i][k]+dt*force[i][k])*0.997;p[k]+=dt*v[i][k];}});
    snapshots.push(x.map(p=>[...p] as P));
  }
  return snapshots;
}

export default function ClothEdges({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [mesh,setMesh]=useState(true), [world,setWorld]=useState(true), [step,setStep]=useState(140), [view,setView]=useState(-0.7);
  const frames=useMemo(()=>simulate(mesh,world),[mesh,world]);
  const x=frames[step];
  const project=([a,b,c]:P)=>{
    const h=-Math.sin(view)*a+Math.cos(view)*b, d=Math.cos(view)*a+Math.sin(view)*b;
    return [r2(210+140*h),r2(220-140*(0.8*c-0.6*d))];
  };
  const p=x.map(project), origin=project([0,0,0]);
  const contacts=x.reduce((s,v)=>s+(norm(v)<radius?1:0),0);
  return <Widget locale={locale} hint={en?"Move time and disable each interaction to observe its effect on the spring model.":"Mueve el tiempo y desactiva cada interacción para observar el efecto en el modelo de resortes."} onReset={()=>{setMesh(true);setWorld(true);setStep(140);setView(-0.7);}}
    controls={<><Toggle label={en?"Mesh forces":"Fuerzas de malla"} checked={mesh} onChange={setMesh}/><Toggle label={en?"Sphere contact":"Contacto con esfera"} checked={world} onChange={setWorld}/>
      <Slider label={en?"Step":"Paso"} value={step} min={0} max={240} step={1} onChange={setStep}/><Slider label={en?"Camera rotation":"Giro de cámara"} value={view} min={-3.1} max={3.1} step={0.05} onChange={setView}/></>}
    readouts={<><Readout label={en?"Simulated time":"Tiempo simulado"} value={`${num(step*dt,2)} s`}/><Readout label={en?"Vertices inside sphere":"Vértices dentro de la esfera"} value={String(contacts)}/></>}>
    <Legend items={[{label:en?'material mesh':'malla material',color:'var(--viz-1)',kind:'line'},{label:en?'contact':'contacto',color:'var(--viz-2)',kind:'dash'}]}/>
    <svg viewBox="0 0 420 340" style={{width:'100%',display:'block'}} role="img" aria-label={en?"Spring cloth falling onto a sphere":"Tela de resortes que cae sobre una esfera"}>
      <circle cx={origin[0]} cy={origin[1]} r={r2(radius*140)} fill="var(--brand-soft)" stroke="var(--viz-axis)"/>
      {mesh && edges.map(([a,b],i)=><line key={i} x1={p[a][0]} y1={p[a][1]} x2={p[b][0]} y2={p[b][1]} stroke="var(--viz-1)" strokeWidth="1.5"/>)}
      {world && x.map((v,i)=>norm(v)<radius?<line key={i} x1={p[i][0]} y1={p[i][1]} x2={origin[0]} y2={origin[1]} stroke="var(--viz-2)" strokeWidth="1" strokeDasharray="4 3"/>:null)}
      {p.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={3} fill="var(--viz-1)"/>)}
    </svg>
  </Widget>;
}
