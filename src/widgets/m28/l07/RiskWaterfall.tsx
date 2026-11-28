import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Segment, Slider, Readout, Legend, num } from '@/widgets/kit';

/** Varianza con tres factores correlacionados y un término específico hipotético. */
export default function RiskWaterfall({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [market,setMarket]=useState(1),[style,setStyle]=useState(.5),[industry,setIndustry]=useState(-.5),[specific,setSpecific]=useState(.01);
  const e=[market,style,industry], F=[[.04,.004,-.002],[.004,.0225,.003],[-.002,.003,.01]];
  const diag=e.map((v,i)=>v*v*F[i][i]);
  const cross=2*(e[0]*e[1]*F[0][1]+e[0]*e[2]*F[0][2]+e[1]*e[2]*F[1][2]);
  const total=diag.reduce((a,b)=>a+b,0)+cross+specific;
  const parts=[...diag,cross,specific], bound=Math.max(.02,...parts.map(Math.abs))*1.2;
  const labels=en ? ['Market','Style','Industry','Cross terms','Specific'] : ['Mercado','Estilo','Industria','Cruces','Específico'];
  return <Widget locale={locale} layout="bottom" hint={en ? "Cross terms can reduce variance. All terms add up to total variance. The controls represent hypothetical factor exposures." : "Los cruces pueden restar; todos los términos suman la varianza total. Las exposiciones son hipotéticas, no pesos de activos."} onReset={()=>{setMarket(1);setStyle(.5);setIndustry(-.5);setSpecific(.01);}}
    controls={<><Slider label={en ? "Market exposure" : "Exposición mercado"} value={market} min={-1} max={1.5} step={.1} onChange={setMarket}/><Slider label={en ? "Style exposure" : "Exposición estilo"} value={style} min={-1} max={1} step={.1} onChange={setStyle}/><Slider label={en ? "Industry exposure" : "Exposición industria"} value={industry} min={-1} max={1} step={.1} onChange={setIndustry}/><Slider label={en ? "Specific variance" : "Varianza específica"} value={specific} min={0} max={.03} step={.001} onChange={setSpecific}/></>}
    readouts={<><Readout label={en ? "Total variance" : "Varianza total"} value={num(total,4)}/><Readout label={en ? "Total volatility" : "Volatilidad total"} value={num(Math.sqrt(Math.max(0,total)),4)}/>{parts.map((v,i)=><Readout key={labels[i]} label={labels[i]} value={num(v,4)}/>)}</>}>
    <Legend items={labels.map((label,i)=>({label,color:`var(--viz-${i+1})`,kind:'line' as const}))}/>
    <Plot x={[-.6,6]} y={[-bound,bound]} equal={false} height={260} xStep={1} yLabel={en ? "Variance contribution" : "Contribución a varianza"} ariaLabel={en ? "Variance decomposition by factor and cross terms" : "Descomposición de varianza por factor y cruces"}>
      {parts.map((v,i)=><Segment key={i} from={[i+1,0]} to={[i+1,v]} color={`var(--viz-${i+1})`} width={14}/>)}
    </Plot>
  </Widget>;
}
