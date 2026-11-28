import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import { Scene3D, Points3D } from '@/widgets/kit/Scene3D';
import type { Vec3 } from '@/widgets/kit/math';
import data from './gap-data.json';
export default function ModalityGap({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [step,setStep]=useState(5),frame=data.frames[step];
 return <Widget layout="bottom" hint={english ? "Drag to rotate the projection. Blue: images; orange: texts. Shifting and renormalization are calculated in 512 dimensions before projection." : "Arrastra para rotar la proyección. Azul: imágenes; naranja: textos. Mover y renormalizar se calcula en 512 dimensiones, antes de proyectar."} onReset={()=>setStep(5)}
  controls={<Slider label={english ? "Shift α" : "Desplazamiento α"} value={step} min={0} max={20} step={1} onChange={setStep} format={v=>num((v-5)/10,1)}/>}
  readouts={<><Readout label={english ? "Gap norm" : "Norma del gap"} value={num(data.gap,3)}/><Readout label={english ? "Retrieval R@1" : "Recuperación R@1"} value={`${num(100*frame.retrieval,1)} %`}/><Readout label="CIFAR-10 zero-shot" value={`${num(100*frame.accuracy,1)} %`}/></>}>
  <Scene3D height={360} camera={[4,-6,4]} extent={2} ariaLabel={english ? "PCA projection of image and text embeddings" : "Proyección PCA de embeddings de imagen y texto"}><Points3D points={data.image as Vec3[]} color="#3185db" size={.035}/><Points3D points={frame.text as Vec3[]} color="#e99336" size={.035}/></Scene3D>
  <p>{english ? "100 Flickr8k validation pairs; gap = image mean − text mean. PCA of original vectors is scaled for the figure; three components explain " : "100 pares de validación de Flickr8k; gap = media imagen − media texto. Se muestra PCA de los vectores originales, escalada para la figura; tres componentes explican "}{num(data.explained*100,1)} % {english ? "of variance. Retrieval uses those 100 text candidates; accuracy uses 1000 CIFAR-10 images and a fixed template. Both metrics use full vectors, not the projection." : "de su varianza. La recuperación usa esos 100 textos candidatos; la precisión usa 1000 imágenes CIFAR-10 y una plantilla fija. Ambas métricas usan los vectores completos, no la proyección."}</p>
 </Widget>;
}
