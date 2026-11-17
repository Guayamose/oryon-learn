import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import { Scene3D, Points3D } from '@/widgets/kit/Scene3D';
import type { Vec3 } from '@/widgets/kit/math';
import data from './gap-data.json';
export default function ModalityGap(){
 const [step,setStep]=useState(5),frame=data.frames[step];
 return <Widget layout="bottom" hint="Arrastra para rotar la proyección. Azul: imágenes; naranja: textos. Mover y renormalizar se calcula en 512 dimensiones, antes de proyectar." onReset={()=>setStep(5)}
  controls={<Slider label="Desplazamiento α" value={step} min={0} max={20} step={1} onChange={setStep} format={v=>num((v-5)/10,1)}/>}
  readouts={<><Readout label="Norma del gap" value={num(data.gap,3)}/><Readout label="Recuperación R@1" value={`${num(100*frame.retrieval,1)} %`}/><Readout label="CIFAR-10 zero-shot" value={`${num(100*frame.accuracy,1)} %`}/></>}>
  <Scene3D height={360} camera={[4,-6,4]} extent={2} ariaLabel="Proyección PCA de embeddings de imagen y texto"><Points3D points={data.image as Vec3[]} color="#3185db" size={.035}/><Points3D points={frame.text as Vec3[]} color="#e99336" size={.035}/></Scene3D>
  <p>100 pares de validación de Flickr8k; gap = media imagen − media texto. Se muestra PCA de los vectores originales, escalada para la figura; tres componentes explican {num(data.explained*100,1)} % de su varianza. La recuperación usa esos 100 textos candidatos; la precisión usa 1000 imágenes CIFAR-10 y una plantilla fija. Ambas métricas usan los vectores completos, no la proyección.</p>
 </Widget>;
}
