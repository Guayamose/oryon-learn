import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2 } from '@/widgets/kit';

type Matrix = [number, number, number, number];
type Mode = 'linear' | 'tanh';
const mul = (a:Matrix,b:Matrix):Matrix => [a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3]];
export function norm2(m:Matrix) {
  const s = m.reduce((sum,x)=>sum+x*x,0), det = m[0]*m[3]-m[1]*m[2];
  return Math.sqrt(Math.max(0,(s+Math.sqrt(Math.max(0,s*s-4*det*det)))/2));
}
export function temporalCurve(rho:number, coupling:number, initial:number, mode:Mode) {
  let x=initial, y=initial, product:Matrix=[1,0,0,1];
  const values=[1];
  for(let t=0;t<40;t++) {
    const u=rho*x+coupling*y, v=rho*y;
    const nx=mode==='tanh'?Math.tanh(u):u, ny=mode==='tanh'?Math.tanh(v):v;
    const dx=mode==='tanh'?1-nx*nx:1, dy=mode==='tanh'?1-ny*ny:1;
    product=mul([dx*rho,dx*coupling,0,dy*rho],product);
    x=nx; y=ny; values.push(norm2(product));
  }
  return values;
}
const X=(i:number)=>r2(42+i*6.5), Y=(v:number)=>r2(175-155*(Math.max(-12,Math.min(6,Math.log10(Math.max(v,1e-12))))+12)/18);

export default function TemporalJacobians({locale='es'}:{locale?:'es'|'en'}) {
 const en=locale==='en';
  const [rho,setRho]=useState(.9), [coupling,setCoupling]=useState(1), [initial,setInitial]=useState(.5), [mode,setMode]=useState<Mode>('linear');
  const values=temporalCurve(rho,coupling,initial,mode), peak=Math.max(...values), end=values.at(-1)!;
  const line=values.map((v,i)=>`${X(i)},${Y(v)}`).join(' ');
  return <Widget layout="bottom" hint={en?"Compare the normal matrix with the triangular one and change activation.":"Compara la matriz normal con la triangular y cambia la activación."} onReset={()=>{setRho(.9);setCoupling(1);setInitial(.5);setMode('linear');}}
    controls={<><Segmented<Mode> label={en?"Activation":"Activación"} value={mode} onChange={setMode} options={[{value:'linear',label:(en?"Linear":"Lineal")},{value:'tanh',label:'Tanh'}]}/><Slider label={en?"Spectral radius ρ":"Radio espectral ρ"} min={0.1} max={1.4} step={.05} value={rho} onChange={setRho}/><Slider label={en?"Non-normal coupling":"Acoplamiento no normal"} min={0} max={3} step={.1} value={coupling} onChange={setCoupling}/><Slider label={en?"Initial state in each coordinate":"Estado inicial en cada coordenada"} min={.1} max={2} step={.1} value={initial} onChange={setInitial}/></>}
    readouts={<><Readout label={en?"Initial norm":"Norma inicial"} value="1.00"/><Readout label={en?"Maximum over 40 steps":"Máximo en 40 pasos"} value={num(peak,3)} emphasis/><Readout label={en?"Norm at step 40":"Norma en el paso 40"} value={num(end,6)}/><Readout label={en?"Norm of W":"Norma de W"} value={num(norm2([rho,coupling,0,rho]),3)}/></>}>
    <p>{en?"Explicit model without input: W = [[ρ, coupling], [0, ρ]], h₀ = (s,s). The curve is the spectral norm of the product Jₜ ··· J₁, not a measurement from a trained network.":"Modelo explícito sin entrada: W = [[ρ, acoplamiento], [0, ρ]], h₀ = (s,s). La curva es la norma espectral del producto Jₜ ··· J₁, no una medida de una red entrenada."}</p>
    <svg viewBox="0 0 320 205" role="img" aria-label={en?"Spectral norm of the accumulated Jacobian across forty steps":"Norma espectral del Jacobiano acumulado a través de cuarenta pasos"} style={{width:'100%',maxWidth:640,display:'block',margin:'auto'}}>
      {[-12,-6,0,6].map(v=><g key={v}><line x1="42" x2="302" y1={Y(10**v)} y2={Y(10**v)} stroke="var(--line)"/><text x="38" y={Y(10**v)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{`10^${v}`}</text></g>)}
      <polyline points={line} fill="none" stroke="var(--viz-1)" strokeWidth="2.5"/><text x="172" y="199" textAnchor="middle" fontSize="12" fill="var(--ink-2)">{en?"Steps: 0 to 40":"Pasos: 0 a 40"}</text>
    </svg>
    <Legend items={[{label:(en?"Spectral norm of product":"Norma espectral del producto"),color:'var(--viz-1)'}]}/>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Logarithmic scale, visually clipped between 10⁻¹² and 10⁶. With tanh the displayed trajectory is differentiated; saturation at each step modifies the Jacobian. A norm greater than one permits amplification in some direction, not every direction.</> : <>Escala logarítmica, recortada visualmente entre 10⁻¹² y 10⁶. Con tanh se deriva la trayectoria mostrada; la saturación de cada paso modifica el Jacobiano. Una norma mayor que uno permite amplificación en alguna dirección, no en todas.</>}</p>
  </Widget>;
}
