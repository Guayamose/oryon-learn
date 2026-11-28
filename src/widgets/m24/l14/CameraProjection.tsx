import { useState } from 'react';
import { Widget, Plot, Curve, Slider, Readout, Legend, num, useThemeTokens, type Vec3 } from '@/widgets/kit';
import { Scene3D, Curve3D, Points3D } from '@/widgets/kit/Scene3D';

/** Proyección del cubo y sus rayos con distorsión radial. */
export default function Projection({ locale = 'es' }: { locale?: 'es' | 'en' }) {
 const english = locale === 'en';
  const [f, setF] = useState(1.5), [z, setZ] = useState(3), [k, setK] = useState(-0.5);
  const [cx, setCx] = useState(0), [camX, setCamX] = useState(0), [yaw, setYaw] = useState(0);
  const colors = useThemeTokens();
  const vertices: Vec3[] = Array.from({length: 8}, (_, i) => [i & 1 ? 0.6 : -0.6, i & 2 ? 0.6 : -0.6, z + (i & 4 ? 0.6 : -0.6)]);
  const edges: [number,number][] = [];
  for(let i=0;i<8;i++) for(const bit of [1,2,4]) if(!(i&bit)) edges.push([i,i|bit]);
  const project = ([x,y,depth]: Vec3, distort: boolean): [number,number] => {
    const dx=x-camX, X=Math.cos(yaw)*dx-Math.sin(yaw)*depth, Z=Math.sin(yaw)*dx+Math.cos(yaw)*depth;
    const a=X/Z, b=y/Z, radial=distort ? 1+k*(a*a+b*b) : 1;
    return [cx+f*a*radial, f*b*radial];
  };
  const curve = (a: Vec3,b: Vec3,distort: boolean): [number,number][] => Array.from({length:31},(_,i) => {
    const t=i/30;
    return project([a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t],distort);
  });
  return <Widget layout="bottom" hint={english ? "Move the camera and compare ideal and distorted edges. You can orbit the 3D scene." : "Mueve la cámara y compara las aristas ideales con las distorsionadas. Puedes orbitar la escena 3D."} onReset={() => {setF(1.5); setZ(3); setK(-0.5); setCx(0); setCamX(0); setYaw(0);}}
    controls={<><Slider label={english ? "Normalized focal length" : "Focal normalizada"} value={f} min={0.7} max={2} step={0.1} onChange={setF} /><Slider label={english ? "Cube depth" : "Profundidad del cubo"} value={z} min={2.5} max={4.5} step={0.1} onChange={setZ} /><Slider label={english ? "Radial distortion k₁" : "Distorsión radial k₁"} value={k} min={-0.8} max={0.8} step={0.05} onChange={setK} /><Slider label={english ? "Horizontal principal point" : "Centro principal horizontal"} value={cx} min={-0.4} max={0.4} step={0.05} onChange={setCx} /><Slider label={english ? "Lateral camera position" : "Posición lateral de cámara"} value={camX} min={-0.5} max={0.5} step={0.05} onChange={setCamX} /><Slider label={english ? "Camera rotation (rad)" : "Giro de cámara (rad)"} value={yaw} min={-0.15} max={0.15} step={0.01} onChange={setYaw} /></>}
    readouts={<><Readout label={english ? "Approximate central scale f / Z" : "Escala central aproximada f / Z"} value={num(f/z,3)} /><Readout label={english ? "Principal point" : "Centro principal"} value={num(cx,2)} /></>}>
    <Legend items={[{label:(english ? "Cube / distorted image" : "Cubo / imagen distorsionada"),color:'var(--viz-1)',kind:'line'},{label:(english ? "Rays / ideal image" : "Rayos / imagen ideal"),color:'var(--ink-2)',kind:'line'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',gap:'1rem'}}>
      <div style={{minWidth:0}}><Scene3D height={300} camera={[6,-8,5]} extent={4} grid={false} axes={false} ariaLabel={english ? "Cube, camera centre and rays in space" : "Cubo, centro de cámara y rayos en el espacio"}>
        {edges.map(([a,b],i)=><Curve3D key={i} points={[vertices[a],vertices[b]]} color={colors.viz[0]} />)}
        {vertices.map((p,i)=><Curve3D key={`r${i}`} points={[[camX,0,0],p]} color={colors.ink2} width={1} />)}
        <Points3D points={[[camX,0,0]]} color={colors.viz[4]} size={0.1} />
      </Scene3D></div>
      <div style={{minWidth:0}}><Plot x={[-1.6,1.6]} y={[-1.6,1.6]} height={300} ariaLabel={english ? "Ideal and distorted cube projection" : "Proyección ideal y distorsionada del cubo"}>
        {edges.map(([a,b],i)=><Curve key={`i${i}`} points={curve(vertices[a],vertices[b],false)} color="var(--ink-2)" dashed />)}
        {edges.map(([a,b],i)=><Curve key={`d${i}`} points={curve(vertices[a],vertices[b],true)} color="var(--viz-1)" width={2} />)}
      </Plot></div>
    </div>
  </Widget>;
}
