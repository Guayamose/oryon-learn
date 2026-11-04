import { useState } from 'react';
import { Legend, Readout, Segmented, Slider, Widget, num, r2, useWidth } from '@/widgets/kit';
import { panel, sdidView, type Estimator } from './sdid-model';

export default function SDIDWeightsView(){
  const [method,setMethod]=useState<Estimator>('sdid'),[unit,setUnit]=useState(1),[period,setPeriod]=useState(0),[ref,width]=useWidth<HTMLDivElement>(640,260);
  const {w,lambda,synthetic,estimate,signed}=sdidView(method),treated=panel.y[0],T=panel.periods,T0=panel.pre_periods;
  const left=48,right=width-14,top=16,bottom=150,x=(t:number)=>left+t/(T-1)*(right-left);
  const all=[...treated,...synthetic],low=Math.min(...all)-.3,high=Math.max(...all)+.3,y=(v:number)=>bottom-(v-low)/(high-low)*(bottom-top);
  const path=(a:number[])=>a.map((v,t)=>r2(x(t))+','+r2(y(v))).join(' ');
  const gridTop=213,gridBottom=400,gridLeft=48,gridRight=width-14,cw=(gridRight-gridLeft)/T,ch=(gridBottom-gridTop)/panel.n;
  const max=Math.max(...signed.flat().map(Math.abs)),coef=signed[unit][period],uw=unit===0?1:w[unit-1];
  const tw=period<T0?(method==='sc'?0:lambda[period]):1/(T-T0);
  const paragraph={color:'var(--ink-2)',fontSize:'var(--text-sm)',margin:'.6rem 0'};
  return <Widget layout="bottom" hint="Cambia de estimador y selecciona una celda para examinar su coeficiente." onReset={()=>{setMethod('sdid');setUnit(1);setPeriod(0);}}
    controls={<><Segmented label="Estimador" value={method} onChange={setMethod} options={[{value:'did' as const,label:'DiD'},{value:'sc' as const,label:'Control sintético'},{value:'sdid' as const,label:'DiD sintético'}]}/><Slider label="Unidad" min={0} max={10} step={1} value={unit} onChange={setUnit}/><Slider label="Período" min={0} max={17} step={1} value={period} onChange={setPeriod}/></>}
    readouts={<><Readout label="Efecto estimado" value={num(estimate,3)} emphasis/><Readout label="Coeficiente de celda" value={num(coef,4)}/><Readout label="Peso de unidad" value={num(uw,3)}/><Readout label="Peso temporal" value={num(tw,3)}/></>}>
    <p style={paragraph}>Arriba, compara la unidad tratada con su control; en DiD y SDID el control se desplaza por la brecha previa ponderada. Abajo, el color representa el coeficiente firmado de cada observación en el contraste final, con los pesos fijados.</p>
    <div ref={ref} style={{width:'100%'}}><svg width="100%" height="432" viewBox={'0 0 '+width+' 432'} role="img" aria-label="Trayectorias de la unidad tratada y su control y matriz de coeficientes del contraste">
      <rect x={r2(x(T0-.5))} y={top} width={r2(right-x(T0-.5))} height={bottom-top} fill="var(--viz-1)" fillOpacity=".08"/>
      <polyline points={path(treated)} fill="none" stroke="var(--viz-2)" strokeWidth="2.5"/><polyline points={path(synthetic)} fill="none" stroke="var(--viz-1)" strokeWidth="2.5" strokeDasharray="5 3"/>
      <text x={left-6} y={top+4} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(high,1)}</text><text x={left-6} y={bottom} textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(low,1)}</text>
      <text x={left} y="185" fill="var(--ink)" fontSize="12">Coeficientes del contraste por celda</text>
      {signed.map((row,i)=>row.map((v,t)=><rect key={`${i}:${t}`} x={r2(gridLeft+t*cw)} y={r2(gridTop+i*ch)} width={Math.max(1,cw-1)} height={Math.max(1,ch-1)} fill={v>0?'var(--viz-1)':v<0?'var(--viz-2)':'var(--line)'} fillOpacity={v===0?.22:.2+.8*Math.abs(v)/max} stroke={i===unit&&t===period?'var(--ink)':'none'} strokeWidth="1.5"/>))}
      {[0,1,5,10].map(i=><text key={i} x={gridLeft-7} y={gridTop+(i+.68)*ch} textAnchor="end" fill="var(--ink-2)" fontSize="10">{i}</text>)}
      {[0,3,6,9,12,15,17].map(t=><text key={t} x={gridLeft+(t+.5)*cw} y="415" textAnchor="middle" fill="var(--ink-2)" fontSize="10">{t}</text>)}<text x={(gridLeft+gridRight)/2} y="431" textAnchor="middle" fill="var(--ink)" fontSize="12">Período</text>
    </svg></div>
    <Legend items={[{label:'Unidad tratada',color:'var(--viz-2)'},{label:'Control mostrado',color:'var(--viz-1)',kind:'dash'},{label:'Coeficiente positivo',color:'var(--viz-1)',kind:'area'},{label:'Coeficiente negativo',color:'var(--viz-2)',kind:'area'}]}/>
    <p style={paragraph}>La unidad 0 es la tratada; 1 a 10 son controles. La intervención empieza en t=12. El coeficiente de la celda seleccionada se multiplica por su resultado al construir el contraste; sumar las 198 contribuciones reproduce la estimación. El peso de unidad es 1 para la tratada y ωᵢ para cada control; el temporal es λₜ antes y 1/6 después.</p>
    <p style={paragraph}>DiD usa pesos uniformes. El control sintético obtiene ω para ajustar el período previo y promedia las brechas posteriores; sus coeficientes previos directos son cero con los pesos fijados, aunque esos datos se usaron para aprender ω. SDID estima ω con el resultado previo tratado y λ para aproximar el promedio posterior de los controles. Los dos ajustes permiten intercepto y penalizan la suma de cuadrados de los pesos con 0,05.</p>
    <p style={paragraph}>Los coeficientes firmados del contraste no son los pesos no negativos de la regresión SDID. Como ω y λ se estiman del panel, la fórmula por celdas describe el contraste con esos pesos fijados. El panel es simulado, con efecto verdadero −2, factores y ruido; el ajuste previo no garantiza por sí solo un contrafactual válido. Véanse <a href="https://arxiv.org/abs/1812.09970" target="_blank" rel="noreferrer">Arkhangelsky y colaboradores</a>.</p>
  </Widget>;
}
