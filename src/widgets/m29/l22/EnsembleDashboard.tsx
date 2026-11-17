import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {dashboard} from './dashboard';
export default function EnsembleDashboard(){
 const [N,setN]=useState(20),[radius,setRadius]=useState(4),[inflation,setInflation]=useState(1.04),[stride,setStride]=useState(4),[bias,setBias]=useState(0);
 const rows=useMemo(()=>dashboard(N,radius,inflation,stride,bias),[N,radius,inflation,stride,bias]),last=rows.at(-1)!;
 return <Widget layout="bottom" hint="Busca un conjunto estable y compara error con dispersión; los resultados dependen del modelo y la muestra." onReset={()=>{setN(20);setRadius(4);setInflation(1.04);setStride(4);setBias(0);}} controls={<><Slider label="Miembros" min={10} max={60} step={10} value={N} onChange={setN}/><Slider label="Radio de localización" min={1} max={8} step={1} value={radius} onChange={setRadius}/><Slider label="Inflación de anomalías" min={.9} max={1.2} step={.02} value={inflation} onChange={setInflation}/><Slider label="Separación de sensores" min={2} max={8} step={2} value={stride} onChange={setStride}/><Slider label="Sesgo de forzamiento" min={0} max={2} step={.2} value={bias} onChange={setBias}/></>} readouts={<><Readout label="RMSE final" value={last.rmse.toFixed(3)}/><Readout label="Dispersión final" value={last.spread.toFixed(3)}/><Readout label="Ciclos calculados" value={String(rows.length)}/></>}>
 <LineChart height={260} x={{label:'ciclo'}} y={{label:'escala del error'}} series={[{name:'RMSE del análisis',points:rows.map((r,i)=>[i+1,r.rmse]),color:'var(--viz-2)'},{name:'Dispersión del conjunto',points:rows.map((r,i)=>[i+1,r.spread]),color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Lorenz-96 de 40 variables, verdad F=8, paso 0.05, ruido de observación de desviación 1 y semilla 19. El análisis es EnKF serial con observaciones perturbadas y localización Gaspari-Cohn. El forzamiento del filtro es 8 más el sesgo. Son 30 ciclos de cuatro pasos; un solo experimento no demuestra calibración.</p>
 </Widget>;
}
