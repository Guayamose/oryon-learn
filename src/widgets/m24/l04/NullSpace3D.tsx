import { useMemo, useState } from 'react';
import { Widget, Slider, Toggle, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Curve3D, Points3D } from '@/widgets/kit/Scene3D';

type M3=number[][];
const axes:Vec3[]=[[0,0,1],[0,1,0],[0,1,0],[1,0,0],[0,1,0],[1,0,0],[0,0,1]];
const links:Vec3[]=[[0,0,0.4],[0.35,0,0],[0.4,0,0],[0.25,0,0],[0.25,0,0],[0.18,0,0],[0.12,0,0]];
const obstacle:Vec3=[0.65,0.2,0.8];
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a:Vec3,b:Vec3):Vec3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const mv=(A:M3,v:Vec3):Vec3=>A.map(row=>dot(row as Vec3,v)) as Vec3;
const mul=(A:M3,B:M3):M3=>A.map(row=>B[0].map((_,j)=>row.reduce((s,v,k)=>s+v*B[k][j],0)));
const transpose=(A:M3):M3=>A[0].map((_,j)=>A.map(row=>row[j]));
function rot(axis:Vec3,q:number):M3 {
  const [x,y,z]=axis,c=Math.cos(q),s=Math.sin(q),d=1-c;
  return [[c+x*x*d,x*y*d-z*s,x*z*d+y*s],[y*x*d+z*s,c+y*y*d,y*z*d-x*s],[z*x*d-y*s,z*y*d+x*s,c+z*z*d]];
}
function state(q:number[]){
  let R:M3=[[1,0,0],[0,1,0],[0,0,1]],p:Vec3=[0,0,0];
  const points:Vec3[]=[p], origins:Vec3[]=[], dirs:Vec3[]=[];
  for(let i=0;i<7;i++){origins.push(p);dirs.push(mv(R,axes[i]));R=mul(R,rot(axes[i],q[i]));p=add(p,mv(R,links[i]));points.push(p);}
  const J=Array.from({length:6},()=>Array(7).fill(0));
  for(let j=0;j<7;j++){const lin=cross(dirs[j],sub(p,origins[j]));for(let k=0;k<3;k++){J[k][j]=lin[k];J[k+3][j]=dirs[j][k];}}
  return {R,p,points,origins,dirs,J};
}
function solve(A:number[][],b:number[]){
  const n=b.length, M=A.map((row,i)=>[...row,b[i]]);
  for(let j=0;j<n;j++){
    let k=j;for(let i=j+1;i<n;i++)if(Math.abs(M[i][j])>Math.abs(M[k][j]))k=i;
    [M[j],M[k]]=[M[k],M[j]];const d=M[j][j];
    for(let c=j;c<=n;c++)M[j][c]/=d;
    for(let i=0;i<n;i++)if(i!==j){const f=M[i][j];for(let c=j;c<=n;c++)M[i][c]-=f*M[j][c];}
  }
  return M.map(row=>row[n]);
}
function path(avoid:boolean){
  let q=[0.2,-0.6,1.1,0.4,-0.7,0.5,0.2];const target=state(q), frames=[target];
  for(let step=0;step<45;step++){
    const s=state(q),J=s.J, elbow=s.points[4], away=sub(elbow,obstacle),norm=Math.hypot(...away)||1;
    const g=Array(7).fill(0);g[3]=1;
    if(avoid)for(let j=0;j<4;j++)g[j]+=1.2*dot(away,cross(s.dirs[j],sub(elbow,s.origins[j])))/norm;
    const A=Array.from({length:6},(_,i)=>Array.from({length:6},(_,k)=>J[i].reduce((a,v,j)=>a+v*J[k][j],0)+(i===k?1e-4:0)));
    const jg=J.map(row=>row.reduce((a,v,j)=>a+v*g[j],0)), projection=solve(A,jg);
    const nullStep=g.map((v,j)=>v-J.reduce((a,row,i)=>a+row[j]*projection[i],0));
    const D=mul(target.R,transpose(s.R)), error=[...sub(target.p,s.p),(D[2][1]-D[1][2])/2,(D[0][2]-D[2][0])/2,(D[1][0]-D[0][1])/2];
    const correction=solve(A,error), dq=q.map((_,j)=>0.035*nullStep[j]+0.6*J.reduce((a,row,i)=>a+row[j]*correction[i],0));
    q=q.map((v,j)=>v+Math.max(-0.08,Math.min(0.08,dq[j])));frames.push(state(q));
  }
  return {frames,target};
}
/** Un brazo espacial de siete ejes se mueve con proyección de tarea secundaria y corrección de pose. */
export default function NullSpace3D({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [step,setStep]=useState(20),[avoid,setAvoid]=useState(false), theme=useThemeTokens();
  const data=useMemo(()=>path(avoid),[avoid]), s=data.frames[step], elbow=s.points[4];
  const drift=Math.hypot(...sub(s.p,data.target.p)), separation=Math.hypot(...sub(elbow,obstacle));
  const relative=mul(data.target.R,transpose(s.R));
  const angular=Math.acos(Math.max(-1,Math.min(1,(relative[0][0]+relative[1][1]+relative[2][2]-1)/2)));
  return <Widget hint={english ? 'Move along the null-space path and enable obstacle separation. Correction approximately maintains the pose; watch the drift.' : 'Desplaza el recorrido nulo y activa la separación del obstáculo. La corrección mantiene la pose aproximadamente; vigila la deriva.'} onReset={()=>{setStep(20);setAvoid(false)}}
    controls={<><Slider label={english ? 'Step' : 'Paso'} value={step} min={0} max={45} step={1} onChange={setStep}/><Toggle label={english ? 'Move elbow away from obstacle' : 'Alejar codo del obstáculo'} checked={avoid} onChange={setAvoid}/></>}
    readouts={<><Readout label={english ? 'Position drift' : 'Deriva de posición'} value={num(drift,4)}/><Readout label={english ? 'Angular drift (rad)' : 'Deriva angular (rad)'} value={num(angular,4)}/><Readout label={english ? 'Elbow distance' : 'Distancia del codo'} value={num(separation,3)}/></>}>
    <Legend items={[{label:(english ? 'Seven-axis arm' : 'Brazo de 7 ejes'),color:'var(--viz-1)',kind:'line'},{label:(english ? 'Elbow path' : 'Recorrido del codo'),color:'var(--viz-3)',kind:'line'},{label:(english ? 'Hand target' : 'Objetivo de mano'),color:'var(--viz-5)',kind:'dot'},{label:(english ? 'Obstacle' : 'Obstáculo'),color:'var(--viz-8)',kind:'dot'}]}/>
    <Scene3D height={360} extent={1} camera={[3,-4,3]} ariaLabel={english ? 'Spatial seven-joint arm with fixed final pose' : 'Brazo espacial de siete articulaciones con pose final fijada'}><Curve3D points={data.frames.slice(0,step+1).map(frame=>frame.points[4])} color={theme.viz[2]} width={2}/><Curve3D points={s.points} color={theme.viz[0]} width={3}/><Points3D points={s.points} color={theme.viz[0]} size={0.065}/><Points3D points={[data.target.p]} color={theme.viz[4]} size={0.1}/><Points3D points={[obstacle]} color={theme.viz[7]} size={0.13}/></Scene3D>
  </Widget>;
}
