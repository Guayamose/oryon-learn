import type { Locale } from '@/lib/i18n';
import { useEffect, useMemo, useState } from 'react';
import { Legend, Plot, PointMark, Slider, Widget, num, r2, usePlot, type Vec2 } from '@/widgets/kit';
import model from './ncsn-short.json';
import { mixtureScore } from './math';

const N=32, LIMIT=20;
const centers=model.centers as Vec2[], weights=centers.map(()=>1/centers.length);
function learned(point:Vec2,sigma:number):Vec2{
  const [w1,b1,w2,b2]=model.weights as [number[][],number[],number[][],number[]], input=[point[0],point[1],Math.log(sigma)];
  const hidden=b1.map((bias,j)=>Math.tanh(bias+input.reduce((sum,x,i)=>sum+x*w1[i][j],0)));
  return [0,1].map(k=>(b2[k]+hidden.reduce((sum,h,j)=>sum+h*w2[j][k],0))/sigma) as Vec2;
}
function errorAt(point:Vec2,sigma:number){const exact=mixtureScore(point,centers,weights,model.data_std**2+sigma**2),estimate=learned(point,sigma);return Math.hypot(estimate[0]-exact[0],estimate[1]-exact[1]);}
function tiles(sigma:number){return Array.from({length:N*N},(_,k)=>{const x=-4+(k%N+.5)*8/N,y=-4+(Math.floor(k/N)+.5)*8/N;return {x,y,error:errorAt([x,y],sigma)};});}
function Grid({cells}:{cells:ReturnType<typeof tiles>}){const {sx,sy}=usePlot(),d=8/N;return <g>{cells.map((c,i)=><rect key={i} x={r2(sx(c.x-d/2))} y={r2(sy(c.y+d/2))} width={r2(sx(c.x+d/2)-sx(c.x-d/2)+.3)} height={r2(sy(c.y-d/2)-sy(c.y+d/2)+.3)} fill="var(--viz-2)" fillOpacity={.75*Math.min(1,c.error/LIMIT)}/>)}</g>;}

export default function ScoreErrorHeatmap({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [level,setLevel]=useState(model.sigmas.length-1),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const sigma=model.sigmas[level],cells=useMemo(()=>tiles(sigma),[sigma]);
  const rms=Math.sqrt(cells.reduce((sum,c)=>sum+c.error**2,0)/cells.length),maximum=Math.max(...cells.map(c=>c.error));
  return <Widget locale={locale} layout="bottom" hint={en ? "Step through the noise levels on a fixed color scale. Compare regions with and without data." : "Recorre los niveles de ruido y compara el mapa con la misma escala fija; observa dónde hay datos y dónde no."} onReset={()=>setLevel(model.sigmas.length-1)}
    controls={<Slider label={en ? "Noise level" : "Nivel de ruido"} value={level} min={0} max={model.sigmas.length-1} step={1} onChange={setLevel} format={i=>num(model.sigmas[i],3)}/>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>{en ? "Evaluated σ" : "σ evaluada"}</span><br/><strong>{num(sigma,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Grid RMS error" : "Error RMS en la rejilla"}</span><br/><strong>{num(rms,3)}</strong></div><div><span style={{color:'var(--ink-2)'}}>{en ? "Maximum on the grid" : "Máximo en la rejilla"}</span><br/><strong>{num(maximum,3)}</strong></div></>}
  >
    <div style={{minWidth:0}}>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>{en ? "Each cell shows ‖learned score − exact score‖ at its center. Color intensity is comparable across levels." : "Cada celda muestra ‖score aprendido − score exacto‖ en su centro. La intensidad es comparable entre niveles."}</p>
      <div style={{maxWidth:430,margin:'0 auto'}}>{mounted?<Plot x={[-4,4]} y={[-4,4]} height={370} equal xLabel="x₁" yLabel="x₂" ariaLabel={en ? "Measured error map for the noise-conditioned score" : "Mapa de error medido del score condicionado"}>
        <Grid cells={cells}/>{centers.map((p,i)=><PointMark key={i} at={p} color="var(--viz-3)" r={5}/>)}
      </Plot>:<div style={{height:370}}/>}</div>
      <div style={{marginTop:'.8rem'}}><Legend items={[{label:(en ? "Error intensity from 0 to 20, capped" : 'Error: intensidad 0 a 20, saturada'),color:'var(--viz-2)'},{label:(en ? "Data centers" : 'Centros de los datos'),color:'var(--viz-3)'}]}/></div>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The network has 24 tanh units, takes (x₁, x₂, log σ), and outputs σ·score. The recorded weighted DSM training used {model.updates} updates, batch size {model.batch_size}, learning rate {num(model.learning_rate,3)}, and seeds {model.train_seed}, {model.init_seed} and {model.optimizer_seed}. The weights and procedure are in ncsn-short.json and export_ncsn.py, derived from the lesson lab. The data are an equal-weight mixture of four Gaussians with standard deviation {num(model.data_std,2)}. The exact score uses variance {num(model.data_std,2)}² + σ².</> : <>La red de 24 unidades tanh recibe (x₁, x₂, log σ) y produce σ·score. Se entrenó realmente con DSM ponderado, {model.updates} actualizaciones, lote {model.batch_size}, tasa {num(model.learning_rate,3)} y semillas {model.train_seed}, {model.init_seed} y {model.optimizer_seed}. Los pesos y el procedimiento están en ncsn-short.json y export_ncsn.py, derivados del laboratorio de la lección. Los datos son una mezcla equiprobable de cuatro gaussianas con desviación {num(model.data_std,2)}. El score exacto se calcula con varianza {num(model.data_std,2)}² + σ².</>}</p>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>{en ? <>The uniform grid has {N} × {N} cell centers in [−4, 4]². RMS is √mean(‖error‖²) with no density weighting, and the maximum also uses only the grid. Color opacity saturates at error {LIMIT}. The numeric readouts show the full values. This short run may not have converged, and errors can remain or vary nonmonotonically with σ.</> : <>La rejilla uniforme tiene {N} × {N} centros en [−4, 4]². El RMS es √media(‖error‖²), sin ponderación por densidad; el máximo también es solo sobre esa rejilla. La opacidad se satura en error {LIMIT}, pero los números no se recortan. Es una ejecución corta, no necesariamente convergida; el error no tiene por qué desaparecer ni disminuir de manera monótona con σ.</>}</p>
    </div>
  </Widget>;
}
