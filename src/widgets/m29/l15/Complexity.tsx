import {useState} from 'react';
import {Widget,Plot,Curve,Slider,Readout,Legend,num} from '@/widgets/kit';
function cost(eps:number,alpha:number,beta:number,gamma:number){
 const L=Math.ceil(Math.log2(Math.SQRT2/eps)/alpha),V=Array.from({length:L+1},(_,l)=>2**(-beta*l)),C=V.map((_,l)=>2**(gamma*l));
 const sum=V.reduce((s,v,l)=>s+Math.sqrt(v*C[l]),0);
 const ml=V.reduce((s,v,l)=>s+Math.ceil(2/eps**2*Math.sqrt(v/C[l])*sum)*C[l],0);
 const mc=Math.ceil(2/eps**2)*C[L];return [mc,ml];
}
export default function Complexity({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [alpha,setAlpha]=useState(1),[beta,setBeta]=useState(1),[gamma,setGamma]=useState(1),rows=Array.from({length:31},(_,i)=>{const p=1+i*.1,e=10**-p;const [mc,ml]=cost(e,alpha,beta,gamma);return {p,mc:Math.log10(mc),ml:Math.log10(ml)};});
 const hi=Math.max(...rows.map(x=>Math.max(x.mc,x.ml)))+.3,regime=Math.abs(beta-gamma)<1e-9?'β = γ':beta>gamma?'β > γ':'β < γ';
 return <Widget layout="bottom" hint={en?'Allocation calculation with Vℓ=2⁻ᵝˡ, Cℓ=2ᵞˡ and bias 2⁻ᵅᴸ; these are not observed times.':'Cálculo de asignación con Vℓ=2⁻ᵝˡ, Cℓ=2ᵞˡ y sesgo 2⁻ᵅᴸ; no son tiempos observados.'} onReset={()=>{setAlpha(1);setBeta(1);setGamma(1)}} controls={<><Slider label={en?'Bias exponent α':'Exponente de sesgo α'} value={alpha} min={.5} max={2} step={.1} onChange={setAlpha}/><Slider label={en?'Variance exponent β':'Exponente de varianza β'} value={beta} min={.5} max={2} step={.1} onChange={setBeta}/><Slider label={en?'Cost exponent γ':'Exponente de coste γ'} value={gamma} min={.5} max={2} step={.1} onChange={setGamma}/></>} readouts={<><Readout label={en?'Regime':'Régimen'} value={regime}/><Readout label={en?'Assumption α≥min(β,γ)/2':'Hipótesis α≥min(β,γ)/2'} value={alpha>=Math.min(beta,gamma)/2?(en?'satisfied in this model':'cumplida en este modelo'):(en?'not satisfied':'no cumplida')}/><Readout label={en?'MLMC cost at ε=10⁻³':'Coste MLMC a ε=10⁻³'} value={cost(.001,alpha,beta,gamma)[1].toExponential(2)}/></>}>
 <Legend items={[{label:en?'Fine MC':'MC fino',color:'var(--viz-1)',kind:'line'},{label:'MLMC',color:'var(--viz-2)',kind:'line'}]}/><Plot x={[1,4]} y={[0,hi]} height={270} equal={false} margin={{left:42,right:12,top:10,bottom:20}} xStep={1} ariaLabel={en?'Modeled cost versus tolerance':'Coste modelado frente a tolerancia'}><Curve points={rows.map(r=>[r.p,r.mc])} color="var(--viz-1)"/><Curve points={rows.map(r=>[r.p,r.ml])} color="var(--viz-2)"/></Plot>
 <p>{en?'The horizontal axis is −log₁₀ ε and the vertical axis is log₁₀ cost. We reserve ε²/2 for squared bias and ε²/2 for variance, and round sample sizes upward. These are idealized bounds with unit constants, not a runtime prediction.':'El eje horizontal es −log₁₀ ε y el vertical log₁₀ del coste. Se reservan ε²/2 al sesgo cuadrado y ε²/2 a la varianza, y se redondean tamaños al alza. Son cotas idealizadas con constantes unidad, no una predicción de tiempo de ejecución.'}</p>
 </Widget>;
}
