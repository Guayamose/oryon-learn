import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Segmented, Readout, LineChart } from '@/widgets/kit';
import data from './growth.json';
type Kind='interval'|'half'|'rect';
export default function GrowthPlot({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [kind,setKind]=useState<Kind>('interval'), dim=kind==='interval'?2:kind==='half'?3:4;
  const measured=(r:typeof data[number])=>kind==='interval'?r.intervals:kind==='half'?r.halfplanes:r.rect_generic_max;
  const bound=(r:typeof data[number])=>kind==='interval'?r.sauer2:kind==='half'?r.sauer3:r.sauer4;
  const series=[{name:kind==='rect'?tr("máximo en permutaciones", "maximum over permutations"):tr("crecimiento exacto", "exact growth"),points:data.map(r=>[r.n,Math.log2(measured(r))] as [number,number]),color:'var(--viz-1)'},{name:tr("cota de Sauer", "Sauer bound"),points:data.map(r=>[r.n,Math.log2(bound(r))] as [number,number]),color:'var(--viz-2)',dashed:true},{name:tr("todos los etiquetados", "all labelings"),points:data.map(r=>[r.n,r.n] as [number,number]),color:'var(--viz-3)',dashed:true}];
  return <Widget locale={locale} onReset={()=>setKind('interval')} hint={tr("Los rectángulos se enumeraron para todos los órdenes de coordenadas distintos con n ≤ 7. La curva es un máximo entre esas configuraciones genéricas.", "Rectangles were enumerated for all distinct coordinate orders with n ≤ 7. The curve is a maximum over those generic configurations.")}
    controls={<Segmented label={tr("Clase", "Class")} value={kind} onChange={setKind} options={[{value:'interval',label:tr("Intervalos", "Intervals")},{value:'half',label:tr("Semiplanos", "Half-planes")},{value:'rect',label:tr("Rectángulos", "Rectangles")}]}/>}
    readouts={<><Readout label={tr("Dimensión VC", "VC dimension")} value={String(dim)}/><Readout label={tr("Etiquetados para n=7", "Labelings for n=7")} value={String(measured(data[6]))}/><Readout label={tr("Cota de Sauer para n=7", "Sauer bound for n=7")} value={String(bound(data[6]))} emphasis/></>}>
    <LineChart height={250} series={series} x={{label:tr("n puntos", "n points"),domain:[1,7]}} y={{label:tr("log₂ número de etiquetados", "log₂ number of labelings"),domain:[0,7]}}/>
  </Widget>;
}
