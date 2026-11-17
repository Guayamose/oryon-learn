import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,num,Legend} from '@/widgets/kit';
import {Scene3D,Curve3D,Points3D} from '@/widgets/kit/Scene3D';
import {useThemeTokens} from '@/widgets/kit/theme';
import {trajectory,project,separation} from './lorenz';

/** Integración RK4 de dos condiciones iniciales próximas, no de una tasa prefijada. */
export default function Butterflies(){
 const [digits,setDigits]=useState(8),[time,setTime]=useState(25),colors=useThemeTokens();
 const pair=useMemo(()=>{const a=trajectory([1,1,1],4000),b=trajectory([1+10**(-digits),1,1],4000);return {a,b};},[digits]);
 const end=Math.round(time*100),points=pair.a.slice(0,end+1).filter((_,i)=>i%4===0),other=pair.b.slice(0,end+1).filter((_,i)=>i%4===0);
 const curve=pair.a.map((a,i)=>[i/100,Math.log10(Math.max(separation(a,pair.b[i]),1e-15))] as [number,number]).filter((_,i)=>i%4===0);
 const dist=separation(pair.a[end],pair.b[end]);
 return <Widget layout="bottom" hint="Gira la escena con el puntero; cambia el error inicial y el instante." onReset={()=>{setDigits(8);setTime(25)}} controls={<><Slider label="Exponente del error inicial (10⁻ᵏ)" value={digits} min={4} max={10} step={1} onChange={setDigits}/><Slider label="Tiempo mostrado" value={time} min={1} max={40} step={1} onChange={setTime}/></>} readouts={<><Readout label="Separación actual" value={num(dist,6)}/><Readout label="Paso RK4" value="0.01"/></>}>
 <Legend items={[{label:'Trayectoria inicial',color:'var(--viz-1)',kind:'line'},{label:'Trayectoria perturbada',color:'var(--viz-2)',kind:'line'}]}/>
 <Scene3D height={300} extent={3} camera={[4,-5,3.5]} grid={false} ariaLabel="Dos trayectorias de Lorenz 63"><Curve3D points={points.map(project)} color={colors.viz[0]} width={2}/><Curve3D points={other.map(project)} color={colors.viz[1]} width={2}/><Points3D points={[project(pair.a[end])]} color={colors.viz[0]} size={.09}/><Points3D points={[project(pair.b[end])]} color={colors.viz[1]} size={.09}/></Scene3D>
 <Plot x={[0,40]} y={[-11,2]} equal={false} height={220} margin={{left:35,right:16,bottom:28,top:12}} xLabel="tiempo" yLabel="log₁₀ distancia" ariaLabel="Separación de trayectorias en escala logarítmica"><Curve points={curve} color="var(--viz-1)"/></Plot>
 <p>Las órbitas se calculan con RK4 y paso 0.01; la escena usa coordenadas (x/12, y/12, (z−25)/12). El crecimiento varía localmente y termina saturando; el mayor exponente es una media asintótica, no la pendiente de cada tramo.</p>
 </Widget>;
}
