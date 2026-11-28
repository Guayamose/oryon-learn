import { useMemo, useState } from 'react';
import { Legend, Readout, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { contrast, makeClusters, panel, times } from './event-model';

// Bonferroni para tres contrastes bilaterales: Φ⁻¹(1 − 0,05/6).
const z = 2.3939797998185104;
export default function TrendSensitivity({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [m, setM] = useState(.5), [trend, setTrend] = useState(0), [effect, setEffect] = useState(1);
  const [ref, width] = useWidth<HTMLDivElement>(640, 260), clusters = useMemo(makeClusters, []), data = panel(clusters, trend, effect);
  const difference = (a: number, b: number) => contrast(data, clusters, times.map(t => Number(t === a) - Number(t === b)));
  const pre = [difference(-2,-3), difference(-1,-2)], post = difference(0,-1);
  const bound = Math.max(...pre.map(p => Math.abs(p.estimate) + z*p.se));
  const interval = (v: number) => ({ lo: post.estimate - z*post.se - v*bound, hi: post.estimate + z*post.se + v*bound });
  const current = interval(m), threshold = Math.max(0, (Math.abs(post.estimate) - z*post.se) / bound);
  const maxM = 3, maxY = Math.max(.5, Math.abs(interval(maxM).lo), Math.abs(interval(maxM).hi))*1.08;
  const left = 48, right = width-16, top = 18, bottom = 210, x = (v: number) => left+v/maxM*(right-left), y=(v:number)=>bottom-(v+maxY)/(2*maxY)*(bottom-top);
  const path = [[0,interval(0).lo],[maxM,interval(maxM).lo],[maxM,interval(maxM).hi],[0,interval(0).hi]].map(([a,b])=>r2(x(a))+','+r2(y(b))).join(' ');
  const paragraph = { color:'var(--ink-2)', fontSize:'var(--text-sm)', margin:'.6rem 0' };
  return <Widget locale={locale} layout="bottom" hint={en ? "Increase M and inspect when the conservative interval reaches zero." : "Aumenta M y examina cuándo el intervalo conservador alcanza cero."} onReset={()=>{setM(.5);setTrend(0);setEffect(1);}}
    controls={<><Slider label={en ? "Relative magnitude M" : "Magnitud relativa M"} min={0} max={3} step={.05} value={m} onChange={setM}/><Slider label={en ? "Simulated differential trend" : "Tendencia diferencial simulada"} min={-.5} max={.5} step={.05} value={trend} onChange={setTrend}/><Slider label={en ? "Simulated initial effect" : "Efecto inicial simulado"} min={-1} max={2} step={.1} value={effect} onChange={setEffect}/></>}
    readouts={<><Readout label={en ? "Conservative 95% interval" : "Intervalo conservador 95 %"} value={'['+num(current.lo,2)+', '+num(current.hi,2)+']'} emphasis/><Readout label={en ? "Bound on prior changes" : "Cota de cambios previos"} value={num(bound,3)}/><Readout label={en ? "M at zero inclusion" : "M al incluir cero"} value={threshold>3?'> 3':num(threshold,2)}/></>}>
    <p style={paragraph}>{en ? "The colored region contains intervals for the effect at t=0 as a function of the allowed deviation from parallel trends. The vertical line marks the chosen M." : "La región coloreada contiene intervalos para el efecto en t=0 según cuánta desviación de la tendencia paralela admitas. La línea vertical señala el valor elegido de M."}</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="252" viewBox={'0 0 '+width+' 252'} role="img" aria-label={en ? "Conservative intervals versus relative deviation magnitude" : "Intervalos conservadores frente a la magnitud relativa de las desviaciones"}>
      <polygon points={path} fill="var(--viz-1)" fillOpacity=".17"/>
      <line x1={left} x2={right} y1={r2(y(0))} y2={r2(y(0))} stroke="var(--ink-2)" strokeDasharray="4 4"/>
      <line x1={x(0)} x2={x(maxM)} y1={r2(y(interval(0).lo))} y2={r2(y(interval(maxM).lo))} stroke="var(--viz-1)" strokeWidth="2"/>
      <line x1={x(0)} x2={x(maxM)} y1={r2(y(interval(0).hi))} y2={r2(y(interval(maxM).hi))} stroke="var(--viz-1)" strokeWidth="2"/>
      <line x1={r2(x(m))} x2={r2(x(m))} y1={r2(y(current.lo))} y2={r2(y(current.hi))} stroke="var(--viz-2)" strokeWidth="3"/>
      <text x={left-7} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(maxY,1)}</text><text x={left-7} y={y(0)+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">0</text><text x={left-7} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(-maxY,1)}</text>
      {[0,1,2,3].map(v=><text key={v} x={x(v)} y="229" textAnchor="middle" fill="var(--ink-2)" fontSize="11">{v}</text>)}<text x={(left+right)/2} y="250" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? 'Relative magnitude M' : 'Magnitud relativa M'}</text>
    </svg></div>
    <Legend items={[{label:en ? 'Conservative intervals' : 'Intervalos conservadores',color:'var(--viz-1)',kind:'area'},{label:en ? 'Chosen M' : 'M elegido',color:'var(--viz-2)'},{label:en ? 'Zero effect' : 'Efecto nulo',color:'var(--ink-2)',kind:'dash'}]}/>
    <p style={paragraph}>{en ? "Assume no anticipation and that the counterfactual gap change from t=−1 to t=0 is at most M times the largest true change among t=−3, −2 and −1. M=0 imposes parallel trends in the first post period. The deviation is an assumption, not something established by pre-treatment data." : "Supón que no hay anticipación y que el cambio contrafactual de la brecha de t=−1 a t=0 tiene magnitud como máximo M veces el mayor cambio verdadero entre t=−3, −2 y −1. M=0 impone paralelismo en el primer período posterior. La desviación es un supuesto, no una propiedad demostrada por los datos previos."}</p>
    <p style={paragraph}>{en ? <>The same reproducible event-study panel supplies three contrasts: two pre-period changes and the post-period change, with cluster standard errors. Their normal intervals use quantile {num(z,3)} to distribute the 5% error across three contrasts by Bonferroni. The pre-period bound is the maximum of |estimated change| plus its margin; M times that bound is added to the post-period margin. Under the normal approximation and assumptions above, asymptotic coverage is at least 95%.</> : <>El mismo panel reproducible del estudio de eventos aporta tres contrastes: dos cambios previos y el cambio posterior, con errores por clúster. Sus intervalos normales usan el cuantil {num(z,3)} para repartir el 5 % de error entre los tres contrastes por Bonferroni. La cota previa es el máximo de |cambio estimado| más su margen; al margen posterior se suma M por esa cota. Bajo validez de la aproximación normal y los supuestos anteriores, la cobertura asintótica es al menos del 95 %.</>}</p>
    <p style={paragraph}>{en ? 'This deliberately conservative construction incorporates pre-period uncertainty; it is not HonestDiD output. The procedures of ' : 'Esta construcción deliberadamente conservadora incorpora incertidumbre previa; no es la salida de HonestDiD. Los procedimientos de '}<a href="https://doi.org/10.1093/restud/rdad018" target="_blank" rel="noreferrer">Rambachan y Roth (2023)</a>{en ? ' use the estimated vector and its covariance for inference under trend restrictions. The shown threshold applies only to the interval in this figure.' : ' usan el vector estimado y su covarianza para obtener inferencia bajo restricciones de tendencias. El umbral mostrado corresponde solo al intervalo de esta figura.'}</p>
  </Widget>;
}
