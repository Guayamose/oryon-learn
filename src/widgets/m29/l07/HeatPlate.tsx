import {useMemo,useState} from 'react';
import {Widget,Plot,Slider,Button,Readout,num} from '@/widgets/kit';
import {usePlot} from '@/widgets/kit/Plot';
import {n,initialGrid,evolve} from './gridHeat';
function Cells({values}:{values:number[]}){
 const {sx,sy}=usePlot();return <g style={{pointerEvents:'none'}}>{values.map((v,i)=>{const x=i%n,y=Math.floor(i/n),level=Math.max(1,Math.min(7,Math.ceil(Math.max(0,v)*7)));return <rect key={i} x={sx(x)} y={sy(y+1)} width={sx(x+1)-sx(x)+.2} height={sy(y)-sy(y+1)+.2} fill={v<-.0000001?'var(--viz-2)':v<.0000001?'var(--viz-surface)':`var(--seq-${level}00)`} stroke="var(--line)" strokeWidth=".2"/>;})}</g>;
}
export default function HeatPlate(){
 const [initial,setInitial]=useState(initialGrid),[r,setR]=useState(1.5),[steps,setSteps]=useState(1),[col,setCol]=useState(7),[row,setRow]=useState(7);
 const output=useMemo(()=>{const names=['explicit','implicit','cn','rannacher'] as const;return names.map(method=>({method,values:evolve(initial,r,steps,method)}));},[initial,r,steps]);
 const toggle=(x:number,y:number)=>setInitial(old=>old.map((v,i)=>i===y*n+x?1-v:v));
 const labels={explicit:'Euler explícito',implicit:'Euler implícito',cn:'Crank-Nicolson',rannacher:'CN con arranque de Rannacher'};
 return <Widget layout="bottom" hint="Pulsa celdas de la malla inicial o usa fila, columna y el botón; compara cuatro evoluciones con el mismo dato." onReset={()=>{setInitial(initialGrid());setR(1.5);setSteps(1);setCol(7);setRow(7)}} controls={<><Slider label="Razón r=κΔt/h²" value={r} min={.05} max={2} step={.05} onChange={setR}/><Slider label="Pasos" value={steps} min={0} max={20} step={1} onChange={setSteps}/><Slider label="Columna inicial" value={col} min={1} max={n} step={1} onChange={setCol}/><Slider label="Fila inicial" value={row} min={1} max={n} step={1} onChange={setRow}/><Button onClick={()=>toggle(col-1,row-1)}>Alternar celda seleccionada</Button></>} readouts={<><Readout label="Condición inicial" value={`${initial.reduce((a,b)=>a+b,0)} celdas calientes`}/><Readout label="Estabilidad explícita 2D" value={r<=.25?'dentro de la cota uniforme':'fuera de la cota uniforme'}/></>}>
 <p>Dato inicial: pulsa cuadrados para alternar 0 y 1. Los bordes Dirichlet exteriores son cero.</p>
 <Plot x={[0,n]} y={[0,n]} equal height={230} axes={false} grid={false} ariaLabel="Pintar condición inicial" onClick={p=>{const x=Math.floor(p[0]),y=Math.floor(p[1]);if(x>=0&&x<n&&y>=0&&y<n)toggle(x,y);}}><Cells values={initial}/></Plot>
 <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 14rem),1fr))',gap:'1rem'}}>{output.map(({method,values})=><div key={method} style={{minWidth:0}}><strong>{labels[method]}</strong><Plot x={[0,n]} y={[0,n]} equal height={180} axes={false} grid={false} ariaLabel={labels[method]}><Cells values={values}/></Plot><p>Mínimo {num(Math.min(...values),4)}, máximo {num(Math.max(...values),4)}</p></div>)}</div>
 <p>La escala de color satura por encima de 1; el naranja indica valores negativos. Los números no se recortan. Se usan modos seno para aplicar exactamente las matrices de cada esquema; Rannacher sustituye el primer paso CN por dos medios pasos implícitos.</p>
 </Widget>;
}
