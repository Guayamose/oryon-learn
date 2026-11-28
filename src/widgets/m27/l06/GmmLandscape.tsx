import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Widget, num, r2, useWidth } from '@/widgets/kit';

const N=200, CRIT=5.991464547107979;
const A=[[1,0],[0,1],[1,1],[1,-1]];
const S=[1,4,9,16];
// Medias generadas con NumPy default_rng(270601), 200 vectores normales y S conocida.
const BASE=[.6776460497057503,-.47544946839992236,.20476958948271964,1.2667611287629648];
const WEIGHTS={identidad:[1,1,1,1],alternativo:[1,2,.5,1.5],optimo:[1,.25,1/9,1/16]};
const SHIFTS={sin:[0,0,0,0],transversal:[0,0,0,2],alineada:[1,0,1,1]};
type Weight=keyof typeof WEIGHTS;
type Scenario=keyof typeof SHIFTS;
type Mat=[number,number,number]; // matriz simétrica: 00, 01, 11

/** Minimizador, Hessiano y covarianza del estimador para el modelo lineal. */
export function computeGMM(weight:number[],b:number[]) {
  let h00=0,h01=0,h11=0,k00=0,k01=0,k11=0,t0=0,t1=0;
  for(let i=0;i<4;i++) {
    const [a,c]=A[i],w=weight[i],k=w*w*S[i];
    h00+=w*a*a; h01+=w*a*c; h11+=w*c*c; t0+=w*a*b[i]; t1+=w*c*b[i];
    k00+=k*a*a; k01+=k*a*c; k11+=k*c*c;
  }
  const det=h00*h11-h01*h01, u=h11/det, v=-h01/det, w=h00/det;
  const theta:[number,number]=[u*t0+v*t1,v*t0+w*t1];
  const objective=(x:number,y:number)=>A.reduce((sum,[a,c],i)=>sum+weight[i]*(a*x+c*y-b[i])**2,0);
  const criterion=objective(...theta);
  const covariance:Mat=[(u*u*k00+2*u*v*k01+v*v*k11)/N,
    (u*v*k00+(u*w+v*v)*k01+v*w*k11)/N,
    (v*v*k00+2*v*w*k01+w*w*k11)/N];
  return {theta,criterion,objective,hInverse:[u,v,w] as Mat,covariance};
}

function ellipse(center:[number,number], matrix:Mat):[number,number][] {
  const l00=Math.sqrt(matrix[0]), l10=matrix[1]/l00, l11=Math.sqrt(Math.max(0,matrix[2]-l10*l10));
  return Array.from({length:73},(_,i)=>{
    const t=2*Math.PI*i/72,c=Math.cos(t)*Math.sqrt(CRIT),s=Math.sin(t)*Math.sqrt(CRIT);
    return [center[0]+l00*c,center[1]+l10*c+l11*s];
  });
}

