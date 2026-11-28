import {useMemo,useState} from 'react';
import {Widget,Select,Button,Readout,useThemeTokens,useNarrow,type Vec3} from '@/widgets/kit';
import {Scene3D,Surface,Curve3D,Points3D} from '@/widgets/kit/Scene3D';
const N=60,END=6,TRUE_W=4.2,TRUE_D=.12;
const times=Array.from({length:N},(_,i)=>END*i/(N-1));
const data=times.map(t=>Math.exp(-TRUE_D*t)*Math.cos(TRUE_W*t));
function leastSquares(rows:number[][],rhs:number[],n:number){
 const q:number[][]=[],R=Array.from({length:n},()=>Array(n).fill(0));
 for(let j=0;j<n;j++){
  let v=rows.map(r=>r[j]);
  for(let k=0;k<j;k++){R[k][j]=v.reduce((s,x,i)=>s+x*q[k][i],0);v=v.map((x,i)=>x-R[k][j]*q[k][i]);}
  R[j][j]=Math.hypot(...v);if(R[j][j]<1e-12)return Array(n).fill(0);q.push(v.map(x=>x/R[j][j]));
 }
 const out=Array(n).fill(0);
 for(let j=n-1;j>=0;j--){const y=q[j].reduce((s,x,i)=>s+x*rhs[i],0);out[j]=(y-R[j].slice(j+1).reduce((s,x,k)=>s+x*out[j+1+k],0))/R[j][j];}
 return out;
}
function residual(w:number,d:number,segments:number){
 const n=2*segments,dt=END/segments,rows:number[][]=[],rhs:number[]=[];
 for(let i=0;i<N;i++){const s=Math.min(segments-1,Math.floor(times[i]/dt)),t=times[i]-s*dt,row=Array(n).fill(0),scale=Math.exp(-d*t)/Math.sqrt(N);row[2*s]=scale*Math.cos(w*t);row[2*s+1]=scale*Math.sin(w*t);rows.push(row);rhs.push(data[i]/Math.sqrt(N));}
 const penalty=.3,weight=Math.sqrt(penalty/Math.max(segments-1,1)),decay=Math.exp(-d*dt),c=Math.cos(w*dt),s=Math.sin(w*dt);
 for(let j=0;j<segments-1;j++){
  const r1=Array(n).fill(0),r2=Array(n).fill(0);
  r1[2*j]=-weight*decay*c;r1[2*j+1]=-weight*decay*s;r1[2*(j+1)]=weight;
  r2[2*j]=weight*decay*s;r2[2*j+1]=-weight*decay*c;r2[2*(j+1)+1]=weight;
  rows.push(r1,r2);rhs.push(0,0);
 }
 const z=leastSquares(rows,rhs,n);
 return rows.map((r,i)=>r.reduce((sum,v,j)=>sum+v*z[j],0)-rhs[i]);
}
const loss=(w:number,d:number,s:number)=>residual(w,d,s).reduce((sum,v)=>sum+v*v,0);
function trajectory(segments:number){
 let w=5.5,d=.3,damping=.01;const path:[number,number,number][]=[];
 for(let it=0;it<18;it++){
  const r=residual(w,d,segments),e=1e-4,rw=residual(w+e,d,segments),rd=residual(w,d+e,segments);
  const jw=rw.map((x,i)=>(x-r[i])/e),jd=rd.map((x,i)=>(x-r[i])/e);
  const dot=(x:number[],y:number[])=>x.reduce((a,v,i)=>a+v*y[i],0);
  const h11=dot(jw,jw)+damping,h12=dot(jw,jd),h22=dot(jd,jd)+damping,det=h11*h22-h12*h12;
  const g1=dot(jw,r),g2=dot(jd,r),dw=(-h22*g1+h12*g2)/det,dd=(h12*g1-h11*g2)/det;
  const nw=Math.max(2,Math.min(8,w+dw)),nd=Math.max(0,Math.min(.8,d+dd)),old=dot(r,r),next=loss(nw,nd,segments);
  path.push([w-5,(d-.4)*7.5,Math.min(3*old,3)+.025]);
  if(next<old){w=nw;d=nd;damping=Math.max(1e-6,damping/2);}else damping*=4;
 }
 path.push([w-5,(d-.4)*7.5,Math.min(3*loss(w,d,segments),3)+.025]);return {path,w,d,value:loss(w,d,segments)};
}
/** Superficie y trayectoria LM calculadas de un oscilador, con estados de disparo perfilados. */
export default function CalibrationLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en=locale==='en';
 const [segments,setSegments]=useState('1'),[shown,setShown]=useState(false),s=Number(segments),tokens=useThemeTokens(),narrow=useNarrow();
 const f=useMemo(()=>(x:number,y:number)=>Math.min(3*loss(x+5,y/7.5+.4,s),3),[s]);
 const result=useMemo(()=>trajectory(s),[s]);
 return <Widget layout="bottom" hint={en?'Change segments and run LM from the same initialization. Continuity has a finite penalty: less relief does not guarantee convexity or a global minimum.':'Cambia los tramos y ejecuta LM desde la misma inicialización. La continuidad tiene penalización finita: menos relieve no garantiza convexidad ni un mínimo global.'} onReset={()=>{setSegments('1');setShown(false);}} controls={<><Select label={en?'Number of segments':'Número de tramos'} value={segments} options={[{value:'1',label:en?'1: single shooting':'1: disparo simple'},{value:'2',label:en?'2 segments':'2 tramos'},{value:'4',label:en?'4 segments':'4 tramos'}]} onChange={v=>{setSegments(v);setShown(false);}}/><Button onClick={()=>setShown(true)}>{en?'Run LM':'Ejecutar LM'}</Button></>} readouts={<><Readout label={en?'Initial ω, d':'Inicial ω, d'} value="5.5, 0.30"/><Readout label="Final ω, d" value={shown?result.w.toFixed(3)+', '+result.d.toFixed(3):(en?'not run':'sin ejecutar')}/><Readout label={en?'Final objective':'Objetivo final'} value={shown?result.value.toExponential(2):(en?'not run':'sin ejecutar')}/></>}>
  <Scene3D height={340} extent={3} camera={narrow?[8,-9,7]:[6,-7,5]} ariaLabel={en?'Oscillator calibration loss surface':'Superficie de la pérdida de calibración de un oscilador'}>
   <Surface f={f} x={[-3,3]} y={[-3,3]} resolution={26} colors={[tokens.viz[0],tokens.viz[4]]} opacity={.85}/>
   {shown&&<><Curve3D points={result.path as Vec3[]} color={tokens.ink} width={3}/><Points3D points={[result.path[0],result.path[result.path.length-1]] as Vec3[]} color={tokens.viz[7]} size={.12}/></>}
  </Scene3D>
  <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'x axis: ω−5; y axis: 7.5(d−0.4); z axis: three times the loss, clipped at 3. Noiseless synthetic data with ω=4.2 and d=0.12. Segment states are eliminated by least squares at each point. Drag to rotate.':'Eje x: ω−5; eje y: 7.5(d−0.4); eje z: tres veces la pérdida, truncada a 3. Datos sintéticos sin ruido con ω=4.2 y d=0.12. Los estados por tramo se eliminan por mínimos cuadrados para cada punto. Arrastra para girar.'}</p>
 </Widget>;
}
