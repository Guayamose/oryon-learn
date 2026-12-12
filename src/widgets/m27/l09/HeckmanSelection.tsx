import { useMemo, useState } from 'react';
import { Legend, Plot, Readout, Slider, Widget, num, pct, r2, rng, usePlot } from '@/widgets/kit';

const N = 1000, SEED = 270903, TRUE_INTERCEPT = 1, TRUE_SLOPE = 1.1;
const density = (x: number) => Math.exp(-x*x/2)/Math.sqrt(2*Math.PI);
// Aproximación racional de la función de distribución normal estándar.
function normalCdf(x: number) {
  const z = Math.abs(x), t = 1/(1+.2316419*z);
  const tail = density(z)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return Math.max(1e-12,Math.min(1-1e-12,x >= 0 ? 1-tail : tail));
}
type Sample = { x:number; z:number; v:number; e:number; selected:boolean }[];
type Point = { x:number; y:number; selected:boolean };
type Estimates = { points:Point[]; selected:number; ols:number[]; heckman:number[] };

/** Eliminación con pivote parcial para sistemas de dimensión pequeña. */
function solve(matrix:number[][],vector:number[]):number[] | null {
  const n=vector.length, a=matrix.map((row,i)=>[...row,vector[i]]);
  const scale=Math.max(...matrix.flat().map(Math.abs));
  if (!scale) return null;
  for(let j=0;j<n;j++) {
    let pivot=j;
    for(let k=j+1;k<n;k++) if(Math.abs(a[k][j])>Math.abs(a[pivot][j])) pivot=k;
    if(Math.abs(a[pivot][j])<1e-12*scale) return null;
    [a[j],a[pivot]]=[a[pivot],a[j]];
    for(let k=j+1;k<n;k++) {
      const factor=a[k][j]/a[j][j];
      for(let c=j;c<=n;c++) a[k][c]-=factor*a[j][c];
    }
  }
  const out=Array(n).fill(0);
  for(let j=n-1;j>=0;j--) {
    let sum=a[j][n];
    for(let k=j+1;k<n;k++) sum-=a[j][k]*out[k];
    out[j]=sum/a[j][j];
  }
  return out;
}

export function selectionSample():Sample {
  const random=rng(SEED);
  return Array.from({length:N},()=>{
    const x=random.normal(), z=random.normal(), v=random.normal(), e=random.normal();
    return {x,z,v,e,selected:-.2+.9*x+1.2*z+v>0};
  });
}

function logLikelihood(sample:Sample,coef:number[]) {
  return sample.reduce((sum,row)=>{
    const p=normalCdf(coef[0]+coef[1]*row.x+coef[2]*row.z);
    return sum+(row.selected?Math.log(p):Math.log1p(-p));
  },0);
}

/** Primera etapa probit con scoring de Fisher y búsqueda de paso. */
export function fitSelectionProbit(sample:Sample) {
  let coef=[0,0,0], converged=false;
  for(let iteration=0;iteration<50;iteration++) {
    const information=Array.from({length:3},()=>Array(3).fill(0)), score=[0,0,0];
    for(const row of sample) {
      const design=[1,row.x,row.z], index=coef[0]+coef[1]*row.x+coef[2]*row.z;
      const p=normalCdf(index), phi=density(index);
      const weight=phi*phi/(p*(1-p));
      const factor=(Number(row.selected)-p)*phi/(p*(1-p));
      for(let j=0;j<3;j++) {
        score[j]+=design[j]*factor;
        for(let k=0;k<3;k++) information[j][k]+=weight*design[j]*design[k];
      }
    }
    const direction=solve(information,score);
    if(!direction) break;
    const old=logLikelihood(sample,coef);
    let step=1, next=coef.map((v,j)=>v+step*direction[j]);
    while(step>1e-8 && logLikelihood(sample,next)<old-1e-10) {
      step/=2;
      next=coef.map((v,j)=>v+step*direction[j]);
    }
    const change=Math.max(...next.map((v,j)=>Math.abs(v-coef[j])));
    coef=next;
    if(change<1e-9) {converged=true;break;}
  }
  return {coef,converged};
}

function leastSquares(rows:number[][],y:number[]) {
  const k=rows[0].length, cross=Array.from({length:k},()=>Array(k).fill(0)), target=Array(k).fill(0);
  rows.forEach((row,i)=>row.forEach((v,j)=>{
    target[j]+=v*y[i];
    row.forEach((w,l)=>cross[j][l]+=v*w);
  }));
  return solve(cross,target);
}

