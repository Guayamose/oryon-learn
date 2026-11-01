import { useEffect, useMemo, useState } from 'react';
import { Arrow, Draggable, Legend, Parametric, Plot, PointMark, Segmented, Slider, Widget, num, type Vec2 } from '@/widgets/kit';
import { makeSchedule, posterior, type ScheduleName } from './schedule';

export default function PosteriorMeanGeometry(){
  const [kind,setKind]=useState<ScheduleName>('lineal'),[t,setT]=useState(400),[x0,setX0]=useState<Vec2>([-1.5,.8]),[xt,setXt]=useState<Vec2>([1.2,1.4]),[mounted,setMounted]=useState(false);
  useEffect(()=>setMounted(true),[]);
  const schedule=useMemo(()=>makeSchedule(kind),[kind]),c=posterior(t,schedule.beta,schedule.abar);
  const contribution:Vec2=[c.c0*x0[0],c.c0*x0[1]],mean:Vec2=[contribution[0]+c.ct*xt[0],contribution[1]+c.ct*xt[1]],sd=Math.sqrt(c.variance);
  const constrain=(p:Vec2):Vec2=>[Math.max(-2.6,Math.min(2.6,p[0])),Math.max(-2.6,Math.min(2.6,p[1]))];
  return <Widget layout="bottom" hint="Arrastra x₀ y xₜ, mueve t hasta 1 y compara la media y la varianza condicional." onReset={()=>{setKind('lineal');setT(400);setX0([-1.5,.8]);setXt([1.2,1.4]);}}
    controls={<><Segmented label="Calendario" value={kind} onChange={setKind} options={[{value:'lineal',label:'Lineal'},{value:'coseno',label:'Coseno'}]}/><Slider label="Paso t" value={t} min={1} max={1000} step={1} onChange={setT}/></>}
    readouts={<><div><span style={{color:'var(--ink-2)'}}>Coeficiente de x₀</span><br/><strong>{num(c.c0,5)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Coeficiente de xₜ</span><br/><strong>{num(c.ct,5)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Varianza β̃ₜ por coordenada</span><br/><strong>{num(c.variance,7)}</strong></div><div><span style={{color:'var(--ink-2)'}}>Media condicional</span><br/><strong>({num(mean[0],3)}, {num(mean[1],3)})</strong></div></>}
  >
    <div style={{minWidth:0}}>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'0 0 .5rem'}}>Las flechas suman las contribuciones c₀x₀ y cₜxₜ. El gráfico inferior amplía la incertidumbre en torno a la media.</p>
      {mounted?<><div style={{maxWidth:500,margin:'0 auto'}}><Plot x={[-3.2,3.2]} y={[-3.2,3.2]} height={300} equal xLabel="x₁" yLabel="x₂" ariaLabel="Media posterior y sus dos contribuciones">
        <Arrow from={[0,0]} to={contribution} color="var(--viz-1)" width={2}/><Arrow from={contribution} to={mean} color="var(--viz-2)" width={2}/>
        <Draggable value={x0} onChange={setX0} constrain={constrain} color="var(--viz-1)" name="Dato x cero"/><Draggable value={xt} onChange={setXt} constrain={constrain} color="var(--viz-2)" name="Estado x t"/><PointMark at={mean} color="var(--viz-3)" r={5}/>
      </Plot></div>
      {t===1?<p style={{color:'var(--ink-2)',fontSize:'var(--text-sm)',textAlign:'center',margin:'1rem 0'}}>t = 1: la posterior es una masa puntual en x₀; β̃₁ = 0.</p>:<div style={{maxWidth:420,margin:'.8rem auto 0'}}><Plot x={[mean[0]-3*sd,mean[0]+3*sd]} y={[mean[1]-3*sd,mean[1]+3*sd]} height={230} equal margin={{left:45,bottom:25}} xLabel="x₁" yLabel="x₂" ariaLabel="Incertidumbre posterior ampliada">
        {[1,2].map(k=><Parametric key={k} f={a=>[mean[0]+k*sd*Math.cos(a),mean[1]+k*sd*Math.sin(a)]} color="var(--viz-3)" width={k===1?2:1} closed/>)}<PointMark at={mean} color="var(--viz-3)" r={4}/>
      </Plot></div>}</>:<div style={{minHeight:530}}/>}
      <div style={{marginTop:'.8rem'}}><Legend items={[{label:'x₀ y su contribución',color:'var(--viz-1)',kind:'line'},{label:'xₜ y su contribución',color:'var(--viz-2)',kind:'line'},{label:'Media y radios 1σ y 2σ',color:'var(--viz-3)'}]}/></div>
      <p style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',margin:'.5rem 0 0'}}>Con q(xₜ | xₜ₋₁) = N(√αₜ xₜ₋₁, βₜI), la posterior es N(c₀x₀ + cₜxₜ, β̃ₜI), con c₀ = √ᾱₜ₋₁ βₜ/(1 − ᾱₜ), cₜ = √αₜ(1 − ᾱₜ₋₁)/(1 − ᾱₜ) y β̃ₜ = βₜ(1 − ᾱₜ₋₁)/(1 − ᾱₜ). Para t = 1 no hay densidad gaussiana no degenerada. Los círculos ampliados son curvas de radio 1 y 2 desviaciones por coordenada, no regiones que contengan el 68 % y el 95 % de la masa en 2D. T = 1000; para coseno se aplica s = 0,008 y β ≤ 0,999 antes de acumular ᾱ.</p>
    </div>
  </Widget>;
}
