import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, Legend, num } from '@/widgets/kit';
import data from './data.json';

export default function Approximation({ locale }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [degree, setDegree] = useState(1);
  const [i, setI] = useState(1);
  const n = [20, 40, 80, 160, 320][i];
  const row = data.polys.find(r => r.degree === degree && r.n === n)!;
  const total = row.approximation + row.estimation + row.noise;
  const scale = Math.max(.8, total) * 1.1;
  const parts = [row.approximation, row.estimation, row.noise];
  const names = [tr("aproximación", "approximation"), tr("estimación", "estimation"), tr("ruido", "noise")];
  return <Widget locale={locale} onReset={() => {setDegree(1);setI(1);}} hint={tr("Busca el grado con menor riesgo para cada tamaño. Los valores son medias de 200 muestras, no una garantía para una muestra concreta.", "Find the degree with the lowest risk for each sample size. Values are averages over 200 samples, not a guarantee for any individual sample.")}
    controls={<><Slider label={tr("Grado del polinomio", "Polynomial degree")} min={0} max={5} step={1} value={degree} onChange={setDegree}/><Slider label={tr("Tamaño de muestra", "Sample size")} min={0} max={4} step={1} value={i} onChange={setI} format={v => String([20,40,80,160,320][v])}/></>}
    readouts={<><Readout label={tr("Aproximación", "Approximation")} value={num(row.approximation,4)}/><Readout label={tr("Estimación media", "Mean estimation")} value={num(row.estimation,4)}/><Readout label={tr("Ruido irreducible", "Irreducible noise")} value={num(row.noise,4)}/><Readout label={tr("Riesgo total medio", "Mean total risk")} value={num(total,4)} emphasis/></>}>
    <svg viewBox="0 0 500 170" role="img" aria-label={tr("Descomposición del riesgo medio de un polinomio", "Decomposition of mean polynomial risk")} style={{width:'100%',maxWidth:600}}>
      <text x="15" y="35" fill="var(--ink-2)" fontSize="15">{tr("Riesgo medio", "Mean risk")}</text>
      {parts.map((v,j) => <rect key={j} x={15+430*parts.slice(0,j).reduce((a,b)=>a+b,0)/scale} y="55" width={430*v/scale} height="45" fill={`var(--viz-${j+1})`}/>)}
      <line x1="15" x2="445" y1="110" y2="110" stroke="var(--viz-axis)"/><text x="15" y="135" fill="var(--ink-2)" fontSize="14">0</text><text x="445" y="135" textAnchor="end" fill="var(--ink-2)" fontSize="14">{num(scale,2)}</text>
    </svg><Legend items={names.map((label,i)=>({label,color:`var(--viz-${i+1})`,kind:'area' as const}))}/>
  </Widget>;
}
