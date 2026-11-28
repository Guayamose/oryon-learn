import { useEffect, useId, useMemo, useState } from 'react';
import { Button, Legend, Readout, Slider, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

const GROUPS=5, PERIODS=8, BETA=-.65;
type Row={group:number;x:number;y:number;a:number};
const COLORS=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)'];

/** Cinco unidades con innovaciones normales centradas dentro de cada unidad. */
export function buildPanel(k:number):Row[] {
  const random=rng(270701), rows:Row[]=[];
  for(let group=0;group<GROUPS;group++) {
    const a=group-2;
    const v=Array.from({length:PERIODS},()=>random.normal());
    const e=Array.from({length:PERIODS},()=>random.normal());
    const mv=v.reduce((s,x)=>s+x,0)/PERIODS,me=e.reduce((s,x)=>s+x,0)/PERIODS;
    for(let t=0;t<PERIODS;t++) {
      const x=k*a+.35*(v[t]-mv),u=.14*(e[t]-me);
      rows.push({group,x,y:a+BETA*x+u,a});
    }
  }
  return rows;
}

function slope(rows:Row[]) {
  const mx=rows.reduce((s,r)=>s+r.x,0)/rows.length,my=rows.reduce((s,r)=>s+r.y,0)/rows.length;
  const xx=rows.reduce((s,r)=>s+(r.x-mx)**2,0),xy=rows.reduce((s,r)=>s+(r.x-mx)*(r.y-my),0);
  return {slope:xy/xx,intercept:my-(xy/xx)*mx};
}

/** Resuelve por eliminación de Gauss el sistema de dummies y regresor. */
function solve(matrix:number[][],rhs:number[]):number[] {
  const n=rhs.length, a=matrix.map((row,i)=>[...row,rhs[i]]);
  for(let j=0;j<n;j++) {
    let pivot=j;
    for(let i=j+1;i<n;i++) if(Math.abs(a[i][j])>Math.abs(a[pivot][j])) pivot=i;
    [a[j],a[pivot]]=[a[pivot],a[j]];
    if(Math.abs(a[j][j])<1e-12) throw new Error('Diseño LSDV sin rango');
    const d=a[j][j];for(let k=j;k<=n;k++) a[j][k]/=d;
    for(let i=0;i<n;i++) if(i!==j) { const v=a[i][j];for(let k=j;k<=n;k++) a[i][k]-=v*a[j][k]; }
  }
  return a.map(row=>row[n]);
}

/** La pendiente LSDV se obtiene independientemente de la regresión within. */
export function panelStats(rows:Row[]) {
  const means=Array.from({length:GROUPS},(_,g)=>{
    const group=rows.filter(r=>r.group===g);
    return {x:group.reduce((s,r)=>s+r.x,0)/group.length,y:group.reduce((s,r)=>s+r.y,0)/group.length};
  });
  const centered=rows.map(r=>({...r,x:r.x-means[r.group].x,y:r.y-means[r.group].y}));
  const pooled=slope(rows),within=slope(centered);
  const dim=GROUPS+1, cross=Array.from({length:dim},()=>Array(dim).fill(0)),rhs=Array(dim).fill(0);
  for(const r of rows) {
    const design=[...Array.from({length:GROUPS},(_,g)=>Number(g===r.group)),r.x];
    for(let i=0;i<dim;i++) { rhs[i]+=design[i]*r.y;for(let j=0;j<dim;j++)cross[i][j]+=design[i]*design[j]; }
  }
  const lsdv=solve(cross,rhs)[GROUPS];
  const mx=rows.reduce((s,r)=>s+r.x,0)/rows.length,ma=rows.reduce((s,r)=>s+r.a,0)/rows.length;
  const covariance=rows.reduce((s,r)=>s+(r.x-mx)*(r.a-ma),0);
  const varX=rows.reduce((s,r)=>s+(r.x-mx)**2,0),varA=rows.reduce((s,r)=>s+(r.a-ma)**2,0);
  return {means,pooled,within,lsdv,correlation:covariance/Math.sqrt(varX*varA)};
}

