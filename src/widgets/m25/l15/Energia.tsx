import { useMemo, useState } from 'react';
import { Widget, Slider, Segmented, Readout, LineChart, ScatterPlot, num } from '@/widgets/kit';

type Mode='simple'|'residual'|'initial';
const n=8;
const A:number[][]=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j||Math.floor(i/4)===Math.floor(j/4)||(i===3&&j===4)||(i===4&&j===3)?1:0));
const d=A.map(row=>row.reduce((a,b)=>a+b,0));
const S=A.map((row,i)=>row.map((v,j)=>v/Math.sqrt(d[i]*d[j])));
const X=Array.from({length:n},(_,i)=>[i<4?-1:1,[-.8,.2,.9,-.3,.8,-.7,.4,-.2][i]]);
const apply=(h:number[][])=>S.map(row=>[0,1].map(c=>row.reduce((s,a,j)=>s+a*h[j][c],0)));
const energy=(h:number[][])=>h.reduce((sum,row,i)=>sum+row.reduce((s,x,c)=>s+x*(x-S[i].reduce((a,b,j)=>a+b*h[j][c],0)),0),0);
function simulate(mode:Mode){let h=X.map(x=>x.slice());const hs=[h],es=[energy(h)];for(let k=0;k<64;k++){const z=apply(h);h=h.map((row,i)=>row.map((v,c)=>mode==='simple'?z[i][c]:mode==='residual'?.5*z[i][c]+.5*v:.8*z[i][c]+.2*X[i][c]));hs.push(h);es.push(Math.max(energy(h),1e-14));}return {hs,es};}

/** Energía de Dirichlet y representaciones bajo difusión normalizada. */
export default function Energia(){const [k,setK]=useState(8),[mode,setMode]=useState<Mode>('simple');const data=useMemo(()=>simulate(mode),[mode]);const pts=data.hs[k].map((x,i)=>({x:x[0],y:x[1],group:i<4?0:1,label:`Nodo ${i+1}`}));
 return <Widget layout="bottom" hint="Aumenta la profundidad y compara difusión, residual y reinyección del estado inicial." onReset={()=>{setK(8);setMode('simple');}} controls={<><Slider label="Capas" value={k} min={0} max={64} step={1} onChange={setK}/><Segmented label="Propagación" value={mode} onChange={setMode} options={[{value:'simple',label:'Simple'},{value:'residual',label:'Residual'},{value:'initial',label:'Entrada inicial'}]}/></>} readouts={<><Readout label="Energía actual" value={num(data.es[k],5)}/><Readout label="Energía inicial" value={num(data.es[0],5)}/></>}>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 300px),1fr))',gap:'1rem'}}><div style={{minWidth:0}}><ScatterPlot points={pts} groups={['Comunidad A','Comunidad B']} x={{label:'Canal 1',domain:[-1.5,1.5]}} y={{label:'Canal 2',domain:[-1.5,1.5]}} height={240}/></div><div style={{minWidth:0}}><LineChart series={[{name:'Energía',points:data.es.map((v,i):[number,number]=>[i,v]),color:'var(--viz-1)'}]} x={{label:'Capas',domain:[0,64]}} y={{label:'Energía',log:true,domain:[1e-10,20]}} marker={k} height={240}/></div></div>
 </Widget>;
}
