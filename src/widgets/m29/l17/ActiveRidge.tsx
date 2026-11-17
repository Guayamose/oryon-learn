import {useState} from 'react';
import {Widget,Plot,PointMark,Segmented,Legend,Readout,num} from '@/widgets/kit';
import data from './data.json';
export default function ActiveRidge(){
 const [axis,setAxis]=useState('activa'),row=data.ridge,x=axis==='activa'?row.active:row.coordinate,sum=row.eigen.reduce((a,b)=>a+b,0);
 return <Widget layout="bottom" hint="300 puntos uniformes independientes en [−1,1]¹⁰ y gradientes analíticos de sin(2w·x), w proporcional a (1,…,10)." onReset={()=>setAxis('activa')} controls={<Segmented label="Eje horizontal" value={axis} onChange={setAxis} options={[{value:'activa',label:'Dirección activa'},{value:'coordenada',label:'Primera coordenada'}]}/>} readouts={<><Readout label="Fracción del autovalor mayor" value={num(100*row.eigen[0]/sum,2)+' %'}/><Readout label="Autovalor principal" value={num(row.eigen[0],4)}/></>}>
 <Legend items={[{label:'300 evaluaciones',color:'var(--viz-1)',kind:'dot'}]}/><Plot x={[-2.2,2.2]} y={[-1.1,1.1]} height={240} equal={false} margin={{left:35,right:12,top:10,bottom:20}} ariaLabel="Salida frente a coordenada elegida">{x.map((v,i)=><PointMark key={i} at={[v,row.y[i]]} color="var(--viz-1)" r={2.5}/>)}</Plot>
 <div style={{display:'flex',alignItems:'end',height:85,gap:5,padding:'0 1rem'}}>{row.eigen.map((v,i)=><div key={i} style={{flex:1,textAlign:'center',fontSize:11}}><div style={{height:Math.max(2,65*v/row.eigen[0]),background:'var(--viz-2)'}}/>{i+1}</div>)}</div>
 <p>Autovalores de C=media(∇f∇fᵀ): este ejemplo de cresta exacta tiene rango uno. Una brecha observada en datos finitos no garantiza una reducción exacta para otro modelo.</p>
 </Widget>;
}
