import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Toggle, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

type Row={x1:number;x2:number;t:number};
const sample:Row[]=(()=>{
  const random=rng(27014);
  return Array.from({length:800},(_,i)=>{
    const x1=i%2, x2=Math.floor(i/2)%2;
    const e=1/(1+Math.exp(-(-.6+1.5*x1-x2+2.5*x1*x2)));
    return {x1,x2,t:random.uniform()<e?1:0};
  });
})();
const features=(r:Row,interaction:boolean)=>interaction?[1,r.x1,r.x2,r.x1*r.x2]:[1,r.x1,r.x2];
function solve(a:number[][],b:number[]) {
  const n=b.length, m=a.map((row,i)=>[...row,b[i]]);
  for(let j=0;j<n;j++) {
    let pivot=j;for(let i=j+1;i<n;i++) if(Math.abs(m[i][j])>Math.abs(m[pivot][j])) pivot=i;
    [m[j],m[pivot]]=[m[pivot],m[j]];
    if(Math.abs(m[j][j])<1e-12) throw new Error('Modelo de propensity singular');
    const d=m[j][j];for(let k=j;k<=n;k++)m[j][k]/=d;
    for(let i=0;i<n;i++)if(i!==j){const q=m[i][j];for(let k=j;k<=n;k++)m[i][k]-=q*m[j][k];}
  }
  return m.map(row=>row[n]);
}
function fitPropensity(rows:Row[], interaction:boolean) {
  const X=rows.map(r=>features(r,interaction)),p=X[0].length,beta=Array(p).fill(0);
  for(let iter=0;iter<30;iter++){
    const h=Array.from({length:p},()=>Array(p).fill(0)),g=Array(p).fill(0);
    X.forEach((x,i)=>{const e=1/(1+Math.exp(-x.reduce((s,v,j)=>s+v*beta[j],0)));for(let j=0;j<p;j++){g[j]+=x[j]*(rows[i].t-e);for(let k=0;k<p;k++)h[j][k]+=x[j]*x[k]*e*(1-e);}});
    const delta=solve(h,g);for(let j=0;j<p;j++)beta[j]+=delta[j];
    if(Math.max(...delta.map(Math.abs))<1e-10) break;
  }
  return X.map(x=>1/(1+Math.exp(-x.reduce((s,v,j)=>s+v*beta[j],0))));
}
const values=(r:Row)=>[r.x1,r.x2,r.x1*r.x2];
function mean(rows:Row[],weights:number[],t:number,j:number) {
  let a=0,b=0;rows.forEach((r,i)=>{if(r.t===t){a+=weights[i]*values(r)[j];b+=weights[i];}});
  return b ? a/b : NaN;
}
export function balanceModel(interaction:boolean, cutoff:number) {
  const rows=sample,e=fitPropensity(rows,interaction),base=rows.map(()=>1);
  const denominator=[0,1,2].map(j=>{
    const m0=mean(rows,base,0,j),m1=mean(rows,base,1,j);
    const variance=(t:number,m:number)=>{const g=rows.filter(r=>r.t===t);return g.reduce((s,r)=>s+(values(r)[j]-m)**2,0)/g.length;};
    return Math.sqrt((variance(0,m0)+variance(1,m1))/2);
  });
  const match=rows.map(r=>r.t), controls=rows.map((r,i)=>r.t===0?i:-1).filter(i=>i>=0);
  rows.forEach((r,i)=>{if(r.t===1){let nearest=controls[0];for(const j of controls)if(Math.abs(e[j]-e[i])<Math.abs(e[nearest]-e[i]))nearest=j;match[nearest]++;}});
  const ipw=rows.map((r,i)=>r.t?1/e[i]:1/(1-e[i]));
  const trim=ipw.map((w,i)=>e[i]>=cutoff&&e[i]<=1-cutoff?w:0);
  const smd=(w:number[])=>denominator.map((d,j)=>Math.abs(mean(rows,w,1,j)-mean(rows,w,0,j))/d);
  return {e,unadjusted:smd(base),matching:smd(match),ipw:smd(ipw),trimmed:smd(trim), retained:trim.filter(w=>w>0).length};
}

