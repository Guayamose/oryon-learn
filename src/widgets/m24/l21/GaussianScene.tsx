import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import { Scene3D } from '@/widgets/kit/Scene3D';
import data from './splats-data.json';
import truth from './truth.png?url';
import nerf from './nerf.png?url';
import splat0 from './splat0.png?url';
import splat1 from './splat1.png?url';

function Ellipsoids({size,degree}:{size:number;degree:'0'|'1'}){
 const ref=useRef<THREE.InstancedMesh>(null);
 useEffect(()=>{
  const mesh=ref.current;if(!mesh)return;const m=new THREE.Matrix4(),p=new THREE.Vector3(),s=new THREE.Vector3(),q=new THREE.Quaternion(),c=new THREE.Color();
  data.splats.forEach((g,i)=>{
   p.set(g.p[0],g.p[1],g.p[2]);s.set(g.s[0]*size,g.s[1]*size,g.s[2]*size);q.set(g.q[1],g.q[2],g.q[3],g.q[0]).normalize();
   m.compose(p,q,s);mesh.setMatrixAt(i,m);const rgb=degree==='0'?g.c0:g.c1;c.setRGB(rgb[0],rgb[1],rgb[2]);mesh.setColorAt(i,c);
  });mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
 },[size,degree]);
 return <instancedMesh ref={ref} args={[undefined,undefined,data.splats.length]}><sphereGeometry args={[1,8,6]}/><meshBasicMaterial /></instancedMesh>;
}
export default function GaussianScene({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [size,setSize]=useState(.5),[degree,setDegree]=useState<'0'|'1'>('1');
 return <Widget layout="bottom" hint={english ? "Drag to rotate and use the wheel to zoom. The viewer shows opaque ellipsoids for inspection, not rasterizer compositing." : "Arrastra para rotar y usa la rueda para acercarte. El visor muestra elipses opacas para inspección, no la composición del rasterizador."} onReset={()=>{setSize(.5);setDegree('1');}}
  controls={<><Slider label={english ? "Primitive size" : "Tamaño de primitivas"} value={size} min={.1} max={1} step={.1} onChange={setSize}/><Segmented label={english ? "Harmonic degree" : "Grado de armónicos"} value={degree} onChange={setDegree} options={[{value:'0',label:'0'},{value:'1',label:'1'}]}/></>}
  readouts={<><Readout label={english ? "Gaussians" : "Gaussianas"} value={String(data.splats.length)}/><Readout label={english ? "Held-out splat PSNR" : "PSNR retenido splats"} value={`${num(-10*Math.log10(degree==='0'?data.mse0:data.mse1),2)} dB`}/><Readout label={english ? "Held-out NeRF PSNR" : "PSNR retenido NeRF"} value={`${num(-10*Math.log10(data.nerfMse),2)} dB`}/></>}>
  <Scene3D height={330} camera={[7,-8,6]} extent={3} ariaLabel={english ? "Centers and ellipsoids of Gaussians trained in the simulated scene" : "Centros y elipsoides de gaussianas entrenadas en la escena simulada"}><Ellipsoids size={size} degree={degree}/></Scene3D>
  <p>{english ? "The scene is translated to center the viewer. Each ellipsoid color uses held-out view 3 direction; it does not change as the viewer rotates. The image uses actual gsplat opacities and compositing." : "La escena se traslada para centrar el visor. El color de cada elipsoide usa la dirección de la vista retenida 3; no cambia al girar el visor. La imagen usa las opacidades y composición reales de gsplat."}</p>
  <div style={{display:'flex',gap:12}}>{[[truth,english ? 'MuJoCo reference' : 'Referencia MuJoCo'],[nerf,'NeRF'],[degree==='0'?splat0:splat1,`gsplat ${english ? "degree" : "grado"} ${degree}`]].map(([src,label])=><div key={label} style={{flex:'1 1 0',minWidth:0}}><p style={{minHeight:'2.8em'}}>{label}</p><img src={src} alt={label} style={{width:'100%',maxWidth:256,imageRendering:'pixelated'}} /></div>)}</div>
  <p>{english ? "View 3 of two held-out views. Measured training: NeRF " : "Vista 3 de dos retenidas. Entrenamientos medidos: NeRF "}{num(data.nerfTime,2)} s, gsplat {num(data.splatTime,2)} s ({data.steps} {english ? "steps), run separately on the same GPU; machine load affects times. PSNR uses both views, not only the image shown." : "pasos), ejecutados por separado en la misma GPU; la carga de la máquina afecta los tiempos. PSNR calcula ambas vistas, no solo la imagen mostrada."}</p>
 </Widget>;
}