/** Segunda etapa genuina: selección probit y OLS con razón inversa de Mills. */
export function fitSelectionOutcome(sample:Sample,probit:number[],rho:number):Estimates | null {
  const points:Point[]=[], simple:number[][]=[], corrected:number[][]=[], outcome:number[]=[];
  for(const row of sample) {
    const y=TRUE_INTERCEPT+TRUE_SLOPE*row.x+rho*row.v+Math.sqrt(1-rho*rho)*row.e;
    points.push({x:row.x,y,selected:row.selected});
    if(row.selected) {
      const index=probit[0]+probit[1]*row.x+probit[2]*row.z;
      simple.push([1,row.x]);
      corrected.push([1,row.x,density(index)/normalCdf(index)]);
      outcome.push(y);
    }
  }
  const ols=leastSquares(simple,outcome), heckman=leastSquares(corrected,outcome);
  return ols && heckman ? {points,selected:outcome.length,ols,heckman} : null;
}

function Marks({points,ols,heckman,xmin,xmax}:{points:Point[];ols:number[];heckman:number[];xmin:number;xmax:number}) {
  const {sx,sy}=usePlot();
  const line=(a:number,b:number,color:string,dash?:string)=><line x1={r2(sx(xmin))} y1={r2(sy(a+b*xmin))} x2={r2(sx(xmax))} y2={r2(sy(a+b*xmax))} stroke={color} strokeWidth={2.4} strokeDasharray={dash} />;
  return <g>
    {points.filter(p=>!p.selected).map((p,i)=>{const x=r2(sx(p.x)),y=r2(sy(p.y));return <path key={'n'+i} d={`M ${x-3.5} ${y-3.5} l 7 7 m -7 0 l 7 -7`} fill="none" stroke="var(--viz-4)" strokeWidth={1.5} opacity={.65} />;})}
    {points.filter(p=>p.selected).map((p,i)=><circle key={'s'+i} cx={r2(sx(p.x))} cy={r2(sy(p.y))} r={2.1} fill="var(--viz-1)" opacity={.55} />)}
    {line(TRUE_INTERCEPT,TRUE_SLOPE,'var(--viz-3)','2 4')}
    {line(ols[0],ols[1],'var(--viz-2)')}
    {line(heckman[0],heckman[1],'var(--viz-5)','6 4')}
  </g>;
}

