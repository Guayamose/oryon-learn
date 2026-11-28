import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Toggle, Widget, num, r2, rng, useWidth } from '@/widgets/kit';

type Unit = { x: number; u: number; lane: number };
const units: Unit[] = (() => {
  const random = rng(14014);
  return Array.from({ length: 160 }, (_, i) => ({ x: -2 + 4 * (i + .5) / 160, u: random.uniform(), lane: random.uniform() }));
})();
const logistic = (z: number) => 1 / (1 + Math.exp(-z));
export function ipwPopulation(strength: number, weighted: boolean) {
  return units.map(a => {
    const e = logistic(strength * a.x), t = a.u < e ? 1 : 0;
    return { ...a, e, t, w: weighted ? (t ? 1 / e : 1 / (1 - e)) : 1 };
  });
}
const ess = (w: number[]) => w.reduce((a,b)=>a+b,0) ** 2 / w.reduce((a,b)=>a+b*b,0);

export default function IPWPseudoPopulation({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [strength, setStrength] = useState(1.5), [weighted, setWeighted] = useState(true);
  const data = useMemo(() => ipwPopulation(strength, weighted), [strength, weighted]);
  const [ref, width] = useWidth<HTMLDivElement>(640,260);
  const left = 46, right = width - 20, xPos = (x:number) => left + (x + 2) / 4 * (right-left);
  const group = (t:number) => data.filter(d=>d.t===t);
  const mean = (t:number) => { const a=group(t);return a.reduce((s,d)=>s+d.w*d.x,0)/a.reduce((s,d)=>s+d.w,0); };
  const summary = (t:number) => ess(group(t).map(d=>d.w));
  const maxWeight = Math.max(...data.map(d=>d.w));
  const radiusScale = Math.min(2.4, 20 / Math.sqrt(maxWeight));
  const textStyle={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget locale={locale} layout="bottom" hint={en ? "Enable weights and increase assignment strength; observe the circles and effective size." : "Activa los pesos y aumenta la intensidad de asignación; observa los círculos y el tamaño efectivo."}
    onReset={()=>{setStrength(1.5);setWeighted(true);}}
    controls={<><Slider label={en ? "Assignment strength" : "Intensidad de asignación"} min={0} max={3} step={.1} value={strength} onChange={setStrength}/><Toggle label={en ? "Enable IPW" : "Activar IPW"} checked={weighted} onChange={setWeighted}/></>}
    readouts={<><Readout label={en ? "Treated ESS" : "ESS tratados"} value={num(summary(1),1)} emphasis/><Readout label={en ? "Control ESS" : "ESS controles"} value={num(summary(0),1)}/><Readout label={en ? "Maximum weight" : "Peso máximo"} value={num(maxWeight,2)}/></>}>
    <p style={textStyle}>{en ? "Each circle is a unit; within each treatment state its area is proportional to its weight. The area scale adapts if an extreme weight appears. Each group’s vertical line marks its weighted mean X and the dashed line marks the full-sample mean." : "Cada círculo es una unidad; dentro de cada estado su área es proporcional a su peso. La escala de las áreas se adapta si aparece un peso extremo. La línea vertical de cada grupo marca su media ponderada de X y la línea discontinua marca la media de toda la muestra."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="260" viewBox={'0 0 '+width+' 260'} role="img" aria-label={en ? "Treated and control pseudopopulations by covariate X" : "Pseudopoblaciones tratada y control por covariable X"}>
      {[0,1].map(t=><g key={t}>
        <text x="4" y={t?147:41} fill="var(--ink)" fontSize="12">{t?'T = 1':'T = 0'}</text>
        <line x1={left} x2={right} y1={t?205:99} y2={t?205:99} stroke="var(--line)"/>
        <line x1={xPos(0)} x2={xPos(0)} y1={t?127:21} y2={t?205:99} stroke="var(--ink-2)" strokeDasharray="4 3"/>
        <line x1={r2(xPos(mean(t)))} x2={r2(xPos(mean(t)))} y1={t?127:21} y2={t?205:99} stroke={t?'var(--viz-2)':'var(--viz-1)'} strokeWidth="2"/>
        {group(t).map((d,i)=><circle key={i} cx={r2(xPos(d.x))} cy={r2((t?132:26)+d.lane*67)} r={r2(radiusScale*Math.sqrt(d.w))} fill={t?'var(--viz-2)':'var(--viz-1)'} fillOpacity=".55" stroke={t?'var(--viz-2)':'var(--viz-1)'} strokeWidth=".9" />)}
      </g>)}
      {[-2,-1,0,1,2].map(x=><text key={x} x={xPos(x)} y="226" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{x}</text>)}
      <text x={(left+right)/2} y="247" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? "Covariate X" : "Covariable X"}</text>
    </svg></div>
    <Legend items={[{label:(en ? 'Controls' : 'Controles'),color:'var(--viz-1)',kind:'dot'},{label:(en ? 'Treated' : 'Tratados'),color:'var(--viz-2)',kind:'dot'},{label:(en ? 'Full sample mean' : 'Media de toda la muestra'),color:'var(--ink-2)',kind:'dash'}]}/>
    <p style={textStyle}>{en ? "Generated data: 160 equally spaced X values from −2 to 2, with reproducible T draws according to e(X)=1/(1+exp(−aX)); a is the chosen strength. The propensity is known in this simulation. Weights are T/e(X)+(1−T)/(1−e(X)); without weighting they equal 1." : "Datos generados: 160 valores de X equiespaciados entre −2 y 2, con sorteo reproducible de T según e(X)=1/(1+exp(−aX)); a es la intensidad elegida. El propensity es conocido en esta simulación. Los pesos son T/e(X)+(1−T)/(1−e(X)); sin ponderación valen 1."}</p>
    <p style={textStyle}>{en ? "For each arm, ESS=(Σw)²/Σw². It measures weight concentration, not variance or the actual number of observations. Convergence to the whole population is a population property: in this finite sample means can remain apart and an extreme weight can dominate them. Observed balance does not prove absence of unmeasured confounding." : "Para cada brazo, ESS=(Σw)²/Σw². Es un indicador de concentración de pesos, no una varianza ni el número real de observaciones. La convergencia al total es una propiedad poblacional: en esta muestra finita las medias pueden seguir separadas y un peso extremo puede dominarlas. El balance observado no demuestra ausencia de confusión no medida."}</p>
  </Widget>;
}
