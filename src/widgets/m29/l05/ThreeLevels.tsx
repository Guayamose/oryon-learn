import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,Legend} from '@/widgets/kit';
import {usePlot} from '@/widgets/kit/Plot';
import {geneLevels} from './gene';
function histogram(x:[number,number][]) {const n=16,a=Array(n).fill(0) as number[],tail=x.filter(p=>p[0]>=40);for(const p of tail)a[Math.max(0,Math.min(n-1,Math.floor(p[1]*10)))]++;return a.map(v=>v/tail.length);}
function Hist({a,b}:{a:number[],b:number[]}){
 const {sx,sy}=usePlot();
 return <g>{a.flatMap((v,i)=>[v,b[i]].map((y,j)=><rect key={`${i}-${j}`} x={sx(i/10+j*.05)} y={sy(y)} width={Math.max(1,sx(i/10+.045)-sx(i/10))} height={Math.max(0,sy(0)-sy(y))} fill={j?'var(--viz-2)':'var(--viz-1)'} opacity={.7}/>))}</g>;
}
export default function ThreeLevels({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [omega,setOmega]=useState(40),data=useMemo(()=>geneLevels(omega),[omega]);
 const ymax=Math.max(1.3,data.path.reduce((m,p)=>Math.max(m,p[1]),0),data.cle.reduce((m,p)=>Math.max(m,p[1]),0))*1.05;
 const histJump=histogram(data.jump),histCle=histogram(data.cle),histMax=Math.max(...histJump,...histCle)*1.15;
 return <Widget layout="bottom" hint={en?'The gene signal keeps jumping as Ω increases; compare one realization of each model and the ODE mean.':'La señal del gen sigue saltando al aumentar Ω; compara una realización de cada modelo y la media de la EDO.'} onReset={()=>setOmega(40)} controls={<Slider label={en?'System size Ω':'Tamaño del sistema Ω'} value={omega} min={10} max={100} step={10} onChange={setOmega}/>} readouts={<><Readout label={en?'Negative CLE clips':'Recortes negativos de CLE'} value={String(data.clipped)}/><Readout label={en?'Horizon':'Horizonte'} value="200"/><Readout label={en?'CLE step':'Paso de CLE'} value="0.1"/></>}>
 <Legend items={[{label:'SSA',color:'var(--viz-1)',kind:'line'},{label:en?'Hybrid Langevin':'Langevin híbrida',color:'var(--viz-2)',kind:'line'},{label:en?'ODE mean':'Media por EDO',color:'var(--ink-2)',kind:'dash'}]}/>
 <Plot x={[0,200]} y={[0,ymax]} equal={false} height={280} margin={{left:38,right:16,bottom:28,top:12}} xLabel={en?'time':'tiempo'} yLabel="X / Ω" ariaLabel={en?'Jump and diffusion trajectories with deterministic mean':'Trayectorias de salto y difusión con media determinista'}><Curve points={data.path} color="var(--viz-1)"/><Curve points={data.cle} color="var(--viz-2)"/><Curve points={data.ode} color="var(--ink-2)" dashed/></Plot>
 <Plot x={[0,1.6]} y={[0,histMax]} equal={false} height={200} margin={{left:38,right:16,bottom:28,top:12}} xLabel="X / Ω" yLabel={en?'frequency':'frecuencia'} ariaLabel={en?'Time frequencies after the transient':'Frecuencias temporales después del transitorio'}><Hist a={histJump} b={histCle}/></Plot>
 <p>{en?'Gene off/on switches at rate 0.08; production is 0.05Ω or Ω and degradation is X. The CLE keeps the gene discrete with steps of 0.1, approximates switches per step and clips negative values; the ODE gives the mean. Frequencies use correlated time samples after t=40, not independent replicates; the last bin groups values from 1.5 onward. The gene signal persists with Ω: a hybrid CLE can also show two modes.':'Gen apagado/encendido con cambios a tasa 0.08; producción 0.05Ω o Ω y degradación X. La CLE mantiene el gen discreto con pasos de 0.1, aproxima los cambios por paso y recorta valores negativos; la EDO da la media. Las frecuencias usan muestras temporales correlacionadas posteriores a t=40, no réplicas independientes; el último intervalo agrupa valores desde 1.5. La señal del gen persiste con Ω: una CLE híbrida también puede mostrar dos modos.'}</p>
 </Widget>;
}
