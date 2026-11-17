import { useCallback, useState } from 'react';
import { Widget, Slider, Toggle, Readout, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Surface, Curve3D, Label3D } from '@/widgets/kit/Scene3D';
import { call } from './math';

/** Coordenadas normalizadas: x = (S-100)/25, y = 2·tiempo restante-1, z = valor/25. */
export default function PriceSurface(){
  const [sigma,setSigma]=useState(.25),[boundary,setBoundary]=useState(true);const theme=useThemeTokens();
  const surface=useCallback((x:number,y:number)=>call(100+25*x,100,.03,0,sigma,(y+1)/2)/25,[sigma]);
  const terminal:Vec3[]=Array.from({length:51},(_,i)=>{const x=-2+4*i/50;return [x,-1,surface(x,-1)];});
  const edge=(x:number):Vec3[]=>Array.from({length:51},(_,i)=>{const y=-1+2*i/50;return [x,y,surface(x,y)];});
  return <Widget layout="bottom" hint="Arrastra para rotar. Eje x: S de 50 a 150; eje y: tiempo restante de 0 a 1 año; altura: precio / 25. Las aristas de S fijo son cortes de la superficie, no los límites asintóticos en cero e infinito." onReset={()=>{setSigma(.25);setBoundary(true);}} controls={<><Slider label="Volatilidad anual σ" value={sigma} min={.1} max={.5} step={.05} onChange={setSigma}/><Toggle label="Mostrar aristas y pago" checked={boundary} onChange={setBoundary}/></>} readouts={<Readout label="Call S=K=100, T=1" value={num(call(100,100,.03,0,sigma,1),4)}/> }>
    <Scene3D height={330} extent={2} camera={[4,-6,4]} grid={false} axes={false} ariaLabel="Superficie de precio de una call frente a precio y tiempo restante"><Surface f={surface} x={[-2,2]} y={[-1,1]} resolution={36}/>{boundary&&<><Curve3D points={terminal} color={theme.viz[1]} width={3}/><Curve3D points={edge(-2)} color={theme.viz[4]} width={2}/><Curve3D points={edge(2)} color={theme.viz[4]} width={2}/></>}<Label3D at={[2.2,-1,0]} text="S →"/><Label3D at={[-2,1.2,0]} text="tiempo restante →"/></Scene3D>
  </Widget>;
}
