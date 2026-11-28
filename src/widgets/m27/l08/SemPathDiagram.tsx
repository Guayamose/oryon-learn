import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

type Mode = 'forward' | 'reverse' | 'redundant';
type Matrix = number[][];
const N = 600, SEED = 270803, ERROR_VARIANCE = .5;
const labels = ['X₁','X₂','X₃','X₄','X₅','X₆'];

/** Σ = ΛΦΛᵀ + Θ con indicadores puros y anclas unitarias. */
export function semCovariance(b: number, load2: number, load5: number): Matrix {
  const loadings = [1, load2, .7, 1, load5, .7];
  const phi = [[1, b], [b, 1 + b * b]];
  return loadings.map((li, i) => loadings.map((lj, j) =>
    li * lj * phi[i < 3 ? 0 : 1][j < 3 ? 0 : 1] + (i === j ? ERROR_VARIANCE : 0)));
}

/** Matriz de muestra generada una sola vez con el modelo indicado en el texto. */
export function observedCovariance(): Matrix {
  const random = rng(SEED), observations: number[][] = [];
  for (let i = 0; i < N; i++) {
    const a = random.normal(), b = .6 * a + random.normal();
    const load = [1,.8,.7,1,.9,.7];
    observations.push(load.map((v,j) => v * (j < 3 ? a : b) + Math.sqrt(ERROR_VARIANCE) * random.normal()));
  }
  const means = labels.map((_, j) => observations.reduce((s,row) => s + row[j], 0) / N);
  return labels.map((_, i) => labels.map((__, j) =>
    observations.reduce((s,row) => s + (row[i]-means[i])*(row[j]-means[j]), 0) / (N-1)));
}

function CovarianceTable({ title, matrix, residual = false }: { title: string; matrix: Matrix; residual?: boolean }) {
  return <div style={{minWidth:0}}>
    <div style={{fontWeight:600,fontSize:'var(--text-sm)',margin:'.6rem 0 .25rem',color:'var(--ink)'}}>{title}</div>
    <table aria-label={title} style={{width:'100%',tableLayout:'fixed',borderCollapse:'collapse',fontSize:'.75rem',fontVariantNumeric:'tabular-nums'}}>
      <thead><tr><th scope="col" /><th scope="col">X₁</th><th scope="col">X₂</th><th scope="col">X₃</th><th scope="col">X₄</th><th scope="col">X₅</th><th scope="col">X₆</th></tr></thead>
      <tbody>{matrix.map((row,i) => <tr key={i}><th scope="row" style={{color:'var(--ink-2)',padding:'.18rem 0'}}>{labels[i]}</th>{row.map((v,j) => {
        const intensity = r2(Math.min(35, Math.abs(v) * 55));
        const bg = residual ? `color-mix(in srgb, ${v < 0 ? 'var(--viz-2)' : 'var(--viz-1)'} ${intensity}%, transparent)` : 'transparent';
        return <td key={j} style={{textAlign:'center',padding:'.18rem 0',color:'var(--ink)',background:bg}}>{num(v,2)}</td>;
      })}</tr>)}</tbody>
    </table>
  </div>;
}

