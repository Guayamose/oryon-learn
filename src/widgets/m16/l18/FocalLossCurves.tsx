import { useMemo, useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, pct, r2 } from '@/widgets/kit';
import { contribution, histogram, type Metric } from './FocalLossModel';

type Label='0'|'1';
const gx=(v:number)=>r2(42+280*v),gy=(v:number)=>r2(170-140*v);
const fmtSmall=(v:number)=>v>0&&v<1e-5?v.toExponential(2):num(v,6);

export default function FocalLossCurves({locale='es'}:{locale?:'es'|'en'}) {
  const en=locale==='en';
  const [gamma,setGamma]=useState(2), [alpha,setAlpha]=useState(.25), [pt,setPt]=useState(.95);
  const [label,setLabel]=useState<Label>('0'),[metric,setMetric]=useState<Metric>('loss');
  const y=Number(label) as 0|1, weight=y===1?alpha:1-alpha;
  const bins=useMemo(()=>histogram(gamma,alpha,metric),[gamma,alpha,metric]);
  const baseline=useMemo(()=>histogram(0,alpha,metric),[alpha,metric]);
  const sum=(rows:typeof bins)=>rows.reduce((s,b)=>s+b.positive+b.negative,0);
  const total=sum(bins),baseTotal=sum(baseline);
  const negatives=bins.reduce((s,b)=>s+b.negative,0),positives=bins.reduce((s,b)=>s+b.positive,0);
  const selected=contribution(pt,gamma,alpha,y,metric);
  const normal=contribution(pt,0,alpha,y,metric);
  const samplePoints=Array.from({length:99},(_,i)=>(i+1)/100);
  const scale=Math.max(...samplePoints.flatMap(p=>[contribution(p,0,alpha,y,metric),contribution(p,gamma,alpha,y,metric)]),1e-10);
  const curve=(g:number)=>samplePoints.map((p,i)=>`${i?'L':'M'} ${gx(p)} ${gy(contribution(p,g,alpha,y,metric)/scale)}`).join(' ');
  const maxBar=Math.max(...bins.map(b=>b.positive+b.negative),1e-10);
  const reset=()=>{setGamma(2);setAlpha(.25);setPt(.95);setLabel('0');setMetric('loss');};
  return <Widget layout="bottom" hint={en?"Change γ and α; compare loss and gradient magnitude on a hypothetical batch.":"Cambia γ y α; compara pérdida y magnitud del gradiente sobre un lote hipotético."} onReset={reset}
    controls={<>
      <Slider label={en?"Exponent γ":"Exponente γ"} min={0} max={5} step={.25} value={gamma} onChange={setGamma}/>
      <Slider label={en?"Positive weight α":"Peso positivo α"} min={.05} max={.95} step={.05} value={alpha} onChange={v=>setAlpha(r2(v))}/>
      <Slider label={en?"Correct-class probability p_t":"Probabilidad de la clase correcta p_t"} min={.01} max={.99} step={.01} value={pt} onChange={v=>setPt(r2(v))}/>
      <Segmented<Label> label={en?"Curve example class":"Clase del ejemplo de la curva"} value={label} onChange={setLabel} options={[{value:'0',label:(en?"Background, y = 0":"Fondo, y = 0")},{value:'1',label:(en?"Object, y = 1":"Objeto, y = 1")}]}/>
      <Segmented<Metric> label={en?"Displayed contribution":"Contribución mostrada"} value={metric} onChange={setMetric} options={[{value:'loss',label:(en?"Loss":"Pérdida")},{value:'grad',label:(en?"Gradient magnitude":"Magnitud del gradiente")}]}/>
    </>}
    readouts={<>
      <Readout label={metric==='loss'?(en?"Example focal loss":"Pérdida focal del ejemplo"):(en?"|Example focal gradient|":"|Gradiente focal del ejemplo|")} value={fmtSmall(selected)} emphasis/>
      <Readout label={en?"Same example with γ = 0":"Mismo ejemplo con γ = 0"} value={fmtSmall(normal)}/>
      <Readout label={en?"Ratio to γ = 0":"Cociente frente a γ = 0"} value={fmtSmall(selected/normal)}/>
      <Readout label={en?"Batch sum":"Suma del lote"} value={num(total,3)}/>
      <Readout label={en?"Sum with γ = 0":"Suma con γ = 0"} value={num(baseTotal,3)}/>
      <Readout label={en?"Fraction contributed by background":"Fracción aportada por fondo"} value={pct(negatives/total,1)}/>
    </>}>
    <p style={{fontSize:'var(--text-sm)',color:'var(--ink-2)'}}>{en ? <>For an object logit z and label y ∈ {"{"}0, 1{"}"}, pₜ is the probability assigned to the correct class. αₜ = α for object and 1 − α for background. The dashed curve fixes γ = 0 with the same α.</> : <>Para un logit z de objeto y etiqueta y ∈ {'{'}0, 1{'}'}, pₜ es la probabilidad asignada a la clase correcta. Se usa αₜ = α para objeto y 1 − α para fondo. La curva discontinua fija γ = 0 con el mismo α.</>}</p>
    <div style={{display:'flex',flexWrap:'wrap',gap:20}}>
      <div style={{flex:'1 1 290px',minWidth:0}}>
        <strong style={{fontSize:'var(--text-sm)'}}>{metric==='loss'?(en?"Loss per example":"Pérdida por ejemplo"):(en?"Gradient magnitude with respect to the logit":"Magnitud del gradiente respecto al logit")}</strong>
        <svg viewBox="0 0 340 205" role="img" aria-label={en ? `${metric === "loss" ? "Loss" : "Gradient magnitude"} curves versus correct-class probability` : `Curvas de ${metric==='loss'?'pérdida':'magnitud del gradiente'} frente a la probabilidad correcta`} style={{display:'block',width:'100%',height:'auto',maxWidth:500}}>
          {[0,.5,1].map(v=><g key={v}><line x1={gx(0)} x2={gx(1)} y1={gy(v)} y2={gy(v)} stroke="var(--line)"/><text x="37" y={gy(v)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{num(v*scale,2)}</text><text x={gx(v)} y="188" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{num(v,1)}</text></g>)}
          <path d={curve(0)} fill="none" stroke="var(--ink-2)" strokeWidth="1.8" strokeDasharray="4 3"/><path d={curve(gamma)} fill="none" stroke="var(--viz-1)" strokeWidth="2.3"/>
          <line x1={gx(pt)} x2={gx(pt)} y1="30" y2="170" stroke="var(--viz-2)" strokeDasharray="4 3"/><circle cx={gx(pt)} cy={gy(selected/scale)} r="4" fill="var(--viz-2)"/>
          <text x="182" y="202" textAnchor="middle" fontSize="12" fill="var(--ink-2)">pₜ</text>
        </svg>
        <Legend items={[{label:(en?"Focal with chosen γ":"Focal con γ elegido"),color:'var(--viz-1)'},{label:'γ = 0',color:'var(--ink-2)'},{label:(en?"Chosen example":"Ejemplo elegido"),color:'var(--viz-2)'}]}/>
      </div>
      <div style={{flex:'1 1 290px',minWidth:0}}>
        <strong style={{fontSize:'var(--text-sm)'}}>{en?"Contribution by pₜ interval":"Contribución por intervalo de pₜ"}</strong>
        <svg viewBox="0 0 340 205" role="img" aria-label={en?"Histogram of summed background and object contributions":"Histograma de suma de contribuciones de fondo y objeto"} style={{display:'block',width:'100%',height:'auto',maxWidth:500}}>
          {[0,.5,1].map(v=><g key={v}><line x1={gx(0)} x2={gx(1)} y1={gy(v)} y2={gy(v)} stroke="var(--line)"/><text x="37" y={gy(v)+4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{num(v*maxBar,1)}</text><text x={gx(v)} y="188" textAnchor="middle" fontSize="11" fill="var(--ink-2)">{num(v,1)}</text></g>)}
          {bins.map((b,i)=>{const n=b.negative/maxBar,p=b.positive/maxBar,x=gx(i/10)+2,w=24;return <g key={i}><rect x={x} y={gy(n)} width={w} height={r2(140*n)} fill="var(--viz-2)"/><rect x={x} y={gy(n+p)} width={w} height={r2(140*p)} fill="var(--viz-3)"/></g>})}
          <text x="182" y="202" textAnchor="middle" fontSize="12" fill="var(--ink-2)">pₜ</text>
        </svg>
        <Legend items={[{label:(en?"Background, y = 0":"Fondo, y = 0"),color:'var(--viz-2)'},{label:(en?"Object, y = 1":"Objeto, y = 1"),color:'var(--viz-3)'}]}/>
        <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Bars sum contributions; they do not count anchors. The vertical axis rescales with the controls. For the selected quantity, {num(negatives,3)} comes from background and {num(positives,3)} from objects.</> : <>Las barras suman contribuciones, no cuentan anchors; el eje vertical se reajusta con los controles. Son {num(negatives,3)} de fondo y {num(positives,3)} de objeto para la magnitud elegida.</>}</p>
      </div>
    </div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>Hypothetical batch of 100,000 anchors, not measured results. Background: 70,000 with pₜ = 0.995; 20,000 with 0.95; 7,000 with 0.75; 2,000 with 0.40. Object: 300 with 0.30; 400 with 0.60; 300 with 0.90. Each interval is [a, b), except the last which includes 1.</> : <>Lote hipotético de 100 000 anchors, no resultados medidos. Fondo: 70 000 con pₜ = 0,995; 20 000 con 0,95; 7000 con 0,75; 2000 con 0,40. Objeto: 300 con 0,30; 400 con 0,60; 300 con 0,90. Cada intervalo es [a, b), excepto el último que incluye 1.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>FL = −αₜ(1 − pₜ)<sup>γ</sup> log(pₜ). With t = 2y − 1, pₜ = sigmoid(tz), ∂FL/∂z = αₜt(1 − pₜ)<sup>γ</sup>[γpₜ log(pₜ) − (1 − pₜ)]. The sum of gradient magnitudes is not the total gradient: each anchor’s signs and Jacobians can cancel or alter the result.</> : <>FL = −αₜ(1 − pₜ)<sup>γ</sup> log(pₜ). Con t = 2y − 1, pₜ = sigmoide(tz), ∂FL/∂z = αₜt(1 − pₜ)<sup>γ</sup>[γpₜ log(pₜ) − (1 − pₜ)]. La suma de magnitudes de gradientes no es el gradiente total: los signos y jacobianos de cada anchor pueden cancelar o modificar el resultado.</>}</p>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? <>For γ = 0, weighted cross-entropy is recovered. The factor (1 − pₜ)<sup>γ</sup> multiplies the loss, but not the entire gradient: differentiation introduces another term. The greater relative contribution of difficult examples depends on the batch and α, and is not a universal guarantee. Model inspired by <a href="https://arxiv.org/abs/1708.02002" target="_blank" rel="noreferrer">Lin and colleagues</a>.</> : <>Para γ = 0 se recupera la entropía cruzada ponderada. El factor (1 − pₜ)<sup>γ</sup> multiplica la pérdida, pero no todo el gradiente: al derivar aparece otro término. El mayor aporte relativo de ejemplos difíciles depende del lote y de α, no es una garantía universal. Modelo inspirado por <a href="https://arxiv.org/abs/1708.02002" target="_blank" rel="noreferrer">Lin y colaboradores</a>.</>}</p>
  </Widget>;
}
