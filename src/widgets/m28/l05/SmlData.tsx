import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Plot, Segment, PointMark, Legend, Select, Readout, pct } from '@/widgets/kit';
import data from './sml-data.json';

type Period = keyof typeof data.periods;
type SetKey = 'size_value' | 'beta_deciles';
/** Compara la SML de mercado con los rendimientos medios de carteras públicas. */
export default function SmlData({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [period,setPeriod]=useState<Period>('1963-2024');
  const [group,setGroup]=useState<SetKey>('beta_deciles');
  const d=data.periods[period][group];
  return <Widget locale={locale} hint={en ? "Change the period and portfolio set. The cross-sectional slope describes their association." : "Cambia el periodo y el tipo de carteras. La pendiente transversal no es una estimación causal."} onReset={()=>{setPeriod('1963-2024');setGroup('beta_deciles');}}
    controls={<><Select label={en ? "Period" : "Periodo"} value={period} onChange={setPeriod} options={[{value:'1963-1990',label:'1963-1990'},{value:'1991-2024',label:'1991-2024'},{value:'1963-2024',label:'1963-2024'}]}/><Select label={en ? "Portfolios" : "Carteras"} value={group} onChange={setGroup} options={[{value:'beta_deciles',label:(en ? "Beta deciles" : "Deciles de beta")},{value:'size_value',label:(en ? "25 size and value portfolios" : "25 tamaño y valor")}]}/></>}
    readouts={<><Readout label={en ? "Months" : "Meses"} value={String(d.n)}/><Readout label={en ? "Annualized market premium" : "Prima de mercado anualizada"} value={pct(d.market_premium)}/><Readout label={en ? "Annualized cross-sectional slope" : "Pendiente transversal anualizada"} value={pct(d.slope)}/><Readout label={en ? "Annualized cross-sectional intercept" : "Intercepto transversal anualizado"} value={pct(d.intercept)}/></>}>
    <Legend items={[{label:(en ? "Portfolios" : "Carteras"),color:'var(--viz-1)',kind:'dot'},{label:(en ? "SML with observed premium" : "SML con prima observada"),color:'var(--ink-2)',kind:'line'},{label:(en ? "Cross-sectional fit" : "Ajuste transversal"),color:'var(--viz-2)',kind:'line'}]}/>
    <Plot x={[-.15,1.8]} y={[-.03,.22]} equal={false} height={300} xLabel={en ? "Estimated beta" : "Beta estimada"} yLabel={en ? "Annualized mean excess return" : "Exceso medio anualizado"} ariaLabel={en ? "Mean returns and betas of Kenneth French portfolios" : "Rendimientos medios y betas de carteras de Kenneth French"}>
      <Segment from={[0,0]} to={[1.8,1.8*d.market_premium]} color="var(--ink-2)" dashed/>
      <Segment from={[0,d.intercept]} to={[1.8,d.intercept+1.8*d.slope]} color="var(--viz-2)" />
      {d.points.map((p,i)=><PointMark key={i} at={[p.beta,p.mean]} color="var(--viz-1)" r={4}/>) }
    </Plot>
  </Widget>;
}