export default function LovePlotBalance(){
  const [interaction,setInteraction]=useState(false),[cutoff,setCutoff]=useState(.1);
  const result=useMemo(()=>balanceModel(interaction,cutoff),[interaction,cutoff]);
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const left=70,right=width-25, max=Math.max(.2,Math.ceil(Math.max(...result.unadjusted,...result.matching,...result.ipw,...result.trimmed)*10)/10);
  const x=(v:number)=>left+v/max*(right-left), series=[result.unadjusted,result.matching,result.ipw,result.trimmed], colors=['var(--ink-2)','var(--viz-1)','var(--viz-2)','var(--viz-3)'];
  const textStyle={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Incluye la interacción y cambia el umbral de recorte; compara los cuatro diagnósticos."
    onReset={()=>{setInteraction(false);setCutoff(.1);}}
    controls={<><Toggle label="Incluir X₁ × X₂ en el propensity" checked={interaction} onChange={setInteraction}/><Slider label="Recorte a ambos extremos" min={.05} max={.25} step={.05} value={cutoff} onChange={setCutoff}/></>}
    readouts={<><Readout label="Unidades conservadas al recortar" value={String(result.retained)} emphasis/><Readout label="SMD máximo IPW" value={num(Math.max(...result.ipw),3)}/><Readout label="SMD máximo recortado" value={num(Math.max(...result.trimmed),3)}/></>}>
    <p style={textStyle}>Cada punto es la diferencia absoluta de medias entre tratados y controles dividida por la misma desviación típica combinada previa al ajuste. La línea discontinua señala 0,1 como referencia descriptiva, no como prueba de validez.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="235" viewBox={'0 0 '+width+' 235'} role="img" aria-label="Gráfico de amor con diferencias estandarizadas antes y después del ajuste">
      <line x1={r2(x(.1))} x2={r2(x(.1))} y1="18" y2="181" stroke="var(--ink-2)" strokeDasharray="4 3"/>
      <text x={r2(x(.1)+4)} y="14" fill="var(--ink-2)" fontSize="11">0,1</text>
      {['X₁','X₂','X₁ × X₂'].map((label,j)=><g key={label}>
        <text x={left-9} y={50+j*55} textAnchor="end" dominantBaseline="middle" fill="var(--ink)" fontSize="12">{label}</text>
        <line x1={left} x2={right} y1={50+j*55} y2={50+j*55} stroke="var(--line)"/>
        {series.map((s,k)=><circle key={k} cx={r2(x(s[j]))} cy={50+j*55+(k-1.5)*9} r="4" fill={colors[k]}/>)}
      </g>)}
      {[0,max].map(v=><text key={v} x={r2(x(v))} y="203" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{num(v,2)}</text>)}
      <text x={(left+right)/2} y="225" textAnchor="middle" fill="var(--ink)" fontSize="12">|Diferencia estandarizada|</text>
    </svg></div>
    <Legend items={[{label:'Sin ajustar',color:colors[0],kind:'dot'},{label:'Matching',color:colors[1],kind:'dot'},{label:'IPW',color:colors[2],kind:'dot'},{label:'IPW con recorte',color:colors[3],kind:'dot'}]}/>
    <p style={textStyle}>Muestra simulada: 800 unidades con 200 en cada combinación binaria de X₁ y X₂; T se sortea independientemente con logit e=−0,6+1,5X₁−X₂+2,5X₁X₂. La regresión logística estima e con intercepto y efectos principales, opcionalmente con interacción. La semilla es fija.</p>
    <p style={textStyle}>Matching usa el control con propensity más cercano para cada tratado, con reemplazo y sin caliper: describe a los tratados. IPW usa 1/e para tratados y 1/(1−e) para controles; el recorte elimina ambos brazos fuera de [c,1−c] y pondera dentro. Su población objetivo excluye regiones y puede cambiar al cambiar el modelo. Se normalizan las medias por brazo.</p>
    <p style={textStyle}>El denominador fijo es la raíz de la media de las varianzas de X en los dos brazos sin ajustar, usando denominador n. La interacción también es una covariable diagnóstica. El buen balance de estas variables no descarta confusión no medida, falta de soporte ni desequilibrio en otras funciones de X.</p>
  </Widget>;
}
