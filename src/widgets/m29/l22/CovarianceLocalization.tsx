import {useMemo,useState} from 'react';
import {Widget,Slider,Readout} from '@/widgets/kit';
import {matrices} from './localization';
export default function CovarianceLocalization(){
 const [N,setN]=useState(20),[radius,setRadius]=useState(4),d=useMemo(()=>matrices(N,radius),[N,radius]);
 const matrix=(a:number[][],label:string)=><div style={{minWidth:190,flex:'1 1 210px'}}><strong style={{fontSize:'.85rem'}}>{label}</strong><svg role="img" aria-label={label} viewBox="0 0 40 40" style={{width:'100%',display:'block',background:'var(--surface-2)'}}>{a.flatMap((row,i)=>row.map((v,j)=><rect key={i+'-'+j} x={j} y={i} width={1} height={1} fill={v>=0?'var(--viz-1)':'var(--viz-2)'} opacity={Math.min(1,Math.abs(v)/15)}/>))}</svg></div>;
 return <Widget layout="bottom" hint="Cambia el número de estados y el radio; compara con la referencia climatológica finita." onReset={()=>{setN(20);setRadius(4);}} controls={<><Slider label="Tamaño del conjunto" value={N} min={5} max={500} step={5} onChange={setN}/><Slider label="Radio de escala" value={radius} min={1} max={10} step={1} onChange={setRadius}/></>} readouts={<><Readout label="RMSE de covarianza muestral" value={d.rawError.toFixed(3)}/><Readout label="RMSE de covarianza localizada" value={d.localizedError.toFixed(3)}/></>}>
 <div style={{display:'flex',gap:'1rem',flexWrap:'wrap'}}>{matrix(d.reference,'Referencia: 4000 estados')}{matrix(d.raw,'Covarianza de la reserva')}{matrix(d.localized,'Covarianza localizada')}</div>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Azul positivo y naranja negativo; intensidad proporcional al valor absoluto hasta 15. Lorenz-96 de 40 variables, F=8, paso 0.05 y semilla 120. Referencia de 4000 estados y reserva posterior de 500, muestreados cada dos pasos: son temporales correlacionados, no muestras independientes. La referencia es una estimación finita, no una covarianza exacta. Gaspari-Cohn se anula a dos radios; localizar no garantiza menor error para cada muestra.</p>
 </Widget>;
}