/** Simulación de selección y corrección de Heckman, estimada en dos etapas. */
export default function HeckmanSelection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [rho,setRho]=useState(.8);
  const sample=useMemo(selectionSample,[]);
  const probit=useMemo(()=>fitSelectionProbit(sample),[sample]);
  const result=useMemo(()=>fitSelectionOutcome(sample,probit.coef,rho),[sample,probit.coef,rho]);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  const limits=useMemo(()=>{
    if(!result) return {xmin:-4,xmax:4,ymin:-6,ymax:7};
    const xmin=Math.floor(Math.min(...result.points.map(p=>p.x))), xmax=Math.ceil(Math.max(...result.points.map(p=>p.x)));
    const ys=[...result.points.map(p=>p.y),TRUE_INTERCEPT+TRUE_SLOPE*xmin,TRUE_INTERCEPT+TRUE_SLOPE*xmax,
      result.ols[0]+result.ols[1]*xmin,result.ols[0]+result.ols[1]*xmax,
      result.heckman[0]+result.heckman[1]*xmin,result.heckman[0]+result.heckman[1]*xmax];
    return {xmin,xmax,ymin:Math.floor(Math.min(...ys)-.3),ymax:Math.ceil(Math.max(...ys)+.3)};
  },[result]);
  return <Widget layout="bottom" hint={english ? "Change ρ and compare slopes; the same selection is retained as it moves." : "Cambia ρ y compara las pendientes; la misma selección se mantiene al moverlo."}
    onReset={()=>setRho(.8)}
    controls={<Slider label={english ? "Error correlation ρ" : "Correlación entre errores ρ"} min={-.9} max={.9} step={.05} value={rho} onChange={setRho} />}
    readouts={result && probit.converged ? <>
      <Readout label={english ? "Participate" : "Participan"} value={pct(result.selected/N,1)} />
      <Readout label={english ? "True slope" : "Pendiente verdadera"} value={num(TRUE_SLOPE,3)} />
      <Readout label={english ? "OLS on participants" : "OLS en participantes"} value={num(result.ols[1],3)} />
      <Readout label={english ? "Two-step Heckman" : "Heckman, dos etapas"} value={num(result.heckman[1],3)} emphasis />
      <Readout label={english ? "Mills coefficient" : "Coeficiente de Mills"} value={num(result.heckman[2],3)} />
    </> : <Readout label={english ? "Estimate" : "Estimación"} value={english ? "No convergence or singular matrix" : "No converge o matriz singular"} />}>
    <p style={paragraph}>{english ? <> Each mark is a person in a simulated population of {N}. Crosses show nonparticipants’ wages only because the simulation reveals them; in real data they are unobserved. Lines show the structural mean, OLS fit among participants and structural part of the Heckman fit.</> : <> Cada marca es una persona de una población simulada de {N}. Las cruces muestran salarios de quienes no participan solo porque conocemos la simulación; en datos reales no los observamos. Las rectas muestran la media estructural, el ajuste OLS entre participantes y la parte estructural del ajuste Heckman.</>}</p>
    {result && probit.converged && <>
      <Plot x={[limits.xmin,limits.xmax]} y={[limits.ymin,limits.ymax]} equal={false} height={300} xLabel={english ? "Education X" : "Educación X"} yLabel={english ? "Offered wage" : "Salario ofrecido"} ariaLabel={english ? "Wages and estimates with sample selection" : "Salarios y estimaciones con selección muestral"}>
        <Marks points={result.points} ols={result.ols} heckman={result.heckman} xmin={limits.xmin} xmax={limits.xmax} />
      </Plot>
      <Legend items={[{label:english ? 'Participate' : 'Participan',color:'var(--viz-1)',kind:'dot'},{label:english ? 'OLS on selected' : 'OLS seleccionados',color:'var(--viz-2)'},{label:english ? 'Heckman, structural mean' : 'Heckman, media estructural',color:'var(--viz-5)',kind:'dash'}]} />
      <p style={paragraph}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14"><path d="M 3 3 L 11 11 M 3 11 L 11 3" fill="none" stroke="var(--viz-4)" strokeWidth="1.5" /></svg>{' '}{english ? 'Do not participate (simulation only)' : 'No participan (solo en simulación)'}</p>
      <p style={paragraph}><svg aria-hidden="true" width="24" height="10" viewBox="0 0 24 10"><line x1="0" x2="24" y1="5" y2="5" stroke="var(--viz-3)" strokeWidth="2.4" strokeDasharray="2 4" /></svg>{' '}{english ? 'Structural mean (dotted)' : 'Media estructural (punteada)'}</p>
    </>}
    <p style={paragraph}>{english ? <> Model and exclusion: X, Z, v and η are independent standard normals. Offered wage is Y=1+1.1X+u, with u=ρv+√(1−ρ²)η. Y is observed when −0.2+0.9X+1.2Z+v&gt;0. Z affects participation but not Y directly and is independent of errors. This also equals accepting an offer exceeding threshold R=1.2+0.2X−1.2Z+u−v. Seed is {SEED}; changing ρ changes wages, not decisions.</> : <> Modelo y exclusión: X, Z, v y η son normales estándar independientes. El salario ofrecido es Y=1+1,1X+u, con u=ρv+√(1−ρ²)η. Se observa Y cuando −0,2+0,9X+1,2Z+v&gt;0. Z afecta a la participación pero no directamente a Y y es independiente de los errores. Esto también equivale a aceptar la oferta si supera el umbral R=1,2+0,2X−1,2Z+u−v. La semilla es {SEED}; al mover ρ cambian los salarios, no las decisiones.</>}</p>
    <p style={paragraph}>{english ? <> First stage: participation probit on a constant, X and Z for the whole sample. For each participant calculate λ=φ(estimated index)/Φ(estimated index); the second stage regresses observed wage on a constant, X and λ. The corrected line omits λ to represent the structural mean, not the selected sample’s prediction. Probit estimates coefficient {num(probit.coef[2],3)} for Z.</> : <> Primera etapa: probit de participación sobre constante, X y Z para toda la muestra. En cada participante calculamos λ=φ(índice estimado)/Φ(índice estimado); la segunda etapa regresa el salario observado sobre constante, X y λ. La recta corregida omite λ para representar la media estructural, no la predicción de los seleccionados. Probit estima para Z el coeficiente {num(probit.coef[2],3)}.</>}</p>
    <p style={paragraph}>{english ? "This is one sample and no correction is guaranteed to approach truth in every replicate. The method relies on joint normal specification and credible exclusion; zero correlation does not rule out all selection mechanisms. Standard errors are not shown: ordinary second-stage errors ignore that λ was estimated and require correction or full resampling." : <> Esta es una sola muestra y ninguna corrección tiene garantizado acercarse a la verdad en cada réplica. El método depende de la especificación conjunta normal y de una exclusión creíble; correlación cero no garantiza ausencia de todos los mecanismos de selección. No se presentan errores estándar: los habituales de la segunda regresión ignoran que λ se ha estimado y requieren una corrección o un remuestreo completo.</>}</p>
  </Widget>;
}