/** Explora medición, covarianza implicada y modelos latentes equivalentes. */
export default function SemPathDiagram({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [load2,setLoad2] = useState(.5), [load5,setLoad5] = useState(.6), [b,setB] = useState(.3);
  const [mode,setMode] = useState<Mode>('forward'), [correlation,setCorrelation] = useState(.35);
  const [ref,width] = useWidth<HTMLDivElement>(650,260);
  const observed = useMemo(observedCovariance, []);
  const implied = useMemo(() => semCovariance(b,load2,load5), [b,load2,load5]);
  const residual = observed.map((row,i) => row.map((v,j) => v-implied[i][j]));
  const maxResidual = Math.max(...residual.flat().map(Math.abs));
  const frobenius = Math.sqrt(residual.flat().reduce((s,v) => s+v*v,0));
  const structural = mode === 'forward' ? b : mode === 'reverse' ? b/(1+b*b) : b-correlation;
  const noiseVariance = mode === 'forward' ? 1 : mode === 'reverse' ? 1/(1+b*b) : 1+correlation*correlation;
  const parentVariance = mode === 'reverse' ? 1+b*b : 1;
  const ax = width*.25, bx = width*.75, top = 52, indicators = 220;
  const positions = [width*.09,width*.25,width*.41,width*.59,width*.75,width*.91];
  const arrowFrom = mode === 'reverse' ? bx-26 : ax+26;
  const arrowTo = mode === 'reverse' ? ax+26 : bx-26;
  const paragraph = {color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint={english ? "Adjust loadings and b; then change model and compare matrices." : "Ajusta las cargas y b; después cambia de modelo y compara las matrices."}
    onReset={() => {setLoad2(.5);setLoad5(.6);setB(.3);setMode('forward');setCorrelation(.35);}}
    controls={<>
      <Slider label={english ? "Loading of X₂" : "Carga de X₂"} min={.2} max={1.2} step={.05} value={load2} onChange={setLoad2} />
      <Slider label={english ? "Loading of X₅" : "Carga de X₅"} min={.2} max={1.2} step={.05} value={load5} onChange={setLoad5} />
      <Slider label={english ? "Latent covariance b" : "Covarianza latente b"} min={-.8} max={.8} step={.05} value={b} onChange={setB} />
      <Segmented label={english ? "Latent model" : "Modelo latente"} value={mode} onChange={setMode} options={[
        {value:'forward',label:'A → B'},{value:'reverse',label:'B → A'},{value:'redundant',label:english ? 'Add path' : 'Añadir camino'}]} />
      {mode === 'redundant' && <Slider label={english ? "Covariance of A and B error, c" : "Covarianza A y error de B, c"} min={-.8} max={.8} step={.05} value={correlation} onChange={setCorrelation} />}
    </>}
    readouts={<>
      <Readout label={english ? "Arrow coefficient" : "Coeficiente de la flecha"} value={num(structural,3)} emphasis />
      <Readout label={english ? "Latent error variance" : "Varianza del error latente"} value={num(noiseVariance,3)} />
      <Readout label={english ? "Largest |S − Σ|" : "Mayor |S − Σ|"} value={num(maxResidual,3)} />
      <Readout label={english ? "Norm of S − Σ" : "Norma de S − Σ"} value={num(frobenius,3)} />
    </>}>
    <p style={paragraph}>{english ? "Two latent variables produce six indicators. X₁ and X₄ fix scale with loading 1; the other fixed loadings are 0.7. Residual table colors show S − Σ: blue positive, orange negative." : <> Dos latentes producen seis indicadores. X₁ y X₄ fijan la escala con carga 1; las otras cargas fijas son 0,7. Los colores de la tabla residual muestran S − Σ: azul positivo, naranja negativo.</>}</p>
    <div ref={ref} style={{width:'100%',minWidth:0}}>
      <svg width="100%" height="250" viewBox={'0 0 '+width+' 250'} role="img" aria-label={english ? "Diagram of latents A and B, their indicators and paths" : "Diagrama de latentes A y B, sus indicadores y sus caminos"}>
        <defs>
          <marker id="sem-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--viz-1)" /></marker>
          <marker id="sem-arrow-alt" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--viz-2)" /></marker>
        </defs>
        {positions.map((x,i) => <line key={'line'+i} x1={r2(i<3?ax:bx)} y1={top+21} x2={r2(x)} y2={indicators-19} stroke="var(--viz-1)" strokeWidth="1.6" markerEnd="url(#sem-arrow)" />)}
        <line x1={r2(arrowFrom)} y1={top} x2={r2(arrowTo)} y2={top} stroke="var(--viz-2)" strokeWidth="2.2" markerEnd="url(#sem-arrow-alt)" />
        <text x={r2(width/2)} y={top-9} textAnchor="middle" fontSize="12" fill="var(--ink)">{num(structural,2)}</text>
        {mode === 'redundant' && <>
          <path d={'M '+r2(ax+12)+' '+(top+20)+' Q '+r2(width/2)+' 128 '+r2(bx-13)+' 126'} fill="none" stroke="var(--viz-2)" strokeWidth="2" strokeDasharray="5 3" markerStart="url(#sem-arrow-alt)" markerEnd="url(#sem-arrow-alt)" />
          <circle cx={r2(bx)} cy="126" r="14" fill="var(--surface)" stroke="var(--viz-2)" strokeWidth="1.5" />
          <text x={r2(bx)} y="130" textAnchor="middle" fontSize="11" fill="var(--ink)">ε</text>
          <rect x={r2(width/2-38)} y="109" width="76" height="16" fill="var(--surface)" />
          <text x={r2(width/2)} y="121" textAnchor="middle" fontSize="11" fill="var(--ink)">c = {num(correlation,2)}</text>
          <line x1={r2(bx)} y1="111" x2={r2(bx+17)} y2={top+15} stroke="var(--viz-2)" strokeWidth="1.6" markerEnd="url(#sem-arrow-alt)" />
        </>}
        {[['A',ax],['B',bx]].map(([name,x]) => <g key={String(name)}><ellipse cx={r2(Number(x))} cy={top} rx="24" ry="20" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="2" /><text x={r2(Number(x))} y={top+4} textAnchor="middle" fontSize="13" fill="var(--ink)">{name}</text></g>)}
        {positions.map((x,i) => <g key={labels[i]}><rect x={r2(x-14)} y={indicators-35} width="28" height="13" fill="var(--surface)" /><text x={r2(x)} y={indicators-24} textAnchor="middle" fontSize="10" fill="var(--ink-2)">{num([1,load2,.7,1,load5,.7][i],2)}</text><rect x={r2(x-18)} y={indicators-17} width="36" height="30" rx="4" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="1.5" /><text x={r2(x)} y={indicators+3} textAnchor="middle" fontSize="11" fill="var(--ink)">{labels[i]}</text></g>)}
      </svg>
    </div>
    <Legend items={[{label:english ? 'Measurement' : 'Medida',color:'var(--viz-1)'},{label:english ? 'Latent relation' : 'Relación latente',color:'var(--viz-2)'}]} />
    <p style={paragraph}>{english ? <> Matrix S comes from {N} simulated observations with seed {SEED}, A ∼ N(0,1), B = 0.6A + ζ and ζ ∼ N(0,1) independent of A. Loadings are (1; 0.8; 0.7) for A and (1; 0.9; 0.7) for B; measurement errors are independent normals with variance 0.5. S uses denominator n−1. These are not external data.</> : <> La matriz S procede de {N} observaciones simuladas con semilla {SEED}, A ∼ N(0,1), B = 0,6A + ζ y ζ ∼ N(0,1), independiente de A. Cargas: (1; 0,8; 0,7) para A y (1; 0,9; 0,7) para B; errores de medida independientes, normales y de varianza 0,5. S usa denominador n−1. No son datos externos.</>}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 19rem), 1fr))',gap:'1rem',minWidth:0}}>
      <CovarianceTable title={english ? "Observed S" : "Observada S"} matrix={observed} />
      <CovarianceTable title={english ? "Implied Σ" : "Implicada Σ"} matrix={implied} />
      <CovarianceTable title={english ? "Residual S − Σ" : "Residuo S − Σ"} matrix={residual} residual />
    </div>
    <p style={paragraph}>{english ? "The forward model uses Var(A)=1 and B=bA+ζ with Var(ζ)=1. Latent covariances are Var(B)=1+b² and Cov(A,B)=b; the six measurement errors have variance 0.5 and are mutually independent and independent of latents. Σ=ΛΦΛᵀ+Θ. Fixed restrictions recover b=Cov(X₁,X₄), X₂ loading=Cov(X₁,X₂), and X₅ loading=Cov(X₄,X₅)/(1+b²) in the population. Counting moments alone does not identify a general SEM." : <> El modelo directo usa Var(A)=1 y B=bA+ζ con Var(ζ)=1. Sus covarianzas latentes son Var(B)=1+b² y Cov(A,B)=b; los seis errores de medida tienen varianza 0,5 y son independientes entre sí y de las latentes. Σ=ΛΦΛᵀ+Θ. Las restricciones fijadas permiten recuperar b=Cov(X₁,X₄), la carga de X₂=Cov(X₁,X₂) y la de X₅=Cov(X₄,X₅)/(1+b²) en población. No basta contar momentos para identificar un SEM general.</>}</p>
    <p style={paragraph}>{english ? <> In the selected model, the variance of the latent at the arrow origin is {num(parentVariance,3)}. Reversing it gives A=[b/(1+b²)]B+η, Var(η)=1/(1+b²), and η independent of B in this Gaussian model: exactly the same Φ. You can add the bidirectional path Cov(A,ζ)=c: B=(b−c)A+ζ and Var(ζ)=1+c² preserve Φ for every shown c. Equations change, not Σ or fit. The bidirectional path correlates the error with A and the structural slope is no longer identified; equal fit does not decide causal direction.</> : <> En el modelo seleccionado, la varianza de la latente que origina la flecha es {num(parentVariance,3)}. Al invertirla, A=[b/(1+b²)]B+η, con Var(η)=1/(1+b²) y η independiente de B en este modelo gaussiano: produce exactamente la misma Φ. También puedes añadir el camino bidireccional Cov(A,ζ)=c: usando B=(b−c)A+ζ y Var(ζ)=1+c² se conserva Φ para cualquier c mostrado. Cambian las ecuaciones, no Σ ni su ajuste. El camino bidireccional hace que el error se correlacione con A y la pendiente estructural deje de identificarse; la igualdad de ajuste no decide una dirección causal.</>}</p>
  </Widget>;
}