export default function GmmLandscape({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [weight,setWeight]=useState<Weight>('optimo');
  const [scenario,setScenario]=useState<Scenario>('sin');
  const [ref,width]=useWidth<HTMLDivElement>(640,260);
  const b=useMemo(()=>BASE.map((value,i)=>value+SHIFTS[scenario][i]),[scenario]);
  const model=useMemo(()=>computeGMM(WEIGHTS[weight],b),[weight,b]);
  const optimal=useMemo(()=>computeGMM(WEIGHTS.optimo,b),[b]);
  const J=N*optimal.criterion, p=Math.exp(-J/2);
  const criterionEllipse=ellipse(model.theta,model.hInverse.map(v=>v/N) as Mat);
  const confidenceEllipse=ellipse(model.theta,model.covariance);
  const height=270, centerX=width/2, cx=model.theta[0],cy=model.theta[1],range=1.2,steps=12;
  const project=(x:number,y:number,z:number):[number,number]=>{
    const u=(x-cx)/range,v=(y-cy)/range;
    return [centerX+(u-v)*(width-70)*.22,205+(u+v)*42-z*100];
  };
  const maxZ=Math.max(...[-1,1].flatMap(u=>[-1,1].map(v=>N*(model.objective(cx+u*range,cy+v*range)-model.criterion))));
  const paths:string[]=[];
  for(let line=0;line<=steps;line++) for(let axis=0;axis<2;axis++) {
    const fixed=-range+2*range*line/steps;
    const points=Array.from({length:steps+1},(_,j)=>{
      const varying=-range+2*range*j/steps,dx=axis?fixed:varying,dy=axis?varying:fixed;
      const z=N*(model.objective(cx+dx,cy+dy)-model.criterion)/maxZ;
      const [x,y]=project(cx+dx,cy+dy,z);
      return `${r2(x)},${r2(y)}`;
    }).join(' ');
    paths.push(points);
  }
  const span=Math.min(width-110,240),left=(width-span)/2,right=left+span,top=15,bottom=top+span,contourHeight=bottom+46;
  const extent=Math.max(.15,...criterionEllipse.flatMap(([x,y])=>[Math.abs(x-cx),Math.abs(y-cy)]),
    ...confidenceEllipse.flatMap(([x,y])=>[Math.abs(x-cx),Math.abs(y-cy)]))*1.2;
  const x2=(v:number)=>left+(v-(cx-extent))/(2*extent)*(right-left);
  const y2=(v:number)=>bottom-(v-(cy-extent))/(2*extent)*(bottom-top);
  const poly=(points:[number,number][])=>points.map(([x,y])=>`${r2(x2(x))},${r2(y2(y))}`).join(' ');
  return <Widget layout="bottom" hint={english ? "Change the weight and compare criterion shape with uncertainty; then add a violation." : "Cambia el peso y compara la forma del criterio con la incertidumbre; después añade una violación."}
    onReset={()=>{setWeight('optimo');setScenario('sin');}}
    controls={<>
      <Segmented label={english ? "Weight matrix" : "Matriz de peso"} value={weight} onChange={setWeight} options={[
        {value:'identidad',label:english ? 'Identity' : 'Identidad'},{value:'alternativo',label:english ? 'Other weight' : 'Otro peso'},{value:'optimo',label:english ? 'Known S⁻¹' : 'S⁻¹ conocida'}]} />
      <Segmented label={english ? "Moment shift" : "Desplazamiento de momentos"} value={scenario} onChange={setScenario} options={[
        {value:'sin',label:english ? 'None' : 'Ninguno'},{value:'transversal',label:english ? 'Transverse' : 'Transversal'},{value:'alineada',label:english ? 'Aligned' : 'Alineado'}]} />
    </>}
    readouts={<>
      <Readout label="θ̂₁" value={num(model.theta[0],3)} />
      <Readout label="θ̂₂" value={num(model.theta[1],3)} />
      <Readout label={english ? "Minimum nQ for chosen weight" : "Mínimo nQ del peso elegido"} value={num(N*model.criterion,3)} />
      <Readout label={english ? "J with S⁻¹" : "J con S⁻¹"} value={num(J,3)} />
      <Readout label={english ? "J p-value, χ²(2)" : "p de J, χ²(2)"} value={p<.0001?'<0.0001':num(p,4)} />
    </>}>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "The surface is n[Q(θ)−Q(θ̂)] for four moments and two parameters. Height is scaled per view; horizontal position is relative to the minimum, which changes with weight and shift." : <> La superficie es n[Q(θ)−Q(θ̂)] para cuatro momentos y dos parámetros. Su altura se escala para cada vista; la posición horizontal es relativa al mínimo, que cambia con el peso y el desplazamiento.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={english ? "Three-dimensional GMM criterion surface around the minimum" : "Superficie tridimensional del criterio GMM alrededor del mínimo"}>
        {paths.map((points,i)=><polyline key={i} points={points} fill="none" stroke={i%2?'var(--viz-1)':'var(--viz-3)'} opacity=".75" strokeWidth="1" />)}
        <circle cx={r2(project(cx,cy,0)[0])} cy={r2(project(cx,cy,0)[1])} r="5" fill="var(--viz-2)" />
        <text x={r2(width*.12)} y="264" fontSize="11" fill="var(--ink-2)">θ₂</text>
        <text x={r2(width*.86)} y="264" fontSize="11" fill="var(--ink-2)">θ₁</text>
      </svg>
      <Legend items={[{label:english ? 'Criterion contour' : 'Contorno del criterio',color:'var(--viz-1)',kind:'line'},{label:english ? 'Confidence region' : 'Región de confianza',color:'var(--viz-2)',kind:'dash'}]} />
      <svg width="100%" height={contourHeight} viewBox={`0 0 ${width} ${contourHeight}`} role="img" aria-label={english ? "Criterion contour and confidence ellipse around the estimate" : "Contorno del criterio y elipse de confianza alrededor del estimador"}>
        <line x1={left} x2={right} y1={r2(y2(cy))} y2={r2(y2(cy))} stroke="var(--line)" />
        <line x1={r2(x2(cx))} x2={r2(x2(cx))} y1={top} y2={bottom} stroke="var(--line)" />
        <polyline points={poly(criterionEllipse)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" />
        <polyline points={poly(confidenceEllipse)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5" strokeDasharray="5 4" />
        <circle cx={r2(x2(cx))} cy={r2(y2(cy))} r="4" fill="var(--ink)" />
        <text x={left} y={bottom+16} fontSize="10" fill="var(--ink-2)">{num(cx-extent,2)}</text>
        <text x={right} y={bottom+16} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(cx+extent,2)}</text>
        <text x={left-7} y={top+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(cy+extent,2)}</text>
        <text x={left-7} y={bottom+4} textAnchor="end" fontSize="10" fill="var(--ink-2)">{num(cy-extent,2)}</text>
        <text x={r2((left+right)/2)} y={bottom+34} textAnchor="middle" fontSize="11" fill="var(--ink-2)">θ₁</text>
        <text transform={`translate(${r2(Math.max(12,left-42))} ${r2((top+bottom)/2)}) rotate(-90)`} textAnchor="middle" fontSize="11" fill="var(--ink-2)">θ₂</text>
      </svg>
    </div>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "The blue contour satisfies Δ(nQ)=5.991; the dashed ellipse uses the estimator’s sandwich covariance for the chosen weight. They coincide for S⁻¹. This is a 95% region for the parameter targeted by that estimator in this Gaussian model; if moments are shifted, that parameter can differ from the structural one." : <> El contorno azul satisface Δ(nQ)=5,991; la elipse discontinua usa la covarianza sándwich del estimador con el peso elegido. Coinciden para S⁻¹. Es una región del 95 % para el parámetro al que apunta ese estimador en este modelo gaussiano; si los momentos están desplazados, ese parámetro puede diferir del estructural.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? "Model: Yᵢ=Aθ₀+δ+εᵢ, θ₀=(0.7; −0.4), A has rows (1,0), (0,1), (1,1), (1,−1), εᵢ∼N(0,S), S=diag(1; 4; 9; 16). Means of 200 NumPy-generated samples use seed 270601 and stay fixed when controls change. Q(θ)=(Aθ−Ȳ)ᵀW(Aθ−Ȳ). The alternative weight is diag(1; 2; 0.5; 1.5); S⁻¹ is known, not estimated." : <> Modelo: Yᵢ=Aθ₀+δ+εᵢ, θ₀=(0,7; −0,4), A con filas (1,0), (0,1), (1,1), (1,−1), εᵢ∼N(0,S), S=diag(1; 4; 9; 16). Se usan las medias de 200 muestras generadas con NumPy y semilla 270601; son fijas al cambiar controles. Q(θ)=(Aθ−Ȳ)ᵀW(Aθ−Ȳ). El otro peso es diag(1; 2; 0,5; 1,5); S⁻¹ es conocida, no estimada.</>}</p>
    <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{english ? 'J is always computed by minimizing with S⁻¹ even when another weight is shown, and compared with χ² on 2 degrees of freedom under valid moments. A transverse shift can raise J; aligned δ=A(1,0) moves the minimum without changing J. Failure to reject never proves moment validity. Reference: ' : 'J se calcula siempre minimizando con S⁻¹, aunque se vea otro peso, y se compara con χ² de 2 grados de libertad bajo momentos válidos. Un desplazamiento transversal puede elevar J; el alineado δ=A(1,0) mueve el mínimo sin cambiar J. No rechazar nunca demuestra validez de los momentos. Referencia: '}<a href="https://ymsc.tsinghua.edu.cn/__local/8/FF/7A/998D1EF7B0684489217437E9FC4_50F7336C_90E5D.pdf" target="_blank" rel="noreferrer">{english ? 'Hansen (1982), GMM and overidentifying restrictions' : 'Hansen (1982), GMM y restricciones de sobreidentificación'}</a>.</p>
  </Widget>;
}
