import type { Locale } from '@/lib/i18n';
import { useCallback, useMemo, useState } from 'react';
import { Widget, Slider, Readout, Callout, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Surface, Points3D, Label3D } from '@/widgets/kit/Scene3D';
import { svi,gfun } from './math';
export default function SurfaceArbitrage({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [slope,setSlope]=useState(.12),[calendar,setCalendar]=useState(0);const theme=useThemeTokens();
 const calc=useCallback((k:number,T:number)=>{const x=svi(k,{a:.025,b:slope,rho:-.4,m:0,s:.2}),w=T*x.w+calendar*T*(T-.6),wt=x.w+calendar*(2*T-.6);return {w,wt,g:w>0?gfun(k,w,T*x.wk,T*x.wkk):-Infinity};},[slope,calendar]);
 const d=useMemo(()=>{const marked:{k:number;T:number;w:number}[]=[];let butterflies=0,cal=0,invalid=0,maxw=.01;for(let i=0;i<=24;i++)for(let j=0;j<=15;j++){const k=-.8+1.6*i/24,T=.25+1.5*j/15,x=calc(k,T);maxw=Math.max(maxw,x.w);if(x.w<=0)invalid++;else{if(x.g<0)butterflies++;if(x.wt<0)cal++;}if(x.w<=0||x.g<0||x.wt<0)marked.push({k,T,w:x.w});}const scale=2/maxw,bad:Vec3[]=marked.map(x=>[2*x.k,x.T-1,Math.max(0,scale*x.w)+.04]);return {bad,butterflies,cal,invalid,maxw,scale};},[calc]);
 const surface=useCallback((x:number,y:number)=>Math.max(0,d.scale*calc(x/2,y+1).w),[calc,d.scale]);
 return <Widget locale={locale} layout="bottom" hint={en ? "Red dots mark g < 0, ∂T w < 0, or nonpositive variance. Height is normalized by the maximum on the grid, and the surface is clipped at zero to display invalid values." : "Puntos rojos señalan g < 0, ∂T w < 0 o varianza no positiva. La altura se normaliza por el máximo de la rejilla; la superficie se recorta a cero para dibujar valores inválidos."} onReset={()=>{setSlope(.12);setCalendar(0);}}
  controls={<><Slider label={en ? "Wing slope b" : "Pendiente de alas b"} value={slope} min={.02} max={.8} step={.02} onChange={setSlope}/><Slider label={en ? "Calendar term" : "Término de calendario"} value={calendar} min={-.02} max={.02} step={.005} onChange={setCalendar} format={v=>v.toFixed(3)}/></>}
  readouts={<><Readout label={en ? "Maximum w on the grid" : "Máxima w en rejilla"} value={d.maxw.toFixed(3)}/><Readout label={en ? "Points with negative g" : "Puntos con g negativo"} value={String(d.butterflies)}/><Readout label={en ? "Points with negative calendar slope" : "Puntos con calendario negativo"} value={String(d.cal)}/><Readout label={en ? "Nonpositive variances" : "Varianzas no positivas"} value={String(d.invalid)}/>{d.bad.length>0&&<Callout tone="warn">{en ? 'The grid contains violations of no-arbitrage conditions.' : 'La rejilla contiene condiciones incompatibles con ausencia de arbitraje.'}</Callout>}</>}>
  <Scene3D height={330} camera={[4,-6,4]} extent={2} grid={false} axes={false} ariaLabel={en ? "Total variance surface and arbitrage points" : "Superficie de varianza total y puntos de arbitraje"}><Surface f={surface} x={[-1.6,1.6]} y={[-.75,.75]} resolution={35}/><Points3D points={d.bad} color={theme.viz[7]} size={.035}/><Label3D at={[1.8,-.75,0]} text="k →"/><Label3D at={[-1.6,.95,0]} text="T →"/></Scene3D>
 </Widget>;
}
