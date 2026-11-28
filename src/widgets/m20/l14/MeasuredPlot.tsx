import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import {Plot,usePlot} from '@/widgets/kit';

type Series={name:string;color:string;points:[number,number][]};
function Marks({series}:{series:Series[]}){const {sx,sy}=usePlot();return <>{series.map(s=><g key={s.name}><polyline points={s.points.map(p=>`${sx(p[0])},${sy(p[1])}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2"/>{s.points.map((p,i)=><circle key={i} cx={sx(p[0])} cy={sy(p[1])} r="4" fill={s.color} stroke="var(--viz-surface)" strokeWidth="1"/>)}</g>)}</>}
export default function MeasuredPlot({series,x,y,xLabel,yLabel,locale='es'}:{series:Series[];x:[number,number];y:[number,number];xLabel:string;yLabel:string;locale?:Locale}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

 return <><div style={{display:'flex',flexWrap:'wrap',gap:'1rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{series.map(s=><span key={s.name}><span style={{color:s.color}}>●</span> {s.name}</span>)}</div><Plot x={x} y={y} equal={false} height={260} grid="major" xLabel={xLabel} yLabel={yLabel} margin={{left:56,right:18,top:14,bottom:36}} ariaLabel={`${yLabel}${en ? " versus " : " frente a "}${xLabel}`}><Marks series={series}/></Plot></>;
}
