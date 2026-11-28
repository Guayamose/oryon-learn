import {useMemo,useState} from 'react';
import {Widget,Plot,PointMark,Slider,Readout} from '@/widgets/kit';
import {Scene3D,Curve3D,Points3D,PlaneSpan} from '@/widgets/kit/Scene3D';
import {useThemeTokens} from '@/widgets/kit/theme';
import {trajectory,project,type V3} from './lorenz';

export default function Poincare({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [plane,setPlane]=useState(27),c=useThemeTokens();
 const path=useMemo(()=>trajectory([1,1,1],12000).slice(2000),[]);
 const crossings=useMemo(()=>{const out:V3[]=[];for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];if(a[2]<plane&&b[2]>=plane){const u=(plane-a[2])/(b[2]-a[2]);out.push([a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1]),plane]);}}return out;},[path,plane]);
 const maxima=useMemo(()=>{const m:number[]=[];for(let i=1;i<path.length-1;i++)if(path[i][2]>path[i-1][2]&&path[i][2]>=path[i+1][2])m.push(path[i][2]);return m;},[path]);
 return <Widget layout="bottom" hint={en?'Move the horizontal plane; only upward crossings count. The map uses successive maxima of z.':'Mueve el plano horizontal; solo se cuentan cruces ascendentes. El mapa usa máximos sucesivos de z.'} onReset={()=>setPlane(27)} controls={<Slider label={en?'Plane height z':'Altura del plano z'} value={plane} min={10} max={45} step={1} onChange={setPlane}/>} readouts={<><Readout label={en?'Upward crossings':'Cruces ascendentes'} value={String(crossings.length)}/><Readout label={en?'Maxima found':'Máximos encontrados'} value={String(maxima.length)}/></>}>
 <Scene3D height={300} extent={3} camera={[4,-5,3.5]} grid={false} ariaLabel={en?'Attractor and section plane':'Atractor y plano de sección'}><Curve3D points={path.filter((_,i)=>i%5===0).map(project)} color={c.viz[0]} width={1}/><group position={[0,0,(plane-25)/12]}><PlaneSpan u={[1,0,0]} v={[0,1,0]} extent={2.6} color={c.viz[1]} opacity={.15}/></group><Points3D points={crossings.filter((_,i)=>i%4===0).map(project)} color={c.viz[1]} size={.045}/></Scene3D>
 <Plot x={[-25,25]} y={[-30,30]} equal={false} height={240} margin={{left:35,right:16,bottom:28,top:12}} xLabel="x" yLabel="y" ariaLabel={en?'Poincaré section points':'Puntos de sección de Poincaré'}>{crossings.map((p,i)=><PointMark key={i} at={[p[0],p[1]]} r={2.2}/>)}</Plot>
 <Plot x={[25,55]} y={[25,55]} equal={false} height={240} margin={{left:35,right:16,bottom:28,top:12}} xLabel="zₙ" yLabel="zₙ₊₁" ariaLabel={en?'Return map of maxima of z':'Mapa de retorno de máximos de z'}>{maxima.slice(1).map((z,i)=><PointMark key={i} at={[maxima[i],z]} color="var(--viz-2)" r={2.2}/>)}</Plot>
 <p>{en?'RK4 uses step 0.01 and discards 20 time units as a transient. The scene centers z at 25 and divides positions by 12. Crossings are linearly interpolated; the 3D view shows one in four crossings and the 2D section shows all. Maxima come from the temporal grid and have sampling error.':'RK4 usa paso 0.01 y se descartan 20 unidades de transitorio. La escena centra z en 25 y divide posiciones por 12. El cruce se interpola linealmente; la vista 3D muestra uno de cada cuatro cruces y la sección 2D muestra todos. Los máximos son de la malla temporal y tienen error de muestreo.'}</p>
 </Widget>;
}
