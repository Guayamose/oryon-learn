import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Plot,Curve,PointMark,Slider,Readout,Legend,type Vec2} from '@/widgets/kit';
import {base,cosPrice} from './math';
export default function COSConvergence({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [L,setL]=useState(6);const reference=useMemo(()=>cosPrice(100,100,.03,1,base,1024,12),[]);
 const points=useMemo(()=>[8,16,32,64,128,256,512].map((n,i)=>[i,Math.log10(Math.max(1e-14,Math.abs(cosPrice(100,100,.03,1,base,n,L)-reference)))] as Vec2),[L,reference]);
 return <Widget locale={locale} layout="bottom" hint={en ? "Indices 0 through 6 correspond to N = 8, 16, 32, 64, 128, 256, and 512. The numerical reference is COS with N = 1024 and L = 12. The error floor depends on the domain and arithmetic." : "Abscisas 0 a 6 corresponden a N = 8, 16, 32, 64, 128, 256 y 512. La referencia es COS con N = 1024 y L = 12; no es una solución exacta. El suelo depende del dominio y de la aritmética."} onReset={()=>setL(6)} controls={<Slider label={en ? "Window width L" : "Amplitud L"} value={L} min={2} max={12} step={1} onChange={setL}/>} readouts={<><Readout label={en ? "Reference" : "Referencia"} value={reference.toFixed(6)}/><Readout label="Error N = 512" value={(10**points[6][1]).toExponential(2)}/></>}><Legend items={[{label:(en ? "log₁₀ absolute error" : "log₁₀ error absoluto"),color:'var(--viz-1)',kind:'line'}]}/><Plot x={[-.2,6.2]} y={[-14,1]} equal={false} margin={{left:42,bottom:24}} height={260} xLabel={en ? "Index of N" : "Índice de N"} yLabel="log₁₀ error" ariaLabel={en ? "COS convergence" : "Convergencia de COS"}><Curve points={points} color="var(--viz-1)"/>{points.map((p,i)=><PointMark key={i} at={p} color="var(--viz-2)" r={4}/>)}</Plot></Widget>;
}