export default function WithinTransformation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [k,setK]=useState(1),[progress,setProgress]=useState(0),[playing,setPlaying]=useState(false);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const clipId=useId().replace(/:/g,'');
  const rows=useMemo(()=>buildPanel(k),[k]);
  const stats=useMemo(()=>panelStats(rows),[rows]);
  const displayed=rows.map(r=>({...r,x:r.x-progress*stats.means[r.group].x,y:r.y-progress*stats.means[r.group].y}));
  const fit=slope(displayed);
  useEffect(()=>{
    if(!playing)return;
    let start:number|undefined,frame=0;
    const tick=(time:number)=>{if(start===undefined)start=time;const p=Math.min(1,(time-start)/1600);setProgress(p);if(p<1)frame=requestAnimationFrame(tick);else setPlaying(false);};
    frame=requestAnimationFrame(tick);return ()=>cancelAnimationFrame(frame);
  },[playing]);
  const all=rows.flatMap(r=>[r,{...r,x:r.x-stats.means[r.group].x,y:r.y-stats.means[r.group].y}]);
  const xmin=Math.min(...all.map(r=>r.x)),xmax=Math.max(...all.map(r=>r.x)),ymin=Math.min(...all.map(r=>r.y)),ymax=Math.max(...all.map(r=>r.y));
  const xpad=Math.max(.1,(xmax-xmin)*.08),ypad=Math.max(.1,(ymax-ymin)*.08);
  const loX=xmin-xpad,hiX=xmax+xpad,loY=ymin-ypad,hiY=ymax+ypad;
  const height=280,left=45,right=width-16,top=14,bottom=height-34;
  const sx=(x:number)=>left+(x-loX)/(hiX-loX)*(right-left),sy=(y:number)=>bottom-(y-loY)/(hiY-loY)*(bottom-top);
  return <Widget layout="bottom" hint={english ? "Animate demeaning: each cloud loses its mean, leaving only within-unit variation." : "Anima el centrado: cada nube pierde su media y queda solo la variación dentro de cada unidad."}
    onReset={()=>{setK(1);setProgress(0);setPlaying(false);}}
    controls={<>
      <Slider label={english ? "Association between unit and X: κ" : "Asociación entre unidad y X: κ"} min={-1} max={2} step={.1} value={k} onChange={setK} />
      <Slider label={english ? "Demeaning by unit" : "Centrado por unidad"} min={0} max={1} step={.01} value={progress} onChange={v=>{setPlaying(false);setProgress(v);}} format={v=>`${Math.round(100*v)} %`} />
      <Button onClick={()=>{setProgress(0);setPlaying(true);}}>{english ? 'Animate demeaning' : 'Animar centrado'}</Button>
    </>}
    readouts={<>
      <Readout label={english ? "Pooled slope" : "Pendiente agrupada"} value={num(stats.pooled.slope,3)} />
      <Readout label={english ? "Within slope" : "Pendiente within"} value={num(stats.within.slope,3)} />
      <Readout label={english ? "LSDV slope" : "Pendiente LSDV"} value={num(stats.lsdv,3)} />
      <Readout label={english ? "Sample correlation of a and X" : "Correlación muestral de a y X"} value={num(stats.correlation,3)} />
      <Readout label={english ? "Visible cloud slope" : "Pendiente de la nube visible"} value={num(fit.slope,3)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Each color is a unit observed over eight periods. Demeaning progressively subtracts its own X and Y means; the visible slope changes with the transformation. Axis scales stay fixed during animation." : <> Cada color es una unidad observada en ocho periodos. Al centrar, restamos progresivamente las medias propias de X e Y; la pendiente visible cambia con la transformación. Los ejes conservan su escala durante la animación.</>}</p>
    <Legend items={COLORS.map((color,i)=>({label:english ? `Unit ${i+1}` : `Unidad ${i+1}`,color,kind:'dot'}))} />
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={english ? "Clouds by unit, visible line and within transformation" : "Nubes por unidad, recta visible y transformación within"}>
        <defs><clipPath id={clipId}><rect x={left} y={top} width={r2(right-left)} height={r2(bottom-top)} /></clipPath></defs>
        {loY<0&&hiY>0&&<line x1={left} x2={right} y1={r2(sy(0))} y2={r2(sy(0))} stroke="var(--line)" />}
        {loX<0&&hiX>0&&<line x1={r2(sx(0))} x2={r2(sx(0))} y1={top} y2={bottom} stroke="var(--line)" />}
        <g clipPath={`url(#${clipId})`}>
          <line x1={r2(sx(loX))} x2={r2(sx(hiX))} y1={r2(sy(fit.intercept+fit.slope*loX))} y2={r2(sy(fit.intercept+fit.slope*hiX))} stroke="var(--ink)" strokeWidth="2" />
          {displayed.map((r,i)=><circle key={i} cx={r2(sx(r.x))} cy={r2(sy(r.y))} r="4" fill={COLORS[r.group]} opacity=".85" />)}
        </g>
        <text x={left} y={bottom+16} fontSize="10" fill="var(--ink-2)">{num(loX,1)}</text>
        <text x={right} y={bottom+16} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(hiX,1)}</text>
        <text x={left-6} y={top+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(hiY,1)}</text>
        <text x={left-6} y={bottom+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(loY,1)}</text>
        <text x={r2((left+right)/2)} y={height-2} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{english ? 'Transformed X' : 'X transformada'}</text>
        <text transform={`translate(12 ${r2((top+bottom)/2)}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{english ? 'Transformed Y' : 'Y transformada'}</text>
      </svg>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Model: aᵢ takes −2, −1, 0, 1 and 2; Xᵢₜ=κaᵢ+0.35vᵢₜ, Yᵢₜ=aᵢ−0.65Xᵢₜ+0.14εᵢₜ. Normal innovations are reproducible with seed 270701 and centered within each unit. LSDV slope is computed separately with five indicators and no additional intercept: it matches within by FWL." : <> Modelo: aᵢ toma los valores −2, −1, 0, 1 y 2; Xᵢₜ=κaᵢ+0,35vᵢₜ, Yᵢₜ=aᵢ−0,65Xᵢₜ+0,14εᵢₜ. Las innovaciones son normales reproducibles con semilla 270701 y se centran en cada unidad. La pendiente LSDV se calcula aparte con cinco indicadores y sin intercepto adicional: coincide con within por FWL.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Association between aᵢ and X can bias pooled regression. Demeaning removes each unit’s constant component, not omitted time-varying causes or measurement error; causal interpretation still requires assumptions about errors." : <> La asociación entre aᵢ y X puede sesgar la regresión agrupada. Centrar elimina el componente constante de cada unidad, no causas omitidas que cambian con el tiempo ni el error de medida; la interpretación causal aún necesita supuestos sobre los errores.</>}</p>
  </Widget>;
}
